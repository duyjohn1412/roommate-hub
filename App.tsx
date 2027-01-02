import React, { useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { AppProvider, useApp } from './src/context/AppContext';
import { LanguageProvider, useI18n } from './src/context/LanguageContext';
import { MemberSwitcherBanner } from './src/components/MemberSwitcherBanner';
import { AuthScreen } from './src/screens/AuthScreen';
import { RoomOnboardingScreen } from './src/screens/RoomOnboardingScreen';
import { HomeScreen } from './src/screens/HomeScreen';
import { ChoresScreen } from './src/screens/ChoresScreen';
import { ExpensesScreen } from './src/screens/ExpensesScreen';
import { ChatScreen } from './src/screens/ChatScreen';
import { RoomScreen } from './src/screens/RoomScreen';
import { ActivityScreen } from './src/screens/ActivityScreen';
import {
  BottomNavigation,
  type MainTabKey,
} from './src/components/home/BottomNavigation';
import { welcomeColors } from './src/components/welcome/welcomeTokens';

const queryClient = new QueryClient();

function MainShell() {
  const { stage, mode, snapshot, currentUserId, switchDemoUser } = useApp();
  const { t } = useI18n();
  const [activeTab, setActiveTab] = useState<MainTabKey>('home');
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  if (stage === 'welcome') {
    return <AuthScreen />;
  }

  if (stage === 'onboarding' || !snapshot || !currentUserId) {
    return <RoomOnboardingScreen />;
  }

  const unreadChatCount = snapshot.chatMessages.filter(
    (msg) => msg.senderId !== currentUserId && !msg.readBy.includes(currentUserId),
  ).length;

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
        {activeTab === 'home' ? (
          <HomeScreen
            onJumpToTab={(t) => setActiveTab(t)}
            onOpenNotifications={() => setNotificationsOpen(true)}
            onOpenTaskDetail={() => setActiveTab('chores')}
          />
        ) : null}
        {activeTab === 'chores' ? <ChoresScreen /> : null}
        {activeTab === 'split' ? <ExpensesScreen /> : null}
        {activeTab === 'chat' ? <ChatScreen /> : null}
        {activeTab === 'room' ? (
          <RoomScreen onOpenNotifications={() => setNotificationsOpen(true)} />
        ) : null}
      </View>

      <BottomNavigation
        activeTab={activeTab}
        unreadChatCount={unreadChatCount}
        onSelectTab={setActiveTab}
      />

      <Modal
        visible={notificationsOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setNotificationsOpen(false)}
      >
        <SafeAreaView style={styles.modalSafe} edges={['top', 'bottom']}>
          <View style={styles.modalTopBar}>
            <Text style={styles.modalTitle}>{t.room.notificationsTitle}</Text>
            <TouchableOpacity
              onPress={() => setNotificationsOpen(false)}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={22} color={welcomeColors.navy} />
            </TouchableOpacity>
          </View>
          <ActivityScreen />
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <LanguageProvider>
          <AppProvider>
            <StatusBar style="dark" />
            <MainShell />
          </AppProvider>
        </LanguageProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: welcomeColors.background,
  },
  body: {
    flex: 1,
  },
  modalSafe: {
    flex: 1,
    backgroundColor: welcomeColors.background,
  },
  modalTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: welcomeColors.white,
    borderBottomWidth: 1,
    borderBottomColor: welcomeColors.lightBorder,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: welcomeColors.navy,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: welcomeColors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
