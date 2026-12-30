import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radii, spacing } from '../theme/tokens';
import type { RoomMember } from '../types/domain';

interface Props {
  members: RoomMember[];
  currentUserId: string;
  onSwitchUser: (userId: string) => void;
}

/**
 * Visible ONLY in Interactive Demo Mode so judges and teammates can instantly
 * act as Alex (US), Mia (Germany), Kenji (Japan), or An (Vietnam) on one device.
 */
export function MemberSwitcherBanner({
  members,
  currentUserId,
  onSwitchUser,
}: Props) {
  return (
    <View style={styles.bar}>
      <View style={styles.labelWrap}>
        <Ionicons name="flask-outline" size={14} color={colors.accent} />
        <Text style={styles.label}>DEMO AS:</Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scroll}
      >
        {members.map((member) => {
          const active = member.userId === currentUserId;
          return (
            <TouchableOpacity
              key={member.userId}
              activeOpacity={0.8}
              onPress={() => onSwitchUser(member.userId)}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Text style={[styles.pillText, active && styles.pillTextActive]}>
                {member.profile.displayName}
                {member.profile.originLabel ? ` (${member.profile.originLabel})` : ''}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.accentSoft,
    borderBottomWidth: 1,
    borderBottomColor: '#F3D2B8',
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
  },
  labelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginRight: spacing.sm,
    gap: 4,
  },
  label: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.accent,
    letterSpacing: 0.4,
  },
  scroll: {
    gap: 6,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#E9C5A8',
  },
  pillActive: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  pillTextActive: {
    color: colors.white,
    fontWeight: '700',
  },
});
