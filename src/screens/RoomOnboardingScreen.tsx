import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { SUPPORTED_CURRENCIES } from '../domain/currency';
import {
  Card,
  ChipSelector,
  PrimaryButton,
  SecondaryButton,
  TextField,
} from '../components/ui';
import { colors, spacing } from '../theme/tokens';

export function RoomOnboardingScreen() {
  const { repository, currentUserId, setActiveRoom, signOut } = useApp();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [timezone, setTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
  );
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    if (!currentUserId) return;
    if (name.trim().length < 2) {
      setError('Enter a room name (at least 2 characters).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const room = await repository.createRoom(
        {
          name: name.trim(),
          description: description.trim() || undefined,
          defaultCurrency: currency,
          timezone: timezone.trim() || 'UTC',
        },
        currentUserId,
      );
      await setActiveRoom(room.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create room');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    if (!currentUserId) return;
    if (!inviteCode.trim()) {
      setError('Enter an invite code.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const room = await repository.joinRoomByCode(inviteCode.trim(), currentUserId);
      await setActiveRoom(room.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join room');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Set up your shared room</Text>
        <Text style={styles.subtitle}>
          Create a new apartment or dorm workspace, or join your roommates with an invite
          code.
        </Text>

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Card>
          <Text style={styles.cardHeading}>Create a new room</Text>
          <TextField
            label="Room Name"
            placeholder="e.g., Apt 4B — International House"
            value={name}
            onChangeText={setName}
          />
          <TextField
            label="Description (optional)"
            placeholder="Shared dorm room or off-campus flat"
            value={description}
            onChangeText={setDescription}
          />
          <Text style={styles.fieldLabel}>Default Currency (ISO 4217)</Text>
          <View style={{ marginBottom: spacing.md }}>
            <ChipSelector
              options={SUPPORTED_CURRENCIES.slice(0, 10).map((c) => ({
                value: c.code,
                label: `${c.code} (${c.symbol.trim()})`,
              }))}
              selected={currency}
              onSelect={setCurrency}
            />
          </View>
          <TextField
            label="Timezone (IANA)"
            placeholder="America/Chicago"
            value={timezone}
            onChangeText={setTimezone}
            hint="Used for due-date checks and overdue reminders."
          />
          <PrimaryButton
            label="Create Room"
            icon="add-circle-outline"
            onPress={handleCreate}
            loading={busy}
          />
        </Card>

        <Card>
          <Text style={styles.cardHeading}>Join an existing room</Text>
          <TextField
            label="Invite Code"
            placeholder="e.g., INTL4B27"
            autoCapitalize="characters"
            value={inviteCode}
            onChangeText={setInviteCode}
          />
          <SecondaryButton
            label="Join with Code"
            icon="enter-outline"
            onPress={handleJoin}
            disabled={busy}
          />
        </Card>

        <SecondaryButton label="Back / Sign Out" onPress={signOut} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  container: { padding: spacing.lg, paddingBottom: spacing.xxl },
  title: { fontSize: 24, fontWeight: '800', color: colors.primaryDark },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    marginTop: 6,
    marginBottom: spacing.lg,
    lineHeight: 20,
  },
  cardHeading: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 6,
  },
  error: {
    color: colors.danger,
    backgroundColor: colors.dangerBg,
    padding: spacing.md,
    borderRadius: 10,
    marginBottom: spacing.md,
    fontWeight: '600',
  },
});
