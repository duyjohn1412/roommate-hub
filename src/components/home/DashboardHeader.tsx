import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AvatarCircle } from '../ui';
import { welcomeColors } from '../welcome/welcomeTokens';

interface DashboardHeaderProps {
  displayName: string;
  unreadNotificationCount: number;
  onPressAvatar: () => void;
  onPressBell: () => void;
}

function getLocalGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function DashboardHeader({
  displayName,
  unreadNotificationCount,
  onPressAvatar,
  onPressBell,
}: DashboardHeaderProps) {
  const firstName = displayName.trim().split(/\s+/)[0] || 'there';

  return (
    <View style={styles.container}>
      <TouchableOpacity
        activeOpacity={0.82}
        onPress={onPressAvatar}
        style={styles.leftRow}
        accessibilityRole="button"
        accessibilityLabel="Open profile and room"
      >
        <View style={styles.avatarWrap}>
          <AvatarCircle name={displayName} index={0} size={46} />
          <View style={styles.verifiedBadge}>
            <Ionicons name="checkmark" size={10} color="#FFFFFF" />
          </View>
        </View>
        <View style={styles.textCol}>
          <Text style={styles.greetingLine}>{getLocalGreeting()},</Text>
          <Text style={styles.nameLine}>{firstName}</Text>
        </View>
      </TouchableOpacity>

      <TouchableOpacity
        activeOpacity={0.82}
        onPress={onPressBell}
        style={styles.bellBtn}
        accessibilityRole="button"
        accessibilityLabel="Notifications"
      >
        <Ionicons name="notifications-outline" size={21} color="#FFFFFF" />
        {unreadNotificationCount > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
            </Text>
          </View>
        ) : null}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  leftRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    paddingRight: 12,
  },
  avatarWrap: {
    position: 'relative',
  },
  verifiedBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: welcomeColors.teal,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#EBF3F9',
  },
  textCol: {
    flex: 1,
  },
  greetingLine: {
    fontSize: 17,
    fontWeight: '700',
    color: welcomeColors.navy,
    lineHeight: 21,
  },
  nameLine: {
    fontSize: 19,
    fontWeight: '800',
    color: welcomeColors.navy,
    lineHeight: 23,
  },
  bellBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: welcomeColors.navy,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
});
