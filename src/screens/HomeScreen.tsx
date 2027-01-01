import React, { useMemo, useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useApp } from '../context/AppContext';
import type { ChoreAssignment, RoomStatusType } from '../types/domain';
import { DashboardHeader } from '../components/home/DashboardHeader';
import {
  WeeklyCalendar,
  toLocalDateKey,
} from '../components/home/WeeklyCalendar';
import { YourRoomStatusCard } from '../components/home/YourRoomStatusCard';
import { TodaysTasksCard } from '../components/home/TodaysTasksCard';
import { HouseRulesCard } from '../components/home/HouseRulesCard';
import { RecentExpensesCard } from '../components/home/RecentExpensesCard';
import type { MainTabKey } from '../components/home/BottomNavigation';

interface HomeScreenProps {
  onJumpToTab: (tab: MainTabKey) => void;
  onOpenNotifications: () => void;
  onOpenTaskDetail?: (assignment: ChoreAssignment) => void;
}

export function HomeScreen({
  onJumpToTab,
  onOpenNotifications,
  onOpenTaskDetail,
}: HomeScreenProps) {
  const { snapshot, currentUserId, repository, refresh } = useApp();
  const [refreshing, setRefreshing] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [selectedDateKey, setSelectedDateKey] = useState(() =>
    toLocalDateKey(new Date()),
  );
  const [weekOffset, setWeekOffset] = useState(0);

  const choreDateKeys = useMemo(() => {
    const keys = new Set<string>();
    if (!snapshot || !currentUserId) return keys;
    for (const a of snapshot.assignments) {
      if (a.assigneeId === currentUserId) {
        const dt = new Date(a.dueAt);
        if (Number.isFinite(dt.getTime())) {
          keys.add(toLocalDateKey(dt));
        }
      }
    }
    return keys;
  }, [snapshot, currentUserId]);

  if (!snapshot || !currentUserId) return null;

  const { room, members, assignments, expenses, notifications } = snapshot;
  const me = members.find((m) => m.userId === currentUserId);
  const unreadNotifCount = notifications.filter((n) => !n.readAt).length;
  const completedChoresCount = assignments.filter(
    (a) => a.status === 'completed',
  ).length;

  const handleStatusChange = async (status: RoomStatusType) => {
    setUpdatingStatus(true);
    try {
      await repository.updatePersonalStatus(room.id, currentUserId, status);
      await refresh();
    } catch (err) {
      Alert.alert(
        'Status error',
        err instanceof Error ? err.message : 'Could not update status',
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await refresh();
            setRefreshing(false);
          }}
        />
      }
    >
      <View style={styles.frame}>
        {/* SECTION A & B — HEADER + WEEKLY CALENDAR ON SOFT PASTEL HERO */}
        <View style={styles.topHeroArea}>
          <DashboardHeader
            displayName={me?.profile.displayName ?? 'Roommate'}
            unreadNotificationCount={unreadNotifCount}
            onPressAvatar={() => onJumpToTab('room')}
            onPressBell={onOpenNotifications}
          />

          <WeeklyCalendar
            selectedDateKey={selectedDateKey}
            onSelectDate={setSelectedDateKey}
            weekOffset={weekOffset}
            onChangeWeekOffset={setWeekOffset}
            choreDateKeys={choreDateKeys}
          />
        </View>

        {/* SECTION C — YOUR ROOM STATUS (Rounded white card with avatars & progress) */}
        <YourRoomStatusCard
          roomName={room.name}
          members={members}
          currentUserId={currentUserId}
          completedChoresCount={completedChoresCount}
          totalChoresCount={assignments.length}
          updatingStatus={updatingStatus}
          onChangeStatus={handleStatusChange}
          onViewRoomMembers={() => onJumpToTab('room')}
        />

        {/* SECTION D — TODAY'S TASKS (Soft Teal tinted card, personal chores only) */}
        <TodaysTasksCard
          assignments={assignments}
          currentUserId={currentUserId}
          onPressTask={(task) => {
            if (onOpenTaskDetail) {
              onOpenTaskDetail(task);
            } else {
              onJumpToTab('chores');
            }
          }}
          onViewAllTasks={() => onJumpToTab('chores')}
        />

        {/* SECTION E — HOUSE RULES (Up to 3 real rules) */}
        <HouseRulesCard
          rules={room.houseRules}
          onViewAllRules={() => onJumpToTab('room')}
        />

        {/* SECTION F — RECENT EXPENSES (Latest 2-3 real expenses) */}
        <RecentExpensesCard
          expenses={expenses}
          members={members}
          onSeeAll={() => onJumpToTab('split')}
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#EBF3F9',
  },
  scrollContent: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 24,
    alignItems: 'center',
  },
  frame: {
    width: '100%',
    maxWidth: 720,
  },
  topHeroArea: {
    paddingHorizontal: 4,
    paddingTop: 4,
    paddingBottom: 4,
  },
});
