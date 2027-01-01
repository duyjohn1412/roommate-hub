import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { pickNextRotationAssignee } from '../domain/choreRules';
import { strings } from '../lib/i18n';
import { DEMO_SAMPLE_CHORE_PHOTO } from '../services';
import type {
  AssignmentMode,
  ChoreAssignment,
  ChoreAssignmentStatus,
} from '../types/domain';
import {
  AvatarCircle,
  Card,
  ChipSelector,
  EmptyState,
  ModalSheet,
  PrimaryButton,
  SecondaryButton,
  SectionTitle,
  StatusBadge,
  TextField,
  type BadgeTone,
} from '../components/ui';
import { colors, radii, spacing } from '../theme/tokens';

type FilterKey = 'all' | 'mine' | 'overdue' | 'completed';

const STATUS_BADGE_TONE: Record<ChoreAssignmentStatus, BadgeTone> = {
  assigned: 'info',
  in_progress: 'warning',
  completed: 'success',
  overdue: 'danger',
};

export function ChoresScreen() {
  const { snapshot, currentUserId, repository, mode, refresh } = useApp();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [refreshing, setRefreshing] = useState(false);

  // Create Chore Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignmentMode, setAssignmentMode] = useState<AssignmentMode>('manual');
  const [recurrenceRule, setRecurrenceRule] = useState('Weekly');
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [dueHours, setDueHours] = useState('24');
  const [checklistText, setChecklistText] = useState('');
  const [instructions, setInstructions] = useState('');
  const [busy, setBusy] = useState(false);

  // Chore Detail & Photo Completion State
  const [selected, setSelected] = useState<ChoreAssignment | null>(null);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [completionError, setCompletionError] = useState<string | null>(null);

  if (!snapshot || !currentUserId) return null;

  const { room, members, assignments } = snapshot;
  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.userId, m])),
    [members],
  );

  const filtered = assignments.filter((a) => {
    if (filter === 'mine') return a.assigneeId === currentUserId;
    if (filter === 'overdue') return a.status === 'overdue';
    if (filter === 'completed') return a.status === 'completed';
    return true;
  });

  const openCreateModal = () => {
    const defaultAssignee =
      assignmentMode === 'rotation'
        ? pickNextRotationAssignee(
            members.map((m) => m.userId),
            assignments[assignments.length - 1]?.assigneeId ?? null,
          )
        : members[0]?.userId ?? currentUserId;
    setAssigneeId(defaultAssignee);
    setCreateOpen(true);
  };

  const handleCreateChore = async () => {
    if (title.trim().length < 2) {
      Alert.alert('Missing title', 'Enter a chore title.');
      return;
    }
    const parsedHours = Number.parseInt(dueHours, 10);
    if (!Number.isFinite(parsedHours) || parsedHours <= 0) {
      Alert.alert('Invalid deadline', 'Enter due hours as a positive integer.');
      return;
    }
    const finalAssignee =
      assignmentMode === 'rotation'
        ? pickNextRotationAssignee(
            members.map((m) => m.userId),
            assignments[0]?.assigneeId ?? null,
          )
        : assigneeId || currentUserId;

    setBusy(true);
    try {
      await repository.createChore(
        {
          roomId: room.id,
          title: title.trim(),
          description: description.trim() || undefined,
          assignmentMode,
          recurrenceRule: assignmentMode === 'recurring' ? recurrenceRule.trim() : null,
          checklist: checklistText
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean),
          completionInstructions: instructions.trim() || undefined,
          assigneeId: finalAssignee,
          dueAt: new Date(Date.now() + parsedHours * 3600 * 1000).toISOString(),
        },
        currentUserId,
      );
      setTitle('');
      setDescription('');
      setChecklistText('');
      setInstructions('');
      setCreateOpen(false);
      await refresh();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to create chore');
    } finally {
      setBusy(false);
    }
  };

  const pickPhoto = async (source: 'camera' | 'library') => {
    setCompletionError(null);
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        'Permission required',
        `Please allow ${source === 'camera' ? 'camera' : 'photo library'} access to upload completion evidence.`,
      );
      return;
    }

    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ quality: 0.7, allowsEditing: false })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.7,
          });

    if (!result.canceled && result.assets[0]?.uri) {
      setPhotoUri(result.assets[0].uri);
    }
  };

  const handleCompleteWithPhoto = async () => {
    if (!selected) return;
    setCompletionError(null);
    if (!photoUri) {
      setCompletionError(
        'A completion photo is required. Upload or capture a photo before marking Completed.',
      );
      return;
    }
    setBusy(true);
    try {
      const result = await repository.completeChoreWithPhoto({
        assignmentId: selected.id,
        roomId: room.id,
        actorId: currentUserId,
        photoUri,
        simulateUploadFailure: simulateFailure,
      });
      await refresh();
      setSelected(result.completed);
      setPhotoUri(null);
      setSimulateFailure(false);

      const nextNote = result.nextAssignment
        ? `\n\nNext cycle auto-scheduled for ${memberMap.get(result.nextAssignment.assigneeId)?.profile.displayName ?? 'next roommate'} (due ${new Date(result.nextAssignment.dueAt).toLocaleDateString()}).`
        : '';

      Alert.alert(
        'Chore Completed',
        `Completion photo uploaded. The task automatically transitioned to Completed — no roommate approval needed.${nextNote}`,
      );
    } catch (err) {
      // Keeps chore incomplete and allows retry (v2.0 Section 4.3)
      setCompletionError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  const handleStartChore = async (assignment: ChoreAssignment) => {
    try {
      await repository.startChore(assignment.id, currentUserId, room.id);
      await refresh();
      setSelected({ ...assignment, status: 'in_progress' });
    } catch (err) {
      Alert.alert('Cannot start', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleReassign = async (assignment: ChoreAssignment, newAssigneeId: string) => {
    try {
      await repository.reassignChore(assignment.id, newAssigneeId, currentUserId, room.id);
      await refresh();
      setSelected({ ...assignment, assigneeId: newAssigneeId });
    } catch (err) {
      Alert.alert('Cannot reassign', err instanceof Error ? err.message : 'Error');
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView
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
          title="Smart Chores"
          subtitle="Photo upload marks tasks Completed automatically — no approval bottleneck"
          action={
            <TouchableOpacity style={styles.addBtn} onPress={openCreateModal}>
              <Ionicons name="add" size={18} color={colors.white} />
              <Text style={styles.addBtnText}>New</Text>
            </TouchableOpacity>
          }
        />

        <View style={{ marginBottom: spacing.md }}>
          <ChipSelector<FilterKey>
            options={[
              { value: 'all', label: `All (${assignments.length})` },
              {
                value: 'mine',
                label: `Mine (${assignments.filter((a) => a.assigneeId === currentUserId).length})`,
              },
              {
                value: 'overdue',
                label: `Overdue (${assignments.filter((a) => a.status === 'overdue').length})`,
              },
              {
                value: 'completed',
                label: `Completed (${assignments.filter((a) => a.status === 'completed').length})`,
              },
            ]}
            selected={filter}
            onSelect={setFilter}
          />
        </View>

        {filtered.length === 0 ? (
          <Card>
            <EmptyState
              icon="checkbox-outline"
              title="No chores in this view"
              message="Create a task or switch filters to see all household responsibilities."
            />
          </Card>
        ) : (
          filtered.map((assignment) => {
            const assignee = memberMap.get(assignment.assigneeId);
            const hasEvidence = (assignment.evidence?.length ?? 0) > 0;
            return (
              <TouchableOpacity
                key={assignment.id}
                activeOpacity={0.85}
                onPress={() => {
                  setSelected(assignment);
                  setPhotoUri(null);
                  setCompletionError(null);
                  setSimulateFailure(false);
                }}
              >
                <Card>
                  <View style={styles.choreTop}>
                    <View style={{ flex: 1, paddingRight: spacing.sm }}>
                      <Text style={styles.choreTitle}>
                        {assignment.chore?.title ?? 'Chore'}
                      </Text>
                      {assignment.chore?.description ? (
                        <Text style={styles.choreDesc} numberOfLines={2}>
                          {assignment.chore.description}
                        </Text>
                      ) : null}
                      {assignment.chore?.assignmentMode === 'rotation' ? (
                        <Text style={styles.modeTag}>↻ Auto-rotates on completion</Text>
                      ) : assignment.chore?.assignmentMode === 'recurring' ? (
                        <Text style={styles.modeTag}>
                          ↻ Repeats: {assignment.chore.recurrenceRule ?? 'Weekly'}
                        </Text>
                      ) : null}
                    </View>
                    <StatusBadge
                      label={strings.choreStatus[assignment.status]}
                      tone={STATUS_BADGE_TONE[assignment.status]}
                    />
                  </View>

                  <View style={styles.choreFooter}>
                    <View style={styles.assigneeRow}>
                      <AvatarCircle
                        name={assignee?.profile.displayName ?? '?'}
                        size={26}
                        index={members.findIndex((m) => m.userId === assignment.assigneeId)}
                      />
                      <Text style={styles.assigneeText}>
                        {assignee?.profile.displayName ?? 'Roommate'}
                        {assignment.assigneeId === currentUserId ? ' (You)' : ''}
                      </Text>
                    </View>
                    <View style={styles.metaRight}>
                      {hasEvidence ? (
                        <Ionicons
                          name="image-outline"
                          size={15}
                          color={colors.success}
                        />
                      ) : null}
                      <Text
                        style={[
                          styles.dueText,
                          assignment.status === 'overdue' && { color: colors.danger },
                        ]}
                      >
                        Due {new Date(assignment.dueAt).toLocaleDateString()}
                      </Text>
                    </View>
                  </View>
                </Card>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {/* Create Chore Modal */}
      <ModalSheet
        visible={createOpen}
        title="Create Smart Chore"
        onClose={() => setCreateOpen(false)}
      >
        <TextField
          label="Chore Title"
          placeholder="e.g., Clean the kitchen"
          value={title}
          onChangeText={setTitle}
        />
        <TextField
          label="Description"
          placeholder="Wipe stove, counters, and sink strainer"
          value={description}
          onChangeText={setDescription}
          multiline
        />

        <Text style={styles.label}>Assignment Mode</Text>
        <View style={{ marginBottom: spacing.md }}>
          <ChipSelector<AssignmentMode>
            options={[
              { value: 'manual', label: 'Manual' },
              { value: 'rotation', label: 'Rotation' },
              { value: 'recurring', label: 'Recurring' },
            ]}
            selected={assignmentMode}
            onSelect={setAssignmentMode}
          />
        </View>

        {assignmentMode === 'recurring' ? (
          <TextField
            label="Recurrence Schedule"
            placeholder="e.g., Every Tue & Fri"
            value={recurrenceRule}
            onChangeText={setRecurrenceRule}
          />
        ) : null}

        {assignmentMode !== 'rotation' ? (
          <>
            <Text style={styles.label}>Assign To</Text>
            <View style={{ marginBottom: spacing.md }}>
              <ChipSelector
                options={members.map((m) => ({
                  value: m.userId,
                  label: m.profile.displayName,
                }))}
                selected={assigneeId}
                onSelect={setAssigneeId}
              />
            </View>
          </>
        ) : (
          <Text style={styles.hintBox}>
            Rotation mode will automatically pick the next roommate in sequence.
          </Text>
        )}

        <TextField
          label="Due in (hours)"
          value={dueHours}
          onChangeText={setDueHours}
          keyboardType="number-pad"
        />
        <TextField
          label="Checklist items (one per line, optional)"
          placeholder={'Wipe counters\nEmpty bin'}
          value={checklistText}
          onChangeText={setChecklistText}
          multiline
        />
        <TextField
          label="Photo Completion Instructions"
          placeholder="e.g., Take one photo of the clean sink and counter"
          value={instructions}
          onChangeText={setInstructions}
        />
        <PrimaryButton
          label="Create & Assign Chore"
          icon="checkmark-circle-outline"
          onPress={handleCreateChore}
          loading={busy}
        />
      </ModalSheet>

      {/* Chore Detail & Photo Completion Modal */}
      <ModalSheet
        visible={Boolean(selected)}
        title={selected?.chore?.title ?? 'Chore Detail'}
        onClose={() => setSelected(null)}
      >
        {selected ? (
          <>
            <View style={styles.detailBadges}>
              <StatusBadge
                label={strings.choreStatus[selected.status]}
                tone={STATUS_BADGE_TONE[selected.status]}
              />
              <StatusBadge
                label={selected.chore?.assignmentMode ?? 'manual'}
                tone="neutral"
              />
              {selected.chore?.recurrenceRule ? (
                <StatusBadge label={selected.chore.recurrenceRule} tone="info" />
              ) : null}
            </View>

            {selected.chore?.description ? (
              <Text style={styles.detailBody}>{selected.chore.description}</Text>
            ) : null}

            <Text style={styles.detailMeta}>
              Assigned to:{' '}
              <Text style={{ fontWeight: '700' }}>
                {memberMap.get(selected.assigneeId)?.profile.displayName ?? 'Roommate'}
              </Text>{' '}
              · Due: {new Date(selected.dueAt).toLocaleString()}
            </Text>

            {selected.chore && selected.chore.checklist.length > 0 ? (
              <Card style={{ backgroundColor: colors.surfaceMuted }}>
                <Text style={styles.label}>Checklist</Text>
                {selected.chore.checklist.map((item, i) => (
                  <View key={`${item}-${i}`} style={styles.checkRow}>
                    <Ionicons
                      name="ellipse-outline"
                      size={14}
                      color={colors.textSecondary}
                    />
                    <Text style={styles.checkText}>{item}</Text>
                  </View>
                ))}
              </Card>
            ) : null}

            {selected.status === 'completed' ? (
              <Card>
                <Text style={styles.label}>Completion Evidence</Text>
                <Text style={styles.evidenceDisclaimer}>
                  {strings.choreEvidenceNote}
                </Text>
                {selected.evidence?.map((ev) => (
                  <View key={ev.id} style={{ marginTop: spacing.sm }}>
                    {ev.previewUrl ? (
                      <Image
                        source={{ uri: ev.previewUrl }}
                        style={styles.evidenceImage}
                        resizeMode="cover"
                      />
                    ) : null}
                    <Text style={styles.timestampText}>
                      Uploaded by{' '}
                      {memberMap.get(ev.uploadedBy)?.profile.displayName ?? 'Roommate'} on{' '}
                      {new Date(ev.uploadedAt).toLocaleString()}
                    </Text>
                  </View>
                ))}
              </Card>
            ) : selected.assigneeId === currentUserId ? (
              <Card>
                <Text style={styles.label}>Complete with Photo Evidence</Text>
                <Text style={styles.evidenceDisclaimer}>
                  Upload a completion photo to automatically mark this chore Completed.
                  No roommate approval is required.
                </Text>

                {selected.status === 'assigned' ? (
                  <SecondaryButton
                    label="Mark In Progress"
                    icon="play-outline"
                    onPress={() => handleStartChore(selected)}
                    style={{ marginVertical: spacing.sm }}
                  />
                ) : null}

                <View style={styles.photoBtnRow}>
                  <SecondaryButton
                    label="Camera"
                    icon="camera-outline"
                    onPress={() => pickPhoto('camera')}
                    style={{ flex: 1 }}
                  />
                  <SecondaryButton
                    label="Library"
                    icon="images-outline"
                    onPress={() => pickPhoto('library')}
                    style={{ flex: 1 }}
                  />
                </View>

                {mode === 'demo' ? (
                  <TouchableOpacity
                    style={styles.samplePhotoBtn}
                    onPress={() => {
                      setPhotoUri(DEMO_SAMPLE_CHORE_PHOTO);
                      setCompletionError(null);
                    }}
                  >
                    <Ionicons name="sparkles-outline" size={16} color={colors.primary} />
                    <Text style={styles.samplePhotoText}>
                      Use Sample Clean-Kitchen Photo (Demo)
                    </Text>
                  </TouchableOpacity>
                ) : null}

                {photoUri ? (
                  <Image
                    source={{ uri: photoUri }}
                    style={[styles.evidenceImage, { marginTop: spacing.sm }]}
                    resizeMode="cover"
                  />
                ) : null}

                {mode === 'demo' ? (
                  <View style={styles.toggleRow}>
                    <Text style={styles.toggleLabel}>
                      Simulate upload failure (verify chore stays incomplete)
                    </Text>
                    <Switch
                      value={simulateFailure}
                      onValueChange={setSimulateFailure}
                      trackColor={{ false: colors.border, true: colors.danger }}
                    />
                  </View>
                ) : null}

                {completionError ? (
                  <Text style={styles.errorBox}>{completionError}</Text>
                ) : null}

                <PrimaryButton
                  label="Upload Photo & Complete Chore"
                  icon="cloud-upload-outline"
                  onPress={handleCompleteWithPhoto}
                  loading={busy}
                  style={{ marginTop: spacing.sm }}
                />
              </Card>
            ) : (
              <Card>
                <Text style={styles.evidenceDisclaimer}>
                  Only the assigned roommate (
                  {memberMap.get(selected.assigneeId)?.profile.displayName}) can upload
                  the completion photo unless this task is reassigned.
                </Text>
                <Text style={[styles.label, { marginTop: spacing.md }]}>
                  Reassign chore
                </Text>
                <ChipSelector
                  options={members.map((m) => ({
                    value: m.userId,
                    label: m.profile.displayName,
                  }))}
                  selected={selected.assigneeId}
                  onSelect={(uid) => handleReassign(selected, uid)}
                />
              </Card>
            )}
          </>
        ) : null}
      </ModalSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: spacing.lg, paddingBottom: 32 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
    gap: 3,
  },
  addBtnText: { color: colors.white, fontWeight: '700', fontSize: 13 },
  choreTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  choreTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary },
  choreDesc: { fontSize: 13, color: colors.textSecondary, marginTop: 4, lineHeight: 18 },
  modeTag: { fontSize: 11, color: colors.primary, fontWeight: '600', marginTop: 4 },
  choreFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceMuted,
  },
  assigneeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  assigneeText: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
  metaRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dueText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  label: { fontSize: 13, fontWeight: '700', color: colors.textPrimary, marginBottom: 6 },
  hintBox: {
    fontSize: 13,
    color: colors.info,
    backgroundColor: colors.infoBg,
    padding: spacing.sm,
    borderRadius: radii.sm,
    marginBottom: spacing.md,
  },
  detailBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.sm },
  detailBody: { fontSize: 14, color: colors.textPrimary, lineHeight: 20, marginBottom: spacing.sm },
  detailMeta: { fontSize: 13, color: colors.textSecondary, marginBottom: spacing.md },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  checkText: { fontSize: 14, color: colors.textPrimary },
  evidenceDisclaimer: { fontSize: 12, color: colors.textSecondary, lineHeight: 17 },
  evidenceImage: {
    width: '100%',
    height: 190,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
  },
  timestampText: { fontSize: 11, color: colors.textMuted, marginTop: 6 },
  photoBtnRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  samplePhotoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    marginTop: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  samplePhotoText: { fontSize: 13, fontWeight: '600', color: colors.primary },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    gap: 10,
  },
  toggleLabel: { flex: 1, fontSize: 12, color: colors.textSecondary },
  errorBox: {
    marginTop: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.dangerBg,
    color: colors.danger,
    borderRadius: radii.sm,
    fontSize: 13,
    fontWeight: '600',
  },
});
