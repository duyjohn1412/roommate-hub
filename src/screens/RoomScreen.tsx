import React, { useState } from 'react';
import {
  Alert,
  Linking,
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
import {
  buildExternalMapsUrl,
  buildSanitizedSharedLocation,
  calculateDistanceKm,
  formatDistanceLabel,
  formatRemainingLocationTime,
  isSharedLocationActive,
  LOCATION_DURATION_OPTIONS,
  LOCATION_PRESET_DEFAULTS,
  type LocationDurationMinutes,
} from '../domain/locationRules';
import { captureCurrentDeviceLocation } from '../lib/deviceLocation';
import type { LocationPreset, LocationPrivacyMode } from '../types/domain';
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

  // Opt-In Location Check-In State
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [locPreset, setLocPreset] = useState<LocationPreset>('on_campus');
  const [locLabel, setLocLabel] = useState('');
  const [locNote, setLocNote] = useState('');
  const [locPrivacy, setLocPrivacy] = useState<LocationPrivacyMode>('approximate');
  const [locDuration, setLocDuration] = useState<LocationDurationMinutes>(120);
  const [locLat, setLocLat] = useState<number | null>(null);
  const [locLng, setLocLng] = useState<number | null>(null);
  const [locGpsBusy, setLocGpsBusy] = useState(false);
  const [locSaving, setLocSaving] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  if (!snapshot || !currentUserId) return null;

  const { room, members, notifications } = snapshot;
  const me = members.find((m) => m.userId === currentUserId);
  const myActiveLoc = isSharedLocationActive(me?.sharedLocation)
    ? me.sharedLocation
    : null;
  const isOwner = me?.role === 'owner' || room.ownerId === currentUserId;
  const unreadCount = notifications.filter((n) => !n.readAt).length;

  const openLocationModal = () => {
    setLocError(null);
    if (myActiveLoc) {
      setLocPreset(myActiveLoc.preset);
      setLocLabel(myActiveLoc.label);
      setLocNote(myActiveLoc.note ?? '');
      setLocPrivacy(myActiveLoc.privacyMode);
      setLocLat(myActiveLoc.latitude);
      setLocLng(myActiveLoc.longitude);
    } else {
      setLocPreset('on_campus');
      setLocLabel(t.location.presets.on_campus);
      setLocNote('');
      setLocPrivacy('approximate');
      setLocDuration(120);
      setLocLat(null);
      setLocLng(null);
    }
    setLocModalOpen(true);
  };

  const handleSelectLocPreset = (preset: LocationPreset) => {
    setLocPreset(preset);
    setLocError(null);
    if (preset === 'custom') {
      setLocLabel('');
    } else {
      setLocLabel(t.location.presets[preset] || LOCATION_PRESET_DEFAULTS[preset]);
    }
  };

  const handleDetectGps = async () => {
    setLocGpsBusy(true);
    setLocError(null);
    try {
      const captured = await captureCurrentDeviceLocation();
      setLocLat(captured.latitude);
      setLocLng(captured.longitude);
      setLocLabel(captured.label);
      setLocPreset('custom');
    } catch (err) {
      setLocError(
        err instanceof Error ? err.message : 'Could not read current GPS location.',
      );
    } finally {
      setLocGpsBusy(false);
    }
  };

  const handleSaveLocation = async () => {
    if (!repository.updateSharedLocation) return;
    setLocError(null);
    let sanitized;
    try {
      sanitized = buildSanitizedSharedLocation({
        label: locLabel,
        preset: locPreset,
        privacyMode: locPrivacy,
        latitude: locLat,
        longitude: locLng,
        note: locNote,
        durationMinutes: locDuration,
      });
    } catch (err) {
      setLocError(err instanceof Error ? err.message : 'Invalid location data.');
      return;
    }

    setLocSaving(true);
    try {
      await repository.updateSharedLocation(room.id, currentUserId, sanitized);
      setLocModalOpen(false);
      await refresh();
    } catch (err) {
      setLocError(
        err instanceof Error ? err.message : 'Could not share location.',
      );
    } finally {
      setLocSaving(false);
    }
  };

  const handleStopLocation = async () => {
    if (!repository.updateSharedLocation) return;
    setLocSaving(true);
    try {
      await repository.updateSharedLocation(room.id, currentUserId, null);
      await refresh();
    } catch (err) {
      Alert.alert(
        'Location error',
        err instanceof Error ? err.message : 'Could not stop sharing.',
      );
    } finally {
      setLocSaving(false);
    }
  };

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

            const memberLoc = isSharedLocationActive(member.sharedLocation)
              ? member.sharedLocation
              : null;
            const distanceLabel =
              memberLoc &&
              member.userId !== currentUserId &&
              memberLoc.latitude !== null &&
              memberLoc.longitude !== null &&
              myActiveLoc &&
              myActiveLoc.latitude !== null &&
              myActiveLoc.longitude !== null
                ? formatDistanceLabel(
                    calculateDistanceKm(
                      myActiveLoc.latitude,
                      myActiveLoc.longitude,
                      memberLoc.latitude,
                      memberLoc.longitude,
                    ),
                  )
                : '';

            return (
              <View
                key={member.id}
                style={[
                  styles.memberRowWrap,
                  index < members.length - 1 && styles.rowDivider,
                ]}
              >
                <View style={styles.memberRow}>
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

                {memberLoc ? (
                  <View style={styles.memberLocBox}>
                    <View style={styles.memberLocTop}>
                      <Ionicons
                        name={
                          memberLoc.privacyMode === 'exact'
                            ? 'pin'
                            : 'location-outline'
                        }
                        size={14}
                        color={welcomeColors.teal}
                      />
                      <Text style={styles.memberLocLabel} numberOfLines={1}>
                        {memberLoc.label}
                      </Text>
                      {distanceLabel ? (
                        <Text style={styles.memberLocDist}>· {distanceLabel}</Text>
                      ) : null}
                      <Text style={styles.memberLocExpiry}>
                        {formatRemainingLocationTime(memberLoc.expiresAt)}
                      </Text>
                    </View>
                    {memberLoc.note ? (
                      <Text style={styles.memberLocNote}>{memberLoc.note}</Text>
                    ) : null}
                    {memberLoc.privacyMode === 'exact' &&
                    memberLoc.latitude !== null &&
                    memberLoc.longitude !== null ? (
                      <TouchableOpacity
                        style={styles.openMapsBtn}
                        onPress={() => {
                          Linking.openURL(
                            buildExternalMapsUrl(
                              memberLoc.latitude!,
                              memberLoc.longitude!,
                            ),
                          ).catch(() => {});
                        }}
                      >
                        <Ionicons
                          name="map-outline"
                          size={13}
                          color={welcomeColors.teal}
                        />
                        <Text style={styles.openMapsText}>
                          {t.location.openMaps}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </Card>

        <SectionTitle
          title={t.location.sectionTitle}
          subtitle={t.location.sectionSubtitle}
        />
        <Card>
          {myActiveLoc ? (
            <View style={{ gap: spacing.sm }}>
              <View style={styles.myLocHeader}>
                <Ionicons name="location" size={18} color={welcomeColors.teal} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.myLocTitle}>{myActiveLoc.label}</Text>
                  <Text style={styles.myLocMeta}>
                    {myActiveLoc.privacyMode === 'exact'
                      ? t.location.exactMode
                      : t.location.approxMode}{' '}
                    · {formatRemainingLocationTime(myActiveLoc.expiresAt)}
                  </Text>
                </View>
              </View>
              {myActiveLoc.note ? (
                <Text style={styles.memberLocNote}>{myActiveLoc.note}</Text>
              ) : null}
              <View style={styles.locActionRow}>
                <PrimaryButton
                  label={t.location.updateBtn}
                  icon="refresh-outline"
                  onPress={openLocationModal}
                  style={{ flex: 1 }}
                />
                <SecondaryButton
                  label={t.location.stopBtn}
                  icon="eye-off-outline"
                  danger
                  disabled={locSaving}
                  onPress={handleStopLocation}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          ) : (
            <View style={{ gap: spacing.sm }}>
              <Text style={styles.mutedText}>{t.location.offNotice}</Text>
              <PrimaryButton
                label={t.location.shareBtn}
                icon="location-outline"
                onPress={openLocationModal}
              />
            </View>
          )}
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
        visible={locModalOpen}
        title={t.location.modalTitle}
        onClose={() => {
          if (!locSaving) setLocModalOpen(false);
        }}
      >
        <Text style={styles.fieldLabel}>Preset</Text>
        <View style={{ marginBottom: spacing.md }}>
          <ChipSelector<LocationPreset>
            options={[
              { value: 'at_dorm', label: t.location.presets.at_dorm },
              { value: 'on_campus', label: t.location.presets.on_campus },
              { value: 'grocery', label: t.location.presets.grocery },
              { value: 'commuting', label: t.location.presets.commuting },
              { value: 'custom', label: t.location.presets.custom },
            ]}
            selected={locPreset}
            onSelect={handleSelectLocPreset}
          />
        </View>

        <SecondaryButton
          label={locGpsBusy ? t.location.detectingGps : t.location.detectGps}
          icon="navigate-outline"
          disabled={locGpsBusy}
          onPress={handleDetectGps}
          style={{ marginBottom: spacing.md }}
        />

        {locLat !== null && locLng !== null ? (
          <Text style={styles.gpsStatusText}>
            GPS ready: {locLat.toFixed(4)}, {locLng.toFixed(4)}
          </Text>
        ) : null}

        <TextField
          label={t.location.placeLabel}
          placeholder="e.g., Main Library"
          value={locLabel}
          onChangeText={(txt) => {
            setLocError(null);
            setLocLabel(txt);
          }}
        />
        <TextField
          label={t.location.noteLabel}
          placeholder="e.g., Back by 9 PM"
          value={locNote}
          onChangeText={(txt) => {
            setLocError(null);
            setLocNote(txt);
          }}
        />

        <Text style={styles.fieldLabel}>{t.location.privacyTitle}</Text>
        <View style={{ marginBottom: spacing.xs }}>
          <ChipSelector<LocationPrivacyMode>
            options={[
              { value: 'approximate', label: t.location.approxMode },
              { value: 'exact', label: t.location.exactMode },
            ]}
            selected={locPrivacy}
            onSelect={(mode) => {
              setLocError(null);
              setLocPrivacy(mode);
            }}
          />
        </View>
        <Text style={styles.privacyHint}>
          {locPrivacy === 'approximate'
            ? t.location.approxHint
            : t.location.exactHint}
        </Text>

        <Text style={styles.fieldLabel}>{t.location.durationTitle}</Text>
        <View style={{ marginBottom: spacing.md }}>
          <ChipSelector<string>
            options={LOCATION_DURATION_OPTIONS.map((m) => ({
              value: String(m),
              label: m >= 60 ? `${m / 60}h` : `${m}m`,
            }))}
            selected={String(locDuration)}
            onSelect={(val) => setLocDuration(Number(val) as LocationDurationMinutes)}
          />
        </View>

        {locError ? <Text style={styles.locErrorBox}>{locError}</Text> : null}

        <PrimaryButton
          label={t.location.shareBtn}
          icon="checkmark-circle-outline"
          loading={locSaving}
          onPress={handleSaveLocation}
        />
      </ModalSheet>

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
  memberRowWrap: {
    paddingVertical: 10,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  memberLocBox: {
    marginTop: 8,
    marginLeft: 52,
    backgroundColor: '#F0FDFA',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#CCFBF1',
    gap: 4,
  },
  memberLocTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  memberLocLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: welcomeColors.navy,
    flexShrink: 1,
  },
  memberLocDist: {
    fontSize: 11.5,
    fontWeight: '600',
    color: welcomeColors.teal,
  },
  memberLocExpiry: {
    marginLeft: 'auto',
    fontSize: 11,
    fontWeight: '700',
    color: welcomeColors.secondaryText,
  },
  memberLocNote: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  openMapsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: 2,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  openMapsText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: welcomeColors.teal,
  },
  myLocHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  myLocTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: welcomeColors.navy,
  },
  myLocMeta: {
    fontSize: 12,
    color: welcomeColors.secondaryText,
    marginTop: 2,
  },
  locActionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: welcomeColors.navy,
    marginBottom: 6,
  },
  gpsStatusText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.success,
    marginBottom: spacing.sm,
  },
  privacyHint: {
    fontSize: 11.5,
    color: welcomeColors.secondaryText,
    lineHeight: 16,
    marginBottom: spacing.md,
  },
  locErrorBox: {
    backgroundColor: colors.dangerBg,
    color: colors.danger,
    padding: spacing.sm,
    borderRadius: radii.sm,
    fontSize: 12.5,
    fontWeight: '600',
    marginBottom: spacing.sm,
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
