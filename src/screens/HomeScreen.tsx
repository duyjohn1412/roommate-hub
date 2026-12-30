import React, { useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { formatMinorUnits } from '../domain/currency';
import { strings } from '../lib/i18n';
import type { RoomStatusType } from '../types/domain';
import {
  AvatarCircle,
  Card,
  ChipSelector,
  ModalSheet,
  PrimaryButton,
  SectionTitle,
  StatusBadge,
  TextField,
  type BadgeTone,
} from '../components/ui';
import { colors, radii, spacing } from '../theme/tokens';

const STATUS_TONES: Record<RoomStatusType, BadgeTone> = {
  available: 'success',
  studying: 'info',
  sleeping: 'purple',
  away: 'warning',
  do_not_disturb: 'danger',
};

const STATUS_OPTIONS: Array<{ value: RoomStatusType; label: string }> = [
  { value: 'available', label: strings.statusLabels.available },
  { value: 'studying', label: strings.statusLabels.studying },
  { value: 'sleeping', label: strings.statusLabels.sleeping },
  { value: 'away', label: strings.statusLabels.away },
  { value: 'do_not_disturb', label: strings.statusLabels.do_not_disturb },
];

export function HomeScreen({
  onJumpToTab,
}: {
  onJumpToTab: (tab: 'chores' | 'split' | 'activity') => void;
}) {
  const { snapshot, currentUserId, repository, refresh } = useApp();
  const [refreshing, setRefreshing] = useState(false);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [rulesDraft, setRulesDraft] = useState('');
  const [copied, setCopied] = useState(false);

  if (!snapshot || !currentUserId) return null;

  const { room, members, assignments, expenses, activityLogs } = snapshot;
  const me = members.find((m) => m.userId === currentUserId);

  const pendingChores = assignments.filter((a) => a.status !== 'completed');
  const overdueChores = assignments.filter((a) => a.status === 'overdue');

  // Group current user's unpaid shares by currency code (no fake FX conversion in MVP)
  const unpaidByCurrency = new Map<string, number>();
  for (const exp of expenses) {
    const mine = exp.participants.find(
      (p) => p.userId === currentUserId && p.paymentStatus === 'unpaid',
    );
    if (mine) {
      unpaidByCurrency.set(
        exp.currencyCode,
        (unpaidByCurrency.get(exp.currencyCode) ?? 0) + mine.shareMinor,
      );
    }
  }

  const handleCopyInvite = async () => {
    await Clipboard.setStringAsync(room.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleStatusChange = async (status: RoomStatusType) => {
    try {
      await repository.updatePersonalStatus(room.id, currentUserId, status);
      await refresh();
    } catch (err) {
      Alert.alert('Status error', err instanceof Error ? err.message : 'Failed');
    }
  };

  const openRulesEditor = () => {
    setRulesDraft(room.houseRules.join('\n'));
    setRulesModalOpen(true);
  };

  const saveHouseRules = async () => {
    const lines = rulesDraft
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    await repository.updateHouseRules(room.id, lines, currentUserId);
    setRulesModalOpen(false);
    await refresh();
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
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
      {/* Room Hero Card */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.roomName}>{room.name}</Text>
            {room.description ? (
              <Text style={styles.roomDesc}>{room.description}</Text>
            ) : null}
          </View>
          <StatusBadge label={room.defaultCurrency} tone="info" />
        </View>

        <View style={styles.metaRow}>
          <View style={styles.metaPill}>
            <Ionicons name="globe-outline" size={14} color={colors.white} />
            <Text style={styles.metaText}>{room.timezone}</Text>
          </View>
          <TouchableOpacity style={styles.invitePill} onPress={handleCopyInvite}>
            <Ionicons
              name={copied ? 'checkmark-circle' : 'copy-outline'}
              size={14}
              color={colors.primaryDark}
            />
            <Text style={styles.inviteText}>
              {copied ? 'Copied!' : `Code: ${room.inviteCode}`}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Summary KPI Cards */}
      <View style={styles.statsRow}>
        <TouchableOpacity
          activeOpacity={0.85}
          style={[styles.statCard, { flex: 1 }]}
          onPress={() => onJumpToTab('chores')}
        >
          <Ionicons name="checkbox-outline" size={20} color={colors.primary} />
          <Text style={styles.statValue}>{pendingChores.length}</Text>
          <Text style={styles.statLabel}>Open chores</Text>
          {overdueChores.length > 0 ? (
            <Text style={styles.statAlert}>{overdueChores.length} overdue</Text>
          ) : (
            <Text style={styles.statSub}>All on track</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.85}
          style={[styles.statCard, { flex: 1 }]}
          onPress={() => onJumpToTab('split')}
        >
          <Ionicons name="wallet-outline" size={20} color={colors.accent} />
          <Text style={styles.statValue}>
            {unpaidByCurrency.size === 0 ? 'All paid' : `${unpaidByCurrency.size} curr.`}
          </Text>
          <Text style={styles.statLabel}>Your unpaid dues</Text>
          {unpaidByCurrency.size === 0 ? (
            <Text style={styles.statSub}>Zero owed</Text>
          ) : (
            <Text style={styles.statAlert} numberOfLines={2}>
              {[...unpaidByCurrency.entries()]
                .map(([code, amt]) => formatMinorUnits(amt, code))
                .join(' · ')}
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* My Personal Status */}
      <Card>
        <SectionTitle
          title="Your Room Status"
          subtitle={`Visible to roommates in ${room.name}`}
        />
        <ChipSelector
          options={STATUS_OPTIONS}
          selected={me?.personalStatus ?? 'available'}
          onSelect={handleStatusChange}
        />
      </Card>

      {/* Roommates Roster */}
      <SectionTitle
        title={`Roommates (${members.length})`}
        subtitle="Active members & live personal status"
      />
      <Card>
        {members.map((member, index) => (
          <View
            key={member.id}
            style={[
              styles.memberRow,
              index < members.length - 1 && styles.rowDivider,
            ]}
          >
            <AvatarCircle name={member.profile.displayName} index={index} />
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <View style={styles.nameRow}>
                <Text style={styles.memberName}>
                  {member.profile.displayName}
                  {member.userId === currentUserId ? ' (You)' : ''}
                </Text>
                {member.role === 'owner' ? (
                  <StatusBadge label="Owner" tone="neutral" />
                ) : null}
              </View>
              <Text style={styles.memberMeta}>
                {member.profile.originLabel
                  ? `${member.profile.originLabel} · `
                  : ''}
                {member.profile.locale}
              </Text>
            </View>
            <StatusBadge
              label={strings.statusLabels[member.personalStatus]}
              tone={STATUS_TONES[member.personalStatus]}
            />
          </View>
        ))}
      </Card>

      {/* House Rules */}
      <SectionTitle
        title="House Rules"
        subtitle="Shared expectations for everyone"
        action={
          <TouchableOpacity onPress={openRulesEditor}>
            <Text style={styles.linkText}>Edit</Text>
          </TouchableOpacity>
        }
      />
      <Card>
        {room.houseRules.length === 0 ? (
          <Text style={styles.mutedText}>No house rules added yet.</Text>
        ) : (
          room.houseRules.map((rule, idx) => (
            <View key={`${rule}-${idx}`} style={styles.ruleRow}>
              <Ionicons
                name="checkmark-circle-outline"
                size={16}
                color={colors.success}
                style={{ marginTop: 2 }}
              />
              <Text style={styles.ruleText}>{rule}</Text>
            </View>
          ))
        )}
      </Card>

      {/* Recent Activity */}
      <SectionTitle
        title="Recent Activity"
        action={
          <TouchableOpacity onPress={() => onJumpToTab('activity')}>
            <Text style={styles.linkText}>View all</Text>
          </TouchableOpacity>
        }
      />
      <Card>
        {activityLogs.slice(0, 4).map((log, idx) => (
          <View
            key={log.id}
            style={[
              styles.activityRow,
              idx < Math.min(activityLogs.length, 4) - 1 && styles.rowDivider,
            ]}
          >
            <Text style={styles.activityText}>{log.summary}</Text>
            <Text style={styles.activityTime}>
              {new Date(log.createdAt).toLocaleString()}
            </Text>
          </View>
        ))}
      </Card>

      <ModalSheet
        visible={rulesModalOpen}
        title="Edit House Rules"
        onClose={() => setRulesModalOpen(false)}
      >
        <TextField
          label="One rule per line"
          value={rulesDraft}
          onChangeText={setRulesDraft}
          multiline
          style={{
            backgroundColor: colors.white,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: radii.md,
            padding: 12,
            minHeight: 140,
            textAlignVertical: 'top',
            fontSize: 15,
            color: colors.textPrimary,
          }}
        />
        <PrimaryButton label="Save House Rules" onPress={saveHouseRules} />
      </ModalSheet>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: spacing.lg, paddingBottom: 32 },
  heroCard: {
    backgroundColor: colors.primary,
    borderRadius: radii.xl,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  roomName: {
    fontSize: 21,
    fontWeight: '800',
    color: colors.white,
  },
  roomDesc: {
    fontSize: 13,
    color: '#D1E4EA',
    marginTop: 4,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: spacing.md,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  metaText: {
    color: colors.white,
    fontSize: 12,
    fontWeight: '600',
  },
  invitePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  inviteText: {
    color: colors.primaryDark,
    fontSize: 12,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  statCard: {
    backgroundColor: colors.white,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.textPrimary,
    marginTop: 6,
  },
  statLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
    marginTop: 2,
  },
  statSub: {
    fontSize: 11,
    color: colors.success,
    marginTop: 4,
    fontWeight: '600',
  },
  statAlert: {
    fontSize: 11,
    color: colors.danger,
    marginTop: 4,
    fontWeight: '700',
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  memberName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  memberMeta: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 8,
  },
  ruleText: {
    flex: 1,
    fontSize: 14,
    color: colors.textPrimary,
    lineHeight: 20,
  },
  mutedText: {
    fontSize: 13,
    color: colors.textMuted,
  },
  activityRow: {
    paddingVertical: 8,
  },
  activityText: {
    fontSize: 13,
    color: colors.textPrimary,
    lineHeight: 18,
  },
  activityTime: {
    fontSize: 11,
    color: colors.textMuted,
    marginTop: 2,
  },
});
