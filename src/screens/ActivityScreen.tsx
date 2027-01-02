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
import { useI18n } from '../context/LanguageContext';
import { SUPPORTED_CURRENCIES } from '../domain/currency';
import {
  Card,
  ChipSelector,
  EmptyState,
  ModalSheet,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  StatusBadge,
  TextField,
} from '../components/ui';
import { colors, radii, spacing } from '../theme/tokens';

type SectionTab = 'notifications' | 'activity' | 'settings';

export function ActivityScreen() {
  const {
    snapshot,
    currentUserId,
    repository,
    mode,
    refresh,
    resetDemo,
    leaveActiveRoom,
    signOut,
  } = useApp();
  const { language, setLanguage, languages, t } = useI18n();

  const [tab, setTab] = useState<SectionTab>('notifications');
  const [refreshing, setRefreshing] = useState(false);
  const [cooldownDraft, setCooldownDraft] = useState('');
  const [maxRemDraft, setMaxRemDraft] = useState('');
  const [runningJob, setRunningJob] = useState(false);

  // P1: Edit Room Modal
  const [editRoomOpen, setEditRoomOpen] = useState(false);
  const [roomNameDraft, setRoomNameDraft] = useState('');
  const [roomDescDraft, setRoomDescDraft] = useState('');
  const [roomCurrDraft, setRoomCurrDraft] = useState('USD');
  const [roomTzDraft, setRoomTzDraft] = useState('UTC');

  if (!snapshot || !currentUserId) return null;

  const { room, settings, notifications, activityLogs } = snapshot;
  const unreadCount = notifications.filter((n) => !n.readAt).length;
  const isOwner = room.ownerId === currentUserId;

  const handleRunReminderCheck = async () => {
    setRunningJob(true);
    try {
      const res = await repository.runOverdueReminderCheck(room.id);
      await refresh();
      Alert.alert(
        'Reminder Check Complete',
        `• Unpaid payment reminders sent: ${res.remindersSent}\n• Chore due-soon alerts sent: ${res.choresDueSoonAlerted}\n• Overdue chores flagged: ${res.choresMarkedOverdue}\n\nPolicy: cap=${settings.maxRemindersPerParticipant}, cooldown=${settings.reminderCooldownHours}h.`,
      );
    } catch (err) {
      Alert.alert('Reminder check', err instanceof Error ? err.message : 'Error');
    } finally {
      setRunningJob(false);
    }
  };

  const handleMarkAllRead = async () => {
    await repository.markAllNotificationsRead(room.id, currentUserId);
    await refresh();
  };

  const handleSaveSettings = async () => {
    const cooldown = Number.parseInt(
      cooldownDraft || String(settings.reminderCooldownHours),
      10,
    );
    const maxRem = Number.parseInt(
      maxRemDraft || String(settings.maxRemindersPerParticipant),
      10,
    );
    if (!Number.isFinite(cooldown) || cooldown <= 0 || !Number.isFinite(maxRem) || maxRem <= 0) {
      Alert.alert('Invalid settings', 'Enter positive whole numbers.');
      return;
    }
    await repository.updateRoomSettings(
      room.id,
      {
        reminderCooldownHours: cooldown,
        maxRemindersPerParticipant: maxRem,
      },
      currentUserId,
    );
    setCooldownDraft('');
    setMaxRemDraft('');
    await refresh();
    Alert.alert('Saved', 'Reminder policy updated.');
  };

  const openEditRoom = () => {
    setRoomNameDraft(room.name);
    setRoomDescDraft(room.description ?? '');
    setRoomCurrDraft(room.defaultCurrency);
    setRoomTzDraft(room.timezone);
    setEditRoomOpen(true);
  };

  const handleSaveRoomInfo = async () => {
    if (roomNameDraft.trim().length < 2) {
      Alert.alert('Invalid name', 'Room name must be at least 2 characters.');
      return;
    }
    await repository.updateRoomInfo(
      room.id,
      {
        name: roomNameDraft.trim(),
        description: roomDescDraft.trim() || null,
        defaultCurrency: roomCurrDraft,
        timezone: roomTzDraft.trim() || 'UTC',
      },
      currentUserId,
    );
    setEditRoomOpen(false);
    await refresh();
  };

  const handleLeaveRoom = () => {
    if (isOwner) {
      Alert.alert(
        'Room Owner',
        'As the room owner, you cannot leave while the room exists. In a future update you can transfer ownership or delete the room.',
      );
      return;
    }
    Alert.alert(
      'Leave Room?',
      `You will lose access to "${room.name}" until you rejoin with an invite code.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave Room',
          style: 'destructive',
          onPress: () => {
            leaveActiveRoom().catch((err) =>
              Alert.alert('Error', err instanceof Error ? err.message : 'Failed'),
            );
          },
        },
      ],
    );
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
      <SectionTitle
        title="Notifications & Activity"
        subtitle="Unpaid-only reminders, chore due-soon alerts, and room settings"
      />

      <View style={{ marginBottom: spacing.md }}>
        <ChipSelector<SectionTab>
          options={[
            {
              value: 'notifications',
              label: unreadCount > 0 ? `Alerts (${unreadCount})` : 'Alerts',
            },
            { value: 'activity', label: 'Activity Log' },
            { value: 'settings', label: 'Settings' },
          ]}
          selected={tab}
          onSelect={setTab}
        />
      </View>

      {tab === 'notifications' ? (
        <>
          <Card style={{ backgroundColor: colors.primarySoft, borderColor: '#C5DDE3' }}>
            <Text style={styles.jobTitle}>Smart Reminder Engine</Text>
            <Text style={styles.jobSub}>
              Sends `chore_due_soon` alerts ({settings.choreDueSoonHours}h window) and
              `payment_overdue` alerts ONLY to unpaid participants (cap:{' '}
              {settings.maxRemindersPerParticipant}, cooldown:{' '}
              {settings.reminderCooldownHours}h).
            </Text>
            <PrimaryButton
              label="Run Reminder Check Now"
              icon="alarm-outline"
              onPress={handleRunReminderCheck}
              loading={runningJob}
              style={{ marginTop: spacing.sm }}
            />
          </Card>

          {unreadCount > 0 ? (
            <TouchableOpacity onPress={handleMarkAllRead} style={styles.markAllBtn}>
              <Text style={styles.markAllText}>Mark all as read</Text>
            </TouchableOpacity>
          ) : null}

          {notifications.length === 0 ? (
            <Card>
              <EmptyState
                icon="notifications-off-outline"
                title="All caught up"
                message="You have no notifications for this room right now."
              />
            </Card>
          ) : (
            notifications.map((notif) => (
              <TouchableOpacity
                key={notif.id}
                activeOpacity={0.8}
                onPress={async () => {
                  await repository.markNotificationRead(notif.id, room.id);
                  await refresh();
                }}
              >
                <Card
                  style={
                    !notif.readAt
                      ? { borderColor: colors.primary, borderWidth: 1.5 }
                      : undefined
                  }
                >
                  <View style={styles.notifHeader}>
                    <StatusBadge
                      label={notif.type.replace(/_/g, ' ')}
                      tone={
                        notif.type === 'payment_overdue'
                          ? 'danger'
                          : notif.type === 'chore_due_soon'
                            ? 'warning'
                            : notif.type === 'chore_completed'
                              ? 'success'
                              : 'info'
                      }
                    />
                    {!notif.readAt ? <View style={styles.unreadDot} /> : null}
                  </View>
                  <Text style={styles.notifTitle}>{notif.title}</Text>
                  <Text style={styles.notifBody}>{notif.body}</Text>
                  <Text style={styles.notifTime}>
                    {new Date(notif.createdAt).toLocaleString()}
                  </Text>
                </Card>
              </TouchableOpacity>
            ))
          )}
        </>
      ) : null}

      {tab === 'activity' ? (
        <Card>
          {activityLogs.length === 0 ? (
            <EmptyState
              icon="time-outline"
              title="No activity yet"
              message="Room actions will appear here chronologically."
            />
          ) : (
            activityLogs.map((log, idx) => (
              <View
                key={log.id}
                style={[
                  styles.logRow,
                  idx < activityLogs.length - 1 && styles.rowDivider,
                ]}
              >
                <Ionicons
                  name="radio-button-on"
                  size={12}
                  color={colors.primary}
                  style={{ marginTop: 4 }}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.logSummary}>{log.summary}</Text>
                  <Text style={styles.logMeta}>
                    {log.eventType} · {new Date(log.createdAt).toLocaleString()}
                  </Text>
                </View>
              </View>
            ))
          )}
        </Card>
      ) : null}

      {tab === 'settings' ? (
        <>
          <Card>
            <Text style={styles.cardHeading}>{t.room.languageTitle}</Text>
            <Text style={styles.modeInfo}>{t.room.languageSubtitle}</Text>
            <ChipSelector
              options={languages.map((l) => ({ value: l.code, label: l.label }))}
              selected={language}
              onSelect={(code) => {
                setLanguage(code).catch(() => {});
              }}
            />
          </Card>

          <Card>
            <Text style={styles.cardHeading}>Room Configuration</Text>
            <InfoRow label="Room Name" value={room.name} />
            <InfoRow label="Default Currency (ISO 4217)" value={room.defaultCurrency} />
            <InfoRow label="Timezone (IANA)" value={room.timezone} />
            <InfoRow label="Invite Code" value={room.inviteCode} />
            <View style={styles.btnPair}>
              <SecondaryButton
                label="Copy Code"
                icon="copy-outline"
                onPress={async () => {
                  await Clipboard.setStringAsync(room.inviteCode);
                  Alert.alert('Copied', `Invite code ${room.inviteCode} copied.`);
                }}
                style={{ flex: 1 }}
              />
              <SecondaryButton
                label="Edit Room"
                icon="create-outline"
                onPress={openEditRoom}
                style={{ flex: 1 }}
              />
            </View>
          </Card>

          <Card>
            <Text style={styles.cardHeading}>Reminder Policy</Text>
            <TextField
              label={`Cooldown between reminders (hours) — current: ${settings.reminderCooldownHours}`}
              placeholder={String(settings.reminderCooldownHours)}
              keyboardType="number-pad"
              value={cooldownDraft}
              onChangeText={setCooldownDraft}
            />
            <TextField
              label={`Max reminders per unpaid member — current: ${settings.maxRemindersPerParticipant}`}
              placeholder={String(settings.maxRemindersPerParticipant)}
              keyboardType="number-pad"
              value={maxRemDraft}
              onChangeText={setMaxRemDraft}
            />
            <PrimaryButton label="Save Policy" onPress={handleSaveSettings} />
          </Card>

          <Card>
            <Text style={styles.cardHeading}>Session & Membership</Text>
            <Text style={styles.modeInfo}>
              Backend:{' '}
              {mode === 'demo'
                ? 'Interactive Demo (Local AsyncStorage)'
                : 'Live Firebase (Cloud Firestore + Auth)'}
            </Text>
            {mode === 'demo' ? (
              <SecondaryButton
                label="Reset Demo Data to Initial Story"
                icon="refresh-outline"
                onPress={() => {
                  Alert.alert(
                    'Reset Demo Data?',
                    'Restores Alex, Mia, Kenji, and An to their initial seeded state.',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Reset', style: 'destructive', onPress: () => resetDemo() },
                    ],
                  );
                }}
                style={{ marginBottom: spacing.sm }}
              />
            ) : null}
            <SecondaryButton
              label="Leave Room"
              icon="exit-outline"
              danger
              onPress={handleLeaveRoom}
              style={{ marginBottom: spacing.sm }}
            />
            <SecondaryButton
              label="Sign Out / Back to Welcome"
              icon="log-out-outline"
              danger
              onPress={signOut}
            />
          </Card>
        </>
      ) : null}

      <ModalSheet
        visible={editRoomOpen}
        title="Edit Room Details"
        onClose={() => setEditRoomOpen(false)}
      >
        <TextField
          label="Room Name"
          value={roomNameDraft}
          onChangeText={setRoomNameDraft}
        />
        <TextField
          label="Description"
          value={roomDescDraft}
          onChangeText={setRoomDescDraft}
          multiline
        />
        <Text style={styles.fieldLabel}>Default Currency (ISO 4217)</Text>
        <View style={{ marginBottom: spacing.md }}>
          <ChipSelector
            options={SUPPORTED_CURRENCIES.slice(0, 10).map((c) => ({
              value: c.code,
              label: `${c.code} (${c.symbol.trim()})`,
            }))}
            selected={roomCurrDraft}
            onSelect={setRoomCurrDraft}
          />
        </View>
        <TextField
          label="Timezone (IANA)"
          value={roomTzDraft}
          onChangeText={setRoomTzDraft}
        />
        <PrimaryButton label="Save Room Changes" onPress={handleSaveRoomInfo} />
      </ModalSheet>
    </ScrollView>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: spacing.lg, paddingBottom: 32 },
  jobTitle: { fontSize: 15, fontWeight: '700', color: colors.primaryDark },
  jobSub: { fontSize: 12, color: colors.textSecondary, marginTop: 4, lineHeight: 17 },
  markAllBtn: { alignSelf: 'flex-end', marginBottom: spacing.sm },
  markAllText: { fontSize: 13, fontWeight: '700', color: colors.primary },
  notifHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.primary,
  },
  notifTitle: { fontSize: 15, fontWeight: '700', color: colors.textPrimary },
  notifBody: { fontSize: 13, color: colors.textSecondary, marginTop: 3, lineHeight: 18 },
  notifTime: { fontSize: 11, color: colors.textMuted, marginTop: 6 },
  logRow: { flexDirection: 'row', gap: 10, paddingVertical: 10 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.surfaceMuted },
  logSummary: { fontSize: 13, color: colors.textPrimary, lineHeight: 18 },
  logMeta: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  cardHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: colors.textPrimary, marginBottom: 6 },
  btnPair: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceMuted,
  },
  infoLabel: { fontSize: 13, color: colors.textSecondary },
  infoValue: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
  modeInfo: { fontSize: 13, color: colors.textSecondary, marginBottom: spacing.md },
});
