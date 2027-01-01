import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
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
      setCurrentUserId(userId);
      await loadSnapshot('demo', activeRoomId, userId);
    },
    [activeRoomId, loadSnapshot, mode],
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
    setSnapshot(null);
    setActiveRoomId(null);
    setCurrentUserId(null);
    setError(null);
    setStage('welcome');
  }, [mode]);

  const resetDemo = useCallback(async () => {
    setLoading(true);
    try {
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
