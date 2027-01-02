import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { RoomMember, RoomStatusType } from '../../types/domain';
import { isSharedLocationActive } from '../../domain/locationRules';
import { AvatarCircle } from '../ui';
import { welcomeColors } from '../welcome/welcomeTokens';

export type SimpleRoomStatus = 'at_home' | 'away' | 'do_not_disturb';

export function mapToSimpleStatus(status: RoomStatusType): SimpleRoomStatus {
  if (status === 'away') return 'away';
  if (status === 'do_not_disturb') return 'do_not_disturb';
  return 'at_home';
}

export function mapToBackendStatus(status: SimpleRoomStatus): RoomStatusType {
  if (status === 'away') return 'away';
  if (status === 'do_not_disturb') return 'do_not_disturb';
  return 'available';
}

const STATUS_META: Record<
  SimpleRoomStatus,
  { label: string; dotColor: string; bgColor: string; textColor: string }
> = {
  at_home: {
    label: 'At home',
    dotColor: '#26A69A',
    bgColor: '#DDF4F0',
    textColor: '#0F6D60',
  },
  away: {
    label: 'Away',
    dotColor: '#F59E0B',
    bgColor: '#FEF4E5',
    textColor: '#9A5B13',
  },
  do_not_disturb: {
    label: 'Do not disturb',
    dotColor: '#EF4444',
    bgColor: '#FEECEB',
    textColor: '#B42318',
  },
};

