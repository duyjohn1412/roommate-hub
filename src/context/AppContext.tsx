import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { getSupabaseClient } from '../lib/supabase';
import { appConfig } from '../lib/config';
import {
  demoRepository,
  getDemoRooms,
  resetDemoDatabase,
  supabaseRepository,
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

  const repository = mode === 'live' ? supabaseRepository : demoRepository;

  const loadSnapshot = useCallback(
    async (
      targetMode: 'demo' | 'live',
      roomId: string,
      userId: string,
    ): Promise<void> => {
      const repo = targetMode === 'live' ? supabaseRepository : demoRepository;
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
      const supabase = getSupabaseClient();
      const [{ data: membership }, { data: profile }] = await Promise.all([
        supabase
          .from('room_members')
          .select('room_id')
          .eq('user_id', userId)
          .eq('membership_status', 'active')
          .limit(1)
          .maybeSingle(),
        supabase
          .from('profiles')
          .select('onboarding_completed')
          .eq('id', userId)
          .maybeSingle(),
      ]);

      if (membership?.room_id && profile?.onboarding_completed) {
        await loadSnapshot('live', membership.room_id, userId);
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
        const supabase = getSupabaseClient();
        const { data, error: authErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authErr || !data.user) {
          throw new Error(authErr?.message ?? 'Sign in failed');
        }
        setMode('live');
        setCurrentUserId(data.user.id);
        await lookupFirstLiveRoom(data.user.id);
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
        const supabase = getSupabaseClient();
        const { data, error: authErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: displayName.trim() } },
        });
        if (authErr) throw new Error(authErr.message);
        if (!data.user) {
          throw new Error('Check your email to confirm your account, then sign in.');
        }
        setMode('live');
        setCurrentUserId(data.user.id);
        await lookupFirstLiveRoom(data.user.id);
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

  const signOut = useCallback(async () => {
    if (mode === 'live' && appConfig.isSupabaseConfigured) {
      await getSupabaseClient().auth.signOut();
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
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-restore live Supabase session if configured
  useEffect(() => {
    if (!appConfig.isSupabaseConfigured) return;
    let mounted = true;
    const supabase = getSupabaseClient();
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted || !data.session?.user) return;
      setMode('live');
      setCurrentUserId(data.session.user.id);
      lookupFirstLiveRoom(data.session.user.id).catch(() => {});
    });
    return () => {
      mounted = false;
    };
  }, [lookupFirstLiveRoom]);

  return (
    <AppContext.Provider
      value={{
        stage,
        mode,
        isLiveConfigured: appConfig.isSupabaseConfigured,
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
