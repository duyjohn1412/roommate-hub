import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '../../context/LanguageContext';
import { welcomeColors } from '../welcome/welcomeTokens';

export type MainTabKey = 'home' | 'chores' | 'split' | 'chat' | 'room';

export function ChatUnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <View style={styles.badge} pointerEvents="none">
      <Text style={styles.badgeText}>{count > 9 ? '9+' : count}</Text>
    </View>
  );
}

interface BottomNavigationProps {
  activeTab: MainTabKey;
  unreadChatCount: number;
  onSelectTab: (tab: MainTabKey) => void;
}

const TABS: Array<{
  key: MainTabKey;
  label: string;
  activeIcon: keyof typeof Ionicons.glyphMap;
  inactiveIcon: keyof typeof Ionicons.glyphMap;
}> = [
  { key: 'home', label: 'Home', activeIcon: 'home', inactiveIcon: 'home-outline' },
  {
    key: 'chores',
    label: 'Chores',
    activeIcon: 'checkbox',
    inactiveIcon: 'checkbox-outline',
  },
  {
    key: 'split',
    label: 'Split',
    activeIcon: 'receipt',
    inactiveIcon: 'receipt-outline',
  },
  {
    key: 'chat',
    label: 'Chat',
    activeIcon: 'chatbubble-ellipses',
    inactiveIcon: 'chatbubble-ellipses-outline',
  },
  {
    key: 'room',
    label: 'Room',
    activeIcon: 'people',
    inactiveIcon: 'people-outline',
  },
];

export function BottomNavigation({
  activeTab,
  unreadChatCount,
  onSelectTab,
}: BottomNavigationProps) {
  const { t } = useI18n();

  return (
    <View style={styles.bar}>
      {TABS.map((tab) => {
        const active = tab.key === activeTab;
        const iconName = active ? tab.activeIcon : tab.inactiveIcon;
        const color = active ? welcomeColors.teal : welcomeColors.secondaryText;
        const label = t.tabs[tab.key];

        return (
          <TouchableOpacity
            key={tab.key}
            style={styles.tabBtn}
            activeOpacity={0.78}
            onPress={() => onSelectTab(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={label}
          >
            <View style={styles.iconContainer}>
              <Ionicons name={iconName} size={22} color={color} />
              {tab.key === 'chat' ? (
                <ChatUnreadBadge count={unreadChatCount} />
              ) : null}
            </View>
            <Text style={[styles.label, active && styles.labelActive]}>
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: welcomeColors.white,
    borderTopWidth: 1,
    borderTopColor: welcomeColors.lightBorder,
    paddingTop: 8,
    paddingBottom: 8,
    paddingHorizontal: 4,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 6,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconContainer: {
    position: 'relative',
    width: 26,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 11,
    fontWeight: '600',
    color: welcomeColors.secondaryText,
  },
  labelActive: {
    color: welcomeColors.teal,
    fontWeight: '700',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: welcomeColors.white,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
});
