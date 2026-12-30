import React, { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { AppProvider, useApp } from './src/context/AppContext';
import { MemberSwitcherBanner } from './src/components/MemberSwitcherBanner';
import { AuthScreen } from './src/screens/AuthScreen';
import { RoomOnboardingScreen } from './src/screens/RoomOnboardingScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { ChoresScreen } from './src/screens/ChoresScreen';
import { ExpensesScreen } from './src/screens/ExpensesScreen';
import { ActivityScreen } from './src/screens/ActivityScreen';
import { strings } from './src/lib/i18n';
import { colors, spacing } from './src/theme/tokens';

type TabKey = 'room' | 'chores' | 'split' | 'activity';

const queryClient = new QueryClient();

function MainShell() {
  const { stage, mode, snapshot, currentUserId, switchDemoUser } = useApp();
  const [activeTab, setActiveTab] = useState<TabKey>('room');

  if (stage === 'welcome') {
    return <AuthScreen />;
  }

  if (stage === 'onboarding' || !snapshot || !currentUserId) {
    return <RoomOnboardingScreen />;
  }

  const unreadCount = snapshot.notifications.filter((n) => !n.readAt).length;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {mode === 'demo' ? (
        <MemberSwitcherBanner
          members={snapshot.members}
          currentUserId={currentUserId}
          onSwitchUser={switchDemoUser}
        />
      ) : null}

      <View style={styles.body}>
        {activeTab === 'room' ? (
          <HomeScreen onJumpToTab={(t) => setActiveTab(t)} />
        ) : null}
        {activeTab === 'chores' ? <ChoresScreen /> : null}
        {activeTab === 'split' ? <ExpensesScreen /> : null}
        {activeTab === 'activity' ? <ActivityScreen /> : null}
      </View>

      <View style={styles.tabBar}>
        <TabButton
          label={strings.tabs.room}
          icon="home"
          active={activeTab === 'room'}
          onPress={() => setActiveTab('room')}
        />
        <TabButton
          label={strings.tabs.chores}
          icon="checkbox"
          active={activeTab === 'chores'}
          onPress={() => setActiveTab('chores')}
        />
        <TabButton
          label={strings.tabs.split}
          icon="receipt"
          active={activeTab === 'split'}
          onPress={() => setActiveTab('split')}
        />
        <TabButton
          label={strings.tabs.activity}
          icon="notifications"
          badge={unreadCount}
          active={activeTab === 'activity'}
          onPress={() => setActiveTab('activity')}
        />
      </View>
    </SafeAreaView>
  );
}

function TabButton({
  label,
  icon,
  active,
  badge,
  onPress,
}: {
  label: string;
  icon: 'home' | 'checkbox' | 'receipt' | 'notifications';
  active: boolean;
  badge?: number;
  onPress: () => void;
}) {
  const iconName = active ? icon : (`${icon}-outline` as const);
  return (
    <TouchableOpacity style={styles.tabBtn} activeOpacity={0.75} onPress={onPress}>
      <View style={{ position: 'relative' }}>
        <Ionicons
          name={iconName}
          size={22}
          color={active ? colors.primary : colors.textMuted}
        />
        {badge && badge > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <AppProvider>
          <StatusBar style="dark" />
          <MainShell />
        </AppProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  body: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
  },
  tabLabelActive: {
    color: colors.primary,
    fontWeight: '700',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    backgroundColor: colors.danger,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: colors.white,
    fontSize: 9,
    fontWeight: '800',
  },
});
