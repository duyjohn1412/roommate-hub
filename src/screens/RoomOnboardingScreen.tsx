import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import {
  DEFAULT_ROOM_MEMBERS,
  MAX_ROOM_MEMBERS,
  MIN_ROOM_MEMBERS,
  formatInvitationLink,
  formatInvitationQrUrl,
  parseInvitationInput,
  validateStep1Password,
  validateStep1Profile,
  type AgeRange,
  type OnboardingProfileData,
} from '../domain/onboarding';
import { updatePassword } from 'firebase/auth';
import { getFirebaseAuth } from '../lib/firebase';
import type { JoinRoomDetails } from '../services/repository';
import type { Room } from '../types/domain';
import { OnboardingHeader } from '../components/onboarding/OnboardingHeader';
import { OnboardingTitle } from '../components/onboarding/OnboardingTitle';
import {
  AgeRangeSelector,
  FormField,
  LanguageSelector,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
  SearchableCountrySelector,
} from '../components/onboarding/OnboardingFormControls';
import { RoomOptionCard } from '../components/onboarding/RoomOptionCard';
import { QRCodeCard } from '../components/onboarding/QRCodeCard';
import { InvitationCodeInput } from '../components/onboarding/InvitationCodeInput';
import { QRScannerModal } from '../components/onboarding/QRScannerModal';
import { welcomeColors } from '../components/welcome/welcomeTokens';

type OnboardingStep =
  | 'step1_profile'
  | 'step2_choice'
  | 'step3_create'
  | 'step3_create_success'
  | 'step3_join'
  | 'step3_join_success';

