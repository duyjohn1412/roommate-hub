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
import { strings } from '../lib/i18n';
import {
  AvatarCircle,
  Card,
  ChipSelector,
  ModalSheet,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  StatusBadge,
  TextField,
} from '../components/ui';
import { mapToSimpleStatus } from '../components/home/YourRoomStatusCard';
import { welcomeColors } from '../components/welcome/welcomeTokens';
import { colors, radii, spacing } from '../theme/tokens';

export function RoomScreen({
  onOpenNotifications,
}: {
  onOpenNotifications: () => void;
}) {
  const { snapshot, currentUserId, repository, refresh, signOut } = useApp();
  const { language, setLanguage, languages, t } = useI18n();
  const [refreshing, setRefreshing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [rulesDraft, setRulesDraft] = useState('');

  if (!snapshot || !currentUserId) return null;

  const { room, members, notifications } = snapshot;
  const me = members.find((m) => m.userId === currentUserId);
  const isOwner = me?.role === 'owner' || room.ownerId === currentUserId;
  const unreadCount = notifications.filter((n) => !n.readAt).length;

  const handleCopyInvite = async () => {
    await Clipboard.setStringAsync(room.inviteCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const openRulesEditor = () => {
    if (!isOwner) {
      Alert.alert(
        'Room Admin Only',
        'Only the room owner/admin can modify shared house rules.',
      );
      return;
    }
    setRulesDraft(room.houseRules.join('\n'));
    setRulesModalOpen(true);
  };

  const saveHouseRules = async () => {
    if (!isOwner) return;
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
      <View style={styles.frame}>
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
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
              <Ionicons name="globe-outline" size={14} color="#FFFFFF" />
              <Text style={styles.metaText}>{room.timezone}</Text>
            </View>
            <TouchableOpacity style={styles.invitePill} onPress={handleCopyInvite}>
              <Ionicons
                name={copied ? 'checkmark-circle' : 'copy-outline'}
                size={14}
                color={welcomeColors.navy}
              />
              <Text style={styles.inviteText}>
                {copied ? 'Copied!' : `Code: ${room.inviteCode}`}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <SectionTitle
          title={`Roommates (${members.length})`}
          subtitle="Active room members & availability"
        />
        <Card>
          {members.map((member, index) => {
            const simple = mapToSimpleStatus(member.personalStatus);
            const label =
              simple === 'at_home'
                ? 'At home'
                : simple === 'away'
                  ? 'Away'
                  : 'Do not disturb';
            const tone =
              simple === 'at_home'
                ? 'success'
                : simple === 'away'
                  ? 'warning'
                  : 'danger';

            return (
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
                      <StatusBadge label="Admin" tone="neutral" />
                    ) : null}
                  </View>
                  <Text style={styles.memberMeta}>
                    {member.profile.residenceCountry
                      ? `${member.profile.residenceCountry} · `
                      : ''}
                    {member.profile.preferredLanguage ?? member.profile.locale}
                  </Text>
                </View>
                <StatusBadge label={label} tone={tone} />
              </View>
            );
          })}
        </Card>

        <SectionTitle
          title="House Rules"
          subtitle={
            isOwner
              ? 'Only room admin can edit shared rules'
              : 'Shared expectations set by room admin'
          }
          action={
            isOwner ? (
              <TouchableOpacity onPress={openRulesEditor}>
                <Text style={styles.linkText}>Edit</Text>
              </TouchableOpacity>
            ) : undefined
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
                  size={17}
                  color={welcomeColors.teal}
                  style={{ marginTop: 2 }}
                />
                <Text style={styles.ruleText}>{rule}</Text>
              </View>
            ))
          )}
        </Card>

        <SectionTitle
          title={t.room.languageTitle}
          subtitle={t.room.languageSubtitle}
        />
        <Card>
          <ChipSelector
            options={languages.map((l) => ({ value: l.code, label: l.label }))}
            selected={language}
            onSelect={(code) => {
              setLanguage(code).catch(() => {});
            }}
          />
        </Card>

        <SectionTitle
          title="Alerts, Activity & Settings"
          subtitle="Overdue reminders, room log, and preferences"
        />
        <Card>
          <SecondaryButton
            label={
              unreadCount > 0
                ? `${t.room.notificationsTitle} (${unreadCount} unread)`
                : t.room.notificationsTitle
            }
            icon="notifications-outline"
            onPress={onOpenNotifications}
            style={{ marginBottom: spacing.sm }}
          />
          <SecondaryButton
            label={t.room.signOut}
            icon="log-out-outline"
            danger
            onPress={signOut}
          />
        </Card>
      </View>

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
  container: {
    flex: 1,
    backgroundColor: welcomeColors.background,
  },
  content: {
    padding: spacing.lg,
    paddingBottom: 32,
    alignItems: 'center',
  },
  frame: {
    width: '100%',
    maxWidth: 720,
  },
  heroCard: {
    backgroundColor: welcomeColors.navy,
    borderRadius: 22,
    padding: 18,
    marginBottom: 18,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  roomName: {
    fontSize: 21,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  roomDesc: {
    fontSize: 13,
    color: '#CBD5E1',
    marginTop: 4,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  metaText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  invitePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  inviteText: {
    color: welcomeColors.navy,
    fontSize: 12,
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
    color: welcomeColors.navy,
  },
  memberMeta: {
    fontSize: 12,
    color: welcomeColors.secondaryText,
    marginTop: 2,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '700',
    color: welcomeColors.teal,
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
    color: welcomeColors.navy,
    lineHeight: 20,
  },
  mutedText: {
    fontSize: 13,
    color: welcomeColors.secondaryText,
  },
});
