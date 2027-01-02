import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Platform } from 'react-native';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { getFirebaseAuth, getFirestoreDb } from '../lib/firebase';
import { appConfig } from '../lib/config';
import {
  requestPushPermissionsAsync,
  triggerLocalPushNotification,
} from '../lib/pushNotifications';
import {
  demoRepository,
  firebaseRepository,
  getDemoRooms,
  resetDemoDatabase,
  type RoommateRepository,
} from '../services';
import type { RoomSnapshot } from '../types/domain';

type AuthStage = 'welcome' | 'onboarding' | 'ready';

interface AppContextValue {
  stage: AuthStage;
  mode: 'demo' | 'live';
  isLiveConfigured: boolean;
  repository: RoommateRepository;
  currentUserId: string | null;
  activeRoomId: string | null;
  snapshot: RoomSnapshot | null;
  loading: boolean;
  error: string | null;
  enterDemoMode: () => Promise<void>;
  startDemoOnboarding: () => void;
  switchDemoUser: (userId: string) => Promise<void>;
  signInLive: (email: string, password: string) => Promise<void>;
  signUpLive: (email: string, password: string, displayName: string) => Promise<void>;
  signInWithGoogle: (idToken?: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  setActiveRoom: (roomId: string) => Promise<void>;
  completeOnboardingAndEnterRoom: (roomId: string) => Promise<void>;
  leaveActiveRoom: () => Promise<void>;
  resetDemo: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [stage, setStage] = useState<AuthStage>('welcome');
  const [mode, setMode] = useState<'demo' | 'live'>('demo');
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<RoomSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seenNotifIdsRef = useRef<Set<string>>(new Set());
  const seededInitialNotifsRef = useRef(false);

  const repository = mode === 'live' ? firebaseRepository : demoRepository;

  const loadSnapshot = useCallback(
    async (
      targetMode: 'demo' | 'live',
      roomId: string,
      userId: string,
    ): Promise<void> => {
      const repo = targetMode === 'live' ? firebaseRepository : demoRepository;
      const data = await repo.getRoomSnapshot(roomId, userId);
      setSnapshot(data);
      setActiveRoomId(data.room.id);
      setStage('ready');
    },
    [],
  );

  const refresh = useCallback(async () => {
    if (!currentUserId || !activeRoomId) return;
    try {
      setError(null);
      await loadSnapshot(mode, activeRoomId, currentUserId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to refresh room data');
    }
  }, [activeRoomId, currentUserId, loadSnapshot, mode]);

  const enterDemoMode = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setMode('demo');
      const rooms = await getDemoRooms();
      const firstRoomId = rooms[0]?.id ?? 'room-apt-4b';
      const defaultUser = 'user-alex';
      setCurrentUserId(defaultUser);
      await loadSnapshot('demo', firstRoomId, defaultUser);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start demo');
    } finally {
      setLoading(false);
    }
  }, [loadSnapshot]);

  const startDemoOnboarding = useCallback(() => {
    setMode('demo');
    setSnapshot(null);
    setActiveRoomId(null);
    setError(null);
    setCurrentUserId(`demo-student-${Date.now()}`);
    setStage('onboarding');
  }, []);

  const switchDemoUser = useCallback(
    async (userId: string) => {
      if (mode !== 'demo' || !activeRoomId) return;
      seededInitialNotifsRef.current = false;
      setCurrentUserId(userId);
      await loadSnapshot('demo', activeRoomId, userId);
    },
    [activeRoomId, loadSnapshot, mode],
  );

  const ensureProfileDoc = useCallback(
    async (uid: string, displayName: string | null, avatarUrl: string | null) => {
      const db = getFirestoreDb();
      const profileRef = doc(db, 'profiles', uid);
      const snap = await getDoc(profileRef);
      if (!snap.exists()) {
        await setDoc(profileRef, {
          id: uid,
          displayName: displayName?.trim() || 'Student',
          avatarUrl,
          locale: 'en-US',
          originLabel: null,
          onboardingCompleted: false,
          createdAt: new Date().toISOString(),
        });
      }
    },
    [],
  );

  const lookupFirstLiveRoom = useCallback(
    async (userId: string) => {
      const db = getFirestoreDb();
      const [roomsSnap, profileSnap] = await Promise.all([
        getDocs(
          query(collection(db, 'rooms'), where('memberIds', 'array-contains', userId)),
        ),
        getDoc(doc(db, 'profiles', userId)),
      ]);
      const onboardingCompleted = Boolean(profileSnap.data()?.onboardingCompleted);

      if (!roomsSnap.empty && onboardingCompleted) {
        await loadSnapshot('live', roomsSnap.docs[0].id, userId);
      } else {
        setSnapshot(null);
        setActiveRoomId(null);
        setStage('onboarding');
      }
    },
    [loadSnapshot],
  );

  const signInLive = useCallback(
    async (email: string, password: string) => {
      setLoading(true);
      setError(null);
      try {
        const auth = getFirebaseAuth();
        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        setMode('live');
        setCurrentUserId(cred.user.uid);
        await lookupFirstLiveRoom(cred.user.uid);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Sign in failed');
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [lookupFirstLiveRoom],
  );

  const signUpLive = useCallback(
    async (email: string, password: string, displayName: string) => {
      setLoading(true);
      setError(null);
      try {
        const auth = getFirebaseAuth();
        const db = getFirestoreDb();
        const cleanName = displayName.trim();
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(cred.user, { displayName: cleanName });
        await setDoc(doc(db, 'profiles', cred.user.uid), {
          id: cred.user.uid,
          displayName: cleanName,
          avatarUrl: null,
          locale: 'en-US',
          originLabel: null,
          onboardingCompleted: false,
          createdAt: new Date().toISOString(),
        });
        setMode('live');
        setCurrentUserId(cred.user.uid);
        await lookupFirstLiveRoom(cred.user.uid);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Sign up failed');
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [lookupFirstLiveRoom],
  );

  const signInWithGoogle = useCallback(
    async (idToken?: string) => {
      setLoading(true);
      setError(null);
      try {
        const auth = getFirebaseAuth();
        let user;
        if (idToken) {
          const cred = await signInWithCredential(
            auth,
            GoogleAuthProvider.credential(idToken),
          );
          user = cred.user;
        } else if (Platform.OS === 'web') {
          const provider = new GoogleAuthProvider();
          provider.setCustomParameters({ prompt: 'select_account' });
          const cred = await signInWithPopup(auth, provider);
          user = cred.user;
        } else {
          throw new Error(
            'Google OAuth Client ID is not configured yet for mobile Expo Go. Use Email/Password or configure EXPO_PUBLIC_GOOGLE_*_CLIENT_ID.',
          );
        }
        await ensureProfileDoc(user.uid, user.displayName, user.photoURL);
        setMode('live');
        setCurrentUserId(user.uid);
        await lookupFirstLiveRoom(user.uid);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Google Sign-In failed');
        throw err;
      } finally {
        setLoading(false);
      }
    },
    [ensureProfileDoc, lookupFirstLiveRoom],
  );

  const sendPasswordReset = useCallback(async (email: string) => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      throw new Error('Please enter your email address.');
    }
    const auth = getFirebaseAuth();
    await sendPasswordResetEmail(auth, cleanEmail);
  }, []);

  const setActiveRoom = useCallback(
    async (roomId: string) => {
      if (!currentUserId) return;
      setLoading(true);
      try {
        await loadSnapshot(mode, roomId, currentUserId);
      } finally {
        setLoading(false);
      }
    },
    [currentUserId, loadSnapshot, mode],
  );

  const completeOnboardingAndEnterRoom = useCallback(
    async (roomId: string) => {
      if (!currentUserId) return;
      setLoading(true);
      try {
        await repository.completeOnboarding(currentUserId);
        await loadSnapshot(mode, roomId, currentUserId);
      } finally {
        setLoading(false);
      }
    },
    [currentUserId, loadSnapshot, mode, repository],
  );

  const leaveActiveRoom = useCallback(async () => {
    if (!currentUserId || !activeRoomId) return;
    setLoading(true);
    try {
      await repository.leaveRoom(activeRoomId, currentUserId);
      setSnapshot(null);
      setActiveRoomId(null);
      setStage('onboarding');
    } finally {
      setLoading(false);
    }
  }, [activeRoomId, currentUserId, repository]);

  const signOut = useCallback(async () => {
    if (mode === 'live' && appConfig.isFirebaseConfigured) {
      await firebaseSignOut(getFirebaseAuth());
    }
    seenNotifIdsRef.current.clear();
    seededInitialNotifsRef.current = false;
    setSnapshot(null);
    setActiveRoomId(null);
    setCurrentUserId(null);
    setError(null);
    setStage('welcome');
  }, [mode]);

  const resetDemo = useCallback(async () => {
    setLoading(true);
    try {
      seenNotifIdsRef.current.clear();
      seededInitialNotifsRef.current = false;
      const fresh = await resetDemoDatabase();
      setCurrentUserId('user-alex');
      setActiveRoomId(fresh.room.id);
      setSnapshot(fresh);
      setStage('ready');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!appConfig.isFirebaseConfigured) return;
    const auth = getFirebaseAuth();
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!user) return;
      setMode('live');
      setCurrentUserId(user.uid);
      lookupFirstLiveRoom(user.uid).catch(() => {});
    });
    return unsub;
  }, [lookupFirstLiveRoom]);

  useEffect(() => {
    if (mode !== 'live' || stage !== 'ready' || !activeRoomId || !currentUserId) {
      return;
    }
    if (!firebaseRepository.subscribeToRoom) return;
    return firebaseRepository.subscribeToRoom(activeRoomId, currentUserId, () => {
      loadSnapshot('live', activeRoomId, currentUserId).catch(() => {});
    });
  }, [activeRoomId, currentUserId, loadSnapshot, mode, stage]);

  // Request mobile push notification permission once user enters a room
  useEffect(() => {
    if (stage !== 'ready') return;
    requestPushPermissionsAsync().catch(() => {});
  }, [stage]);

  // Fire local device push notification when a NEW unread alert arrives
  useEffect(() => {
    if (stage !== 'ready' || !snapshot) return;
    if (!seededInitialNotifsRef.current) {
      for (const n of snapshot.notifications) {
        seenNotifIdsRef.current.add(n.id);
      }
      seededInitialNotifsRef.current = true;
      return;
    }
    for (const n of snapshot.notifications) {
      if (!seenNotifIdsRef.current.has(n.id)) {
        seenNotifIdsRef.current.add(n.id);
        if (!n.readAt) {
          triggerLocalPushNotification({
            title: n.title,
            body: n.body,
            data: { notificationId: n.id, type: n.type },
          }).catch(() => {});
        }
      }
    }
  }, [snapshot, stage]);

  return (
    <AppContext.Provider
      value={{
        stage,
        mode,
        isLiveConfigured: appConfig.isFirebaseConfigured,
        repository,
        currentUserId,
        activeRoomId,
        snapshot,
        loading,
        error,
        enterDemoMode,
        startDemoOnboarding,
        switchDemoUser,
        signInLive,
        signUpLive,
        signInWithGoogle,
        sendPasswordReset,
        signOut,
        refresh,
        setActiveRoom,
        completeOnboardingAndEnterRoom,
        leaveActiveRoom,
        resetDemo,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