export function RoomOnboardingScreen() {
  const {
    mode,
    repository,
    currentUserId,
    completeOnboardingAndEnterRoom,
    signOut,
  } = useApp();

  const [step, setStep] = useState<OnboardingStep>('step1_profile');
  const [intent, setIntent] = useState<'create' | 'join' | null>(null);
  const [busy, setBusy] = useState(false);
  const submitLockRef = useRef(false);

  // Step 1: Personal Information
  const [profile, setProfile] = useState<OnboardingProfileData>({
    fullName: '',
    ageRange: '',
    residenceCountry: '',
    preferredLanguage: 'English',
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [ageError, setAgeError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmPasswordError, setConfirmPasswordError] = useState<string | null>(null);
  const [step1ServerError, setStep1ServerError] = useState<string | null>(null);

  // Step 3A: Create Room
  const [roomName, setRoomName] = useState('');
  const [maxMembers, setMaxMembers] = useState(DEFAULT_ROOM_MEMBERS);
  const [roomNameError, setRoomNameError] = useState<string | null>(null);
  const [createServerError, setCreateServerError] = useState<string | null>(null);
  const [createdRoom, setCreatedRoom] = useState<Room | null>(null);
  const [copiedType, setCopiedType] = useState<'link' | 'code' | null>(null);

  // Step 3B: Join Room
  const [inviteInput, setInviteInput] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [joinedDetails, setJoinedDetails] = useState<JoinRoomDetails | null>(null);

  // Hydrate existing profile if user already entered partial details before reload
  useEffect(() => {
    if (!currentUserId) return;
    let active = true;
    repository
      .getOnboardingProfile(currentUserId)
      .then((existing) => {
        if (!active || !existing) return;
        setProfile((prev) => ({
          fullName: existing.fullName || prev.fullName,
          ageRange: (existing.ageRange as AgeRange) || prev.ageRange,
          residenceCountry: existing.residenceCountry || prev.residenceCountry,
          preferredLanguage: existing.preferredLanguage || prev.preferredLanguage,
        }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUserId, repository]);

  const handleStep1Continue = async () => {
    if (!currentUserId || submitLockRef.current) return;
    const trimmedName = profile.fullName.trim();
    setNameError(trimmedName ? null : 'Please enter your full name.');
    setAgeError(profile.ageRange ? null : 'Please select your age range.');
    const pwErrors = validateStep1Password(password, confirmPassword);
    setPasswordError(pwErrors.passwordError);
    setConfirmPasswordError(pwErrors.confirmPasswordError);
    setStep1ServerError(null);

    const validationMsg = validateStep1Profile(profile);
    if (validationMsg || pwErrors.passwordError || pwErrors.confirmPasswordError) return;

    submitLockRef.current = true;
    setBusy(true);
    try {
      if (mode === 'live') {
        const user = getFirebaseAuth().currentUser;
        if (user && password) {
          await updatePassword(user, password);
        }
      }
      const saved = await repository.saveOnboardingProfile(currentUserId, {
        ...profile,
        fullName: trimmedName,
      });
      setProfile(saved);
      setStep('step2_choice');
    } catch (err) {
      setStep1ServerError(
        err instanceof Error ? err.message : 'Could not save profile.',
      );
    } finally {
      setBusy(false);
      submitLockRef.current = false;
    }
  };

  const handleSelectIntent = (choice: 'create' | 'join') => {
    setIntent(choice);
    setCreateServerError(null);
    setJoinError(null);
    setStep(choice === 'create' ? 'step3_create' : 'step3_join');
  };

  const handleCreateRoom = async () => {
    if (!currentUserId || submitLockRef.current) return;
    const trimmed = roomName.trim();
    if (trimmed.length < 2) {
      setRoomNameError('Please enter a room name (at least 2 characters).');
      return;
    }
    setRoomNameError(null);
    setCreateServerError(null);
    submitLockRef.current = true;
    setBusy(true);

    try {
      const timezone =
        Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const room = await repository.createRoom(
        {
          name: trimmed,
          defaultCurrency: 'USD',
          timezone,
          maxMembers,
        },
        currentUserId,
      );
      setCreatedRoom(room);
      setStep('step3_create_success');
    } catch (err) {
      setCreateServerError(
        err instanceof Error ? err.message : 'Could not create room.',
      );
    } finally {
      setBusy(false);
      submitLockRef.current = false;
    }
  };

  const executeJoin = async (rawValue: string) => {
    if (!currentUserId || submitLockRef.current) return;
    setJoinError(null);
    let normalizedCode: string;
    try {
      normalizedCode = parseInvitationInput(rawValue);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Invalid invitation.');
      return;
    }

    submitLockRef.current = true;
    setBusy(true);
    try {
      const room = await repository.joinRoomByCode(normalizedCode, currentUserId);
      const details = await repository.getJoinRoomDetails(room.id);
      setJoinedDetails(details);
      setStep('step3_join_success');
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : 'Could not join room.');
    } finally {
      setBusy(false);
      submitLockRef.current = false;
    }
  };

  const handleCopy = async (text: string, type: 'link' | 'code') => {
    await Clipboard.setStringAsync(text);
    setCopiedType(type);
    setTimeout(() => setCopiedType(null), 1800);
  };

  const handleShareInvite = async (room: Room) => {
    const link = formatInvitationQrUrl(room.inviteCode);
    const message = `Join my shared room "${room.name}" on ROOMMATE HUB!\nInvitation link: ${link}\nCode: ${room.inviteCode}`;
    try {
      await Share.share({ message, url: link, title: `Join ${room.name}` });
    } catch {
      await handleCopy(link, 'link');
      Alert.alert('Invitation Link Copied', link);
    }
  };

  const handleFinishOnboarding = async (roomId: string) => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setBusy(true);
    try {
      await completeOnboardingAndEnterRoom(roomId);
    } catch (err) {
      Alert.alert(
        'Could not open room',
        err instanceof Error ? err.message : 'Please try again.',
      );
    } finally {
      setBusy(false);
      submitLockRef.current = false;
    }
  };

  const currentProgressStep: 1 | 2 | 3 =
    step === 'step1_profile' ? 1 : step === 'step2_choice' ? 2 : 3;

  const handleBack = () => {
    if (step === 'step1_profile') {
      signOut();
    } else if (step === 'step2_choice') {
      setStep('step1_profile');
    } else if (step === 'step3_create' || step === 'step3_join') {
      setStep('step2_choice');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.frame}>
            {/* Show Progress Header on active steps (and back navigation) */}
            {step !== 'step3_create_success' && step !== 'step3_join_success' ? (
              <OnboardingHeader step={currentProgressStep} onBack={handleBack} />
            ) : null}

            {/* === STEP 1: PERSONAL INFORMATION === */}
            {step === 'step1_profile' ? (
              <View>
                <OnboardingTitle
                  centered
                  icon="person"
                  iconBg={welcomeColors.lightTeal}
                  iconColor="#128A78"
                  title="Let's get to know you!"
                  subtitle="Tell us a little about yourself to personalize your shared living experience."
                />

                <View style={styles.formCard}>
                  <Text style={styles.formCardTitle}>
                    Your personal information
                  </Text>

                  <FormField
                    label="Full name"
                    required
                    leftIcon="person-outline"
                    placeholder="Enter your name"
                    value={profile.fullName}
                    onChangeText={(txt) => {
                      setProfile((p) => ({ ...p, fullName: txt }));
                      if (nameError) setNameError(null);
                    }}
                    autoCapitalize="words"
                    error={nameError}
                  />

                  <AgeRangeSelector
                    value={profile.ageRange}
                    onChange={(ageRange) => {
                      setProfile((p) => ({ ...p, ageRange }));
                      if (ageError) setAgeError(null);
                    }}
                    error={ageError}
                  />

                  <SearchableCountrySelector
                    value={profile.residenceCountry}
                    onChange={(residenceCountry) =>
                      setProfile((p) => ({ ...p, residenceCountry }))
                    }
                  />

                  <LanguageSelector
                    value={profile.preferredLanguage}
                    onChange={(preferredLanguage) =>
                      setProfile((p) => ({ ...p, preferredLanguage }))
                    }
                  />

                  <FormField
                    label="Password"
                    required
                    leftIcon="lock-closed-outline"
                    placeholder="Enter your password (min 6 characters)"
                    value={password}
                    onChangeText={(txt) => {
                      setPassword(txt);
                      if (passwordError) setPasswordError(null);
                    }}
                    secureTextEntry
                    autoCapitalize="none"
                    error={passwordError}
                  />

                  <FormField
                    label="Confirm password"
                    required
                    leftIcon="lock-closed-outline"
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChangeText={(txt) => {
                      setConfirmPassword(txt);
                      if (confirmPasswordError) setConfirmPasswordError(null);
                    }}
                    secureTextEntry
                    autoCapitalize="none"
                    error={confirmPasswordError}
                  />

                  {step1ServerError ? (
                    <Text style={styles.serverError}>{step1ServerError}</Text>
                  ) : null}

                  <OnboardingPrimaryButton
                    label="Continue"
                    showArrow
                    onPress={handleStep1Continue}
                    loading={busy}
                    style={{ marginTop: 6 }}
                  />
                </View>

                <Text style={styles.helperFooter}>
                  You can update your profile information later.
                </Text>
              </View>
            ) : null}

            {/* === STEP 2: CREATE OR JOIN A ROOM === */}
            {step === 'step2_choice' ? (
              <View>
                <OnboardingTitle
                  icon="home-outline"
                  iconBg={welcomeColors.softBlue}
                  iconColor={welcomeColors.navy}
                  title="Find your room!"
                  subtitle="Create a shared home or join one with your roommates."
                />

                <RoomOptionCard
                  variant="create"
                  icon="add-circle-outline"
                  title="Create a Room"
                  description="Start a shared home and invite your roommates."
                  selected={intent === 'create'}
                  onPress={() => handleSelectIntent('create')}
                />

                <RoomOptionCard
                  variant="join"
                  icon="people-outline"
                  title="Join a Room"
                  description="Join an existing room using an invitation link or QR code."
                  selected={intent === 'join'}
                  onPress={() => handleSelectIntent('join')}
                />
              </View>
            ) : null}

            {/* === STEP 3A: CREATE A ROOM === */}
            {step === 'step3_create' ? (
              <View>
                <OnboardingTitle
                  icon="home"
                  iconBg={welcomeColors.lightTeal}
                  iconColor={welcomeColors.teal}
                  title="Create your room"
                  subtitle="Set up your shared home and invite your roommates."
                />

                <FormField
                  label="Room name"
                  required
                  placeholder="e.g. Sunshine Apartment"
                  value={roomName}
                  maxLength={80}
                  onChangeText={(txt) => {
                    setRoomName(txt);
                    if (roomNameError) setRoomNameError(null);
                  }}
                  error={roomNameError}
                />

                <View style={styles.stepperGroup}>
                  <Text style={styles.stepperLabel}>Number of members</Text>
                  <View style={styles.stepperBox}>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      style={[
                        styles.stepperBtn,
                        maxMembers <= MIN_ROOM_MEMBERS && styles.stepperBtnDisabled,
                      ]}
                      disabled={maxMembers <= MIN_ROOM_MEMBERS}
                      onPress={() =>
                        setMaxMembers((n) => Math.max(MIN_ROOM_MEMBERS, n - 1))
                      }
                      accessibilityLabel="Decrease members"
                    >
                      <Ionicons name="remove" size={20} color={welcomeColors.navy} />
                    </TouchableOpacity>

                    <Text style={styles.stepperValue}>
                      {maxMembers} members
                    </Text>

                    <TouchableOpacity
                      activeOpacity={0.75}
                      style={[
                        styles.stepperBtn,
                        maxMembers >= MAX_ROOM_MEMBERS && styles.stepperBtnDisabled,
                      ]}
                      disabled={maxMembers >= MAX_ROOM_MEMBERS}
                      onPress={() =>
                        setMaxMembers((n) => Math.min(MAX_ROOM_MEMBERS, n + 1))
                      }
                      accessibilityLabel="Increase members"
                    >
                      <Ionicons name="add" size={20} color={welcomeColors.navy} />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.stepperHint}>
                    Choose how many people can live in this room, including you.
                  </Text>
                </View>

                {createServerError ? (
                  <Text style={styles.serverError}>{createServerError}</Text>
                ) : null}

                <OnboardingPrimaryButton
                  label="Create Room →"
                  onPress={handleCreateRoom}
                  loading={busy}
                  style={{ marginTop: 8 }}
                />
              </View>
            ) : null}

            {/* === STEP 3A SUCCESS: ROOM CREATED === */}
            {step === 'step3_create_success' && createdRoom ? (
              <View style={styles.successWrap}>
                <OnboardingTitle
                  icon="checkmark-circle"
                  iconBg={welcomeColors.lightTeal}
                  iconColor={welcomeColors.teal}
                  title="Your room is ready!"
                  subtitle="Share this invitation with your roommates to bring everyone together."
                />

                <View style={styles.summaryCard}>
                  <SummaryRow label="Room name" value={createdRoom.name} />
                  <SummaryRow label="Room code" value={createdRoom.inviteCode} mono />
                  <SummaryRow
                    label="Available member slots"
                    value={`${Math.max(0, (createdRoom.maxMembers ?? maxMembers) - 1)} of ${createdRoom.maxMembers ?? maxMembers} remaining`}
                  />
                  <SummaryRow label="Your role" value="Room Admin" highlight last />
                </View>

                <View style={styles.qrSection}>
                  <QRCodeCard value={formatInvitationQrUrl(createdRoom.inviteCode)} />
                </View>

                <View style={styles.linkCard}>
                  <Text style={styles.linkLabel}>Invitation link</Text>
                  <Text style={styles.linkValue} selectable>
                    {formatInvitationLink(createdRoom.inviteCode)}
                  </Text>
                </View>

                <View style={styles.actionRow}>
                  <OnboardingSecondaryButton
                    label={copiedType === 'link' ? 'Copied Link!' : 'Copy Link'}
                    icon={copiedType === 'link' ? 'checkmark' : 'copy-outline'}
                    onPress={() =>
                      handleCopy(formatInvitationQrUrl(createdRoom.inviteCode), 'link')
                    }
                    style={{ flex: 1 }}
                  />
                  <OnboardingSecondaryButton
                    label={copiedType === 'code' ? 'Copied!' : 'Copy Code'}
                    icon={copiedType === 'code' ? 'checkmark' : 'key-outline'}
                    onPress={() => handleCopy(createdRoom.inviteCode, 'code')}
                    style={{ flex: 1 }}
                  />
                </View>

                <OnboardingSecondaryButton
                  label="Share Invitation"
                  icon="share-social-outline"
                  onPress={() => handleShareInvite(createdRoom)}
                  style={{ marginTop: 10 }}
                />

                <OnboardingPrimaryButton
                  label="Go to My Room →"
                  onPress={() => handleFinishOnboarding(createdRoom.id)}
                  loading={busy}
                  style={{ marginTop: 16 }}
                />
              </View>
            ) : null}

            {/* === STEP 3B: JOIN A ROOM === */}
            {step === 'step3_join' ? (
              <View>
                <OnboardingTitle
                  icon="enter-outline"
                  iconBg={welcomeColors.softBlue}
                  iconColor={welcomeColors.navy}
                  title="Join your room"
                  subtitle="Enter an invitation code or scan a QR code shared by your roommate."
                />

                <InvitationCodeInput
                  value={inviteInput}
                  onChangeText={(txt) => {
                    setInviteInput(txt);
                    if (joinError) setJoinError(null);
                  }}
                  error={joinError}
                />

                <OnboardingPrimaryButton
                  label="Join Room →"
                  onPress={() => executeJoin(inviteInput)}
                  loading={busy}
                />

                <View style={styles.orRow}>
                  <View style={styles.orLine} />
                  <Text style={styles.orText}>OR</Text>
                  <View style={styles.orLine} />
                </View>

                <View style={styles.qrJoinCard}>
                  <View style={styles.qrJoinIcon}>
                    <Ionicons
                      name="qr-code-outline"
                      size={26}
                      color={welcomeColors.teal}
                    />
                  </View>
                  <Text style={styles.qrJoinTitle}>Scan QR Code</Text>
                  <Text style={styles.qrJoinDesc}>
                    Scan the invitation QR code shared by your roommate.
                  </Text>
                  <OnboardingSecondaryButton
                    label="Open Camera"
                    icon="camera-outline"
                    onPress={() => setScannerOpen(true)}
                    style={{ width: '100%', marginTop: 12 }}
                  />
                </View>

                <QRScannerModal
                  visible={scannerOpen}
                  onClose={() => setScannerOpen(false)}
                  onScanned={(raw) => {
                    setInviteInput(raw);
                    executeJoin(raw);
                  }}
                />
              </View>
            ) : null}

            {/* === STEP 3B SUCCESS: JOINED ROOM === */}
            {step === 'step3_join_success' && joinedDetails ? (
              <View style={styles.successWrap}>
                <OnboardingTitle
                  icon="sparkles"
                  iconBg={welcomeColors.lightTeal}
                  iconColor={welcomeColors.teal}
                  title="Welcome to your new room!"
                  subtitle="You are now part of the shared home."
                />

                <View style={styles.summaryCard}>
                  <SummaryRow label="Room name" value={joinedDetails.room.name} />
                  <SummaryRow
                    label="Current members"
                    value={`${joinedDetails.memberCount} member${joinedDetails.memberCount === 1 ? '' : 's'}`}
                  />
                  <SummaryRow label="Room owner" value={joinedDetails.ownerName} />
                  <SummaryRow label="Your role" value="Member" highlight last />
                </View>

                <OnboardingPrimaryButton
                  label="Go to My Room →"
                  onPress={() => handleFinishOnboarding(joinedDetails.room.id)}
                  loading={busy}
                  style={{ marginTop: 18 }}
                />
              </View>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function SummaryRow({
  label,
  value,
  mono,
  highlight,
  last,
}: {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: boolean;
  last?: boolean;
}) {
  return (
    <View style={[styles.summaryRow, !last && styles.summaryDivider]}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text
        style={[
          styles.summaryValue,
          mono && styles.monoText,
          highlight && { color: welcomeColors.teal },
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: welcomeColors.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 32,
  },
  frame: {
    width: '100%',
    maxWidth: 460,
  },
  formCard: {
    backgroundColor: welcomeColors.white,
    borderRadius: 24,
    padding: 18,
    shadowColor: '#172B4D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  formCardTitle: {
    fontSize: 17.5,
    fontWeight: '800',
    color: welcomeColors.navy,
    marginBottom: 14,
  },
  helperFooter: {
    textAlign: 'center',
    fontSize: 12.5,
    color: welcomeColors.secondaryText,
    marginTop: 12,
  },
  serverError: {
    color: '#DC2626',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
  },
  stepperGroup: {
    marginBottom: 20,
  },
  stepperLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: welcomeColors.navy,
    marginBottom: 8,
  },
  stepperBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: welcomeColors.white,
    borderWidth: 1.5,
    borderColor: welcomeColors.lightBorder,
    borderRadius: 16,
    padding: 8,
  },
  stepperBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: welcomeColors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBtnDisabled: {
    opacity: 0.35,
  },
  stepperValue: {
    fontSize: 16,
    fontWeight: '800',
    color: welcomeColors.navy,
  },
  stepperHint: {
    fontSize: 12.5,
    color: welcomeColors.secondaryText,
    marginTop: 6,
    lineHeight: 18,
  },
  successWrap: {
    paddingTop: 16,
  },
  summaryCard: {
    backgroundColor: welcomeColors.white,
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: welcomeColors.lightBorder,
    marginBottom: 18,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  summaryDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  summaryLabel: {
    fontSize: 13.5,
    color: welcomeColors.secondaryText,
  },
  summaryValue: {
    fontSize: 14.5,
    fontWeight: '700',
    color: welcomeColors.navy,
  },
  monoText: {
    letterSpacing: 1.2,
  },
  qrSection: {
    marginBottom: 16,
  },
  linkCard: {
    backgroundColor: welcomeColors.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: welcomeColors.lightBorder,
    marginBottom: 12,
  },
  linkLabel: {
    fontSize: 11.5,
    fontWeight: '700',
    color: welcomeColors.secondaryText,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 4,
  },
  linkValue: {
    fontSize: 14.5,
    fontWeight: '700',
    color: welcomeColors.navy,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 20,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: welcomeColors.lightBorder,
  },
  orText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.6,
  },
  qrJoinCard: {
    backgroundColor: welcomeColors.white,
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: welcomeColors.lightBorder,
  },
  qrJoinIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: welcomeColors.lightTeal,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  qrJoinTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: welcomeColors.navy,
    marginBottom: 4,
  },
  qrJoinDesc: {
    fontSize: 13.5,
    color: welcomeColors.secondaryText,
    textAlign: 'center',
    lineHeight: 19,
  },
});