export function PersonalStatusSelector({
  currentStatus,
  onSelect,
  disabled,
}: {
  currentStatus: SimpleRoomStatus;
  onSelect: (next: SimpleRoomStatus) => void;
  disabled?: boolean;
}) {
  const options: SimpleRoomStatus[] = ['at_home', 'away', 'do_not_disturb'];

  return (
    <View style={styles.selectorRow}>
      {options.map((opt) => {
        const active = opt === currentStatus;
        const meta = STATUS_META[opt];
        return (
          <TouchableOpacity
            key={opt}
            activeOpacity={0.82}
            disabled={disabled}
            onPress={() => onSelect(opt)}
            style={[
              styles.segBtn,
              active && {
                backgroundColor: meta.bgColor,
                borderColor: welcomeColors.teal,
              },
            ]}
          >
            <View style={[styles.dot, { backgroundColor: meta.dotColor }]} />
            <Text
              numberOfLines={1}
              style={[
                styles.segText,
                active && { color: welcomeColors.navy, fontWeight: '700' },
              ]}
            >
              {meta.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export function RoommateStatusList({
  members,
  currentUserId,
}: {
  members: RoomMember[];
  currentUserId: string;
}) {
  return (
    <View style={styles.chipsRow}>
      {members.map((member, index) => {
        const simple = mapToSimpleStatus(member.personalStatus);
        const meta = STATUS_META[simple];
        const firstName =
          member.profile.displayName.trim().split(/\s+/)[0] || 'Roommate';
        const activeLoc = isSharedLocationActive(member.sharedLocation)
          ? member.sharedLocation
          : null;

        return (
          <View key={member.id} style={styles.memberChip}>
            <View style={styles.memberChipMain}>
              <AvatarCircle
                name={member.profile.displayName}
                index={index}
                size={22}
              />
              <Text style={styles.memberChipName}>
                {firstName}
                {member.userId === currentUserId ? ' (You)' : ''}
              </Text>
              <View style={[styles.dot, { backgroundColor: meta.dotColor }]} />
              <Text style={[styles.memberChipStatus, { color: meta.textColor }]}>
                {meta.label}
              </Text>
            </View>
            {activeLoc ? (
              <View style={styles.locPill}>
                <Ionicons name="location-outline" size={11} color={welcomeColors.teal} />
                <Text style={styles.locPillText} numberOfLines={1}>
                  {activeLoc.label}
                </Text>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

interface YourRoomStatusCardProps {
  roomName: string;
  members: RoomMember[];
  currentUserId: string;
  completedChoresCount: number;
  totalChoresCount: number;
  updatingStatus?: boolean;
  onChangeStatus: (next: RoomStatusType) => void;
  onViewRoomMembers: () => void;
}

export function YourRoomStatusCard({
  roomName,
  members,
  currentUserId,
  completedChoresCount,
  totalChoresCount,
  updatingStatus,
  onChangeStatus,
  onViewRoomMembers,
}: YourRoomStatusCardProps) {
  const me = members.find((m) => m.userId === currentUserId);
  const mySimpleStatus = mapToSimpleStatus(me?.personalStatus ?? 'available');
  const atHomeCount = members.filter(
    (m) => mapToSimpleStatus(m.personalStatus) === 'at_home',
  ).length;

  const pct =
    totalChoresCount > 0
      ? Math.round((completedChoresCount / totalChoresCount) * 100)
      : 0;

  return (
    <View style={styles.card}>
      {/* Top row matching reference: Room name left + overlapping avatars right */}
      <View style={styles.topRow}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <Text style={styles.roomTitle} numberOfLines={1}>
            {roomName}
          </Text>
          <Text style={styles.roomMeta}>
            Your Room Status · {members.length}{' '}
            {members.length === 1 ? 'roommate' : 'roommates'} ·{' '}
            <Text style={styles.atHomeText}>{atHomeCount} At home</Text>
          </Text>
        </View>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={onViewRoomMembers}
          style={styles.avatarStack}
        >
          {members.slice(0, 4).map((m, idx) => {
            const simple = mapToSimpleStatus(m.personalStatus);
            const dotColor = STATUS_META[simple].dotColor;
            return (
              <View
                key={m.id}
                style={[styles.stackedAvatar, { marginLeft: idx === 0 ? 0 : -10 }]}
              >
                <AvatarCircle
                  name={m.profile.displayName}
                  index={idx}
                  size={34}
                />
                <View style={[styles.avatarDot, { backgroundColor: dotColor }]} />
              </View>
            );
          })}
        </TouchableOpacity>
      </View>

      {/* Progress bar matching reference */}
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${pct}%` }]} />
      </View>
      <Text style={styles.progressCaption}>
        {pct}% of chores are completed
      </Text>

      {/* Manual personal status selector (At home / Away / Do not disturb) */}
      <View style={styles.statusSection}>
        <Text style={styles.subLabel}>Your status</Text>
        <PersonalStatusSelector
          currentStatus={mySimpleStatus}
          disabled={updatingStatus}
          onSelect={(simple) => onChangeStatus(mapToBackendStatus(simple))}
        />
      </View>

      {/* Compact roommate status pills */}
      <RoommateStatusList members={members} currentUserId={currentUserId} />

      <TouchableOpacity
        activeOpacity={0.8}
        onPress={onViewRoomMembers}
        style={styles.footerLink}
      >
        <Text style={styles.footerLinkText}>View room members</Text>
        <Ionicons name="arrow-forward" size={14} color={welcomeColors.teal} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: welcomeColors.white,
    borderRadius: 28,
    padding: 18,
    marginBottom: 12,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  roomTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: welcomeColors.navy,
  },
  roomMeta: {
    fontSize: 12,
    color: welcomeColors.secondaryText,
    marginTop: 2,
  },
  atHomeText: {
    color: welcomeColors.teal,
    fontWeight: '700',
  },
  avatarStack: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  stackedAvatar: {
    position: 'relative',
    borderRadius: 19,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  avatarDot: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  progressTrack: {
    height: 12,
    borderRadius: 999,
    backgroundColor: welcomeColors.navy,
    overflow: 'hidden',
    padding: 2,
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
    backgroundColor: welcomeColors.teal,
  },
  progressCaption: {
    fontSize: 13,
    fontWeight: '600',
    color: welcomeColors.navy,
    marginTop: 7,
  },
  statusSection: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  subLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: welcomeColors.secondaryText,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  selectorRow: {
    flexDirection: 'row',
    gap: 6,
  },
  segBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 12,
    backgroundColor: welcomeColors.background,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  segText: {
    fontSize: 12,
    fontWeight: '600',
    color: welcomeColors.secondaryText,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  memberChip: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 3,
    backgroundColor: welcomeColors.background,
    borderRadius: 14,
    paddingVertical: 5,
    paddingLeft: 5,
    paddingRight: 10,
    maxWidth: '100%',
  },
  memberChipMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  locPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingLeft: 26,
    maxWidth: 210,
  },
  locPillText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: welcomeColors.teal,
  },
  memberChipName: {
    fontSize: 12,
    fontWeight: '700',
    color: welcomeColors.navy,
  },
  memberChipStatus: {
    fontSize: 11,
    fontWeight: '600',
  },
  footerLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingTop: 11,
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  footerLinkText: {
    fontSize: 13,
    fontWeight: '700',
    color: welcomeColors.teal,
  },
});
