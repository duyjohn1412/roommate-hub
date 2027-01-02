import React, { useMemo, useRef, useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../context/AppContext';
import { useI18n } from '../context/LanguageContext';
import { pickNextRotationAssignee } from '../domain/choreRules';
import { CameraEvidenceContent } from '../components/chores/CameraEvidenceModal';
import type {
  AssignmentMode,
  ChoreAssignment,
  ChoreAssignmentStatus,
  ChoreCaptureSession,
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
  const { t } = useI18n();
  const [filter, setFilter] = useState<FilterKey>('all');
  const [refreshing, setRefreshing] = useState(false);

  // Create / Edit Chore Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<ChoreAssignment | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignmentMode, setAssignmentMode] = useState<AssignmentMode>('manual');
  const [recurrenceRule, setRecurrenceRule] = useState('Weekly');
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [dueHours, setDueHours] = useState('24');
  const [checklistText, setChecklistText] = useState('');
  const [instructions, setInstructions] = useState('');
  const [busy, setBusy] = useState(false);

  // Chore Detail & Camera-Only Photo Completion State
  const [selected, setSelected] = useState<ChoreAssignment | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [cameraModalOpen, setCameraModalOpen] = useState(false);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [completionError, setCompletionError] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  if (!snapshot || !currentUserId) return null;

  const { room, members, assignments } = snapshot;
  const memberMap = useMemo(
    () => new Map(members.map((m) => [m.userId, m])),
    [members],
  );
  const currentMember = memberMap.get(currentUserId);
  const isOwner = currentMember?.role === 'owner' || room.ownerId === currentUserId;

  const canManageChore = (assignment: ChoreAssignment) =>
    isOwner || assignment.chore?.createdBy === currentUserId;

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
    setEditing(null);
    setTitle('');
    setDescription('');
    setAssignmentMode('manual');
    setRecurrenceRule('Weekly');
    setDueHours('24');
    setChecklistText('');
    setInstructions('');
    setAssigneeId(defaultAssignee);
    setCreateOpen(true);
  };

  const openEditModal = (assignment: ChoreAssignment) => {
    const hoursLeft = Math.max(
      1,
      Math.round((Date.parse(assignment.dueAt) - Date.now()) / (3600 * 1000)),
    );
    setEditing(assignment);
    setTitle(assignment.chore?.title ?? '');
    setDescription(assignment.chore?.description ?? '');
    setAssignmentMode(assignment.chore?.assignmentMode ?? 'manual');
    setRecurrenceRule(assignment.chore?.recurrenceRule ?? 'Weekly');
    setAssigneeId(assignment.assigneeId);
    setDueHours(String(hoursLeft));
    setChecklistText((assignment.chore?.checklist ?? []).join('\n'));
    setInstructions(assignment.chore?.completionInstructions ?? '');
    setSelected(null);
    setConfirmDelete(false);
    setCreateOpen(true);
  };

  const handleSaveChore = async () => {
    if (title.trim().length < 2) {
      Alert.alert('Missing title', 'Enter a chore title.');
      return;
    }
    const parsedHours = Number.parseInt(dueHours, 10);
    if (!Number.isFinite(parsedHours) || parsedHours <= 0) {
      Alert.alert('Invalid deadline', 'Enter due hours as a positive integer.');
      return;
    }
    const finalAssignee = editing
      ? assigneeId || editing.assigneeId
      : assignmentMode === 'rotation'
        ? pickNextRotationAssignee(
            members.map((m) => m.userId),
            assignments[0]?.assigneeId ?? null,
          )
        : assigneeId || currentUserId;

    setBusy(true);
    try {
      const payload = {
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
      };

      if (editing && repository.updateChore) {
        await repository.updateChore(
          {
            ...payload,
            choreId: editing.choreId,
            assignmentId: editing.id,
          },
          currentUserId,
        );
      } else {
        await repository.createChore(payload, currentUserId);
      }

      setEditing(null);
      setTitle('');
      setDescription('');
      setChecklistText('');
      setInstructions('');
      setCreateOpen(false);
      await refresh();
    } catch (err) {
      Alert.alert(
        'Error',
        err instanceof Error
          ? err.message
          : editing
            ? 'Failed to update chore'
            : 'Failed to create chore',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteChore = async (assignment: ChoreAssignment) => {
    if (!repository.deleteChore) return;
    setBusy(true);
    try {
      await repository.deleteChore({
        roomId: room.id,
        choreId: assignment.choreId,
        assignmentId: assignment.id,
        actorId: currentUserId,
      });
      setConfirmDelete(false);
      setSelected(null);
      await refresh();
    } catch (err) {
      Alert.alert('Cannot delete', err instanceof Error ? err.message : 'Failed to delete chore');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitCameraCapture = async (
    captureSession: ChoreCaptureSession,
  ) => {
    if (!selected || submitLockRef.current) return;
    setCompletionError(null);
    submitLockRef.current = true;
    setBusy(true);
    try {
      const result = await repository.completeChoreWithPhoto({
        assignmentId: selected.id,
        roomId: room.id,
        actorId: currentUserId,
        captureSession,
        simulateUploadFailure: simulateFailure,
      });
      await refresh();
      setSelected(result.completed);
      setCameraModalOpen(false);
      setSimulateFailure(false);

      const nextNote = result.nextAssignment
        ? `\n\nNext cycle auto-scheduled for ${memberMap.get(result.nextAssignment.assigneeId)?.profile.displayName ?? 'next roommate'} (due ${new Date(result.nextAssignment.dueAt).toLocaleDateString()}).`
        : '';

      Alert.alert(
        'Chore Completed',
        `Camera photo uploaded. The task automatically transitioned to Completed — no roommate approval needed.${nextNote}`,
      );
    } catch (err) {
      // Keeps chore Pending/incomplete and allows retry inside preview
      setCompletionError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
      submitLockRef.current = false;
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
          title={t.chores.title}
          subtitle={t.chores.subtitle}
          action={
            <TouchableOpacity style={styles.addBtn} onPress={openCreateModal}>
              <Ionicons name="add" size={18} color={colors.white} />
              <Text style={styles.addBtnText}>{t.chores.newBtn}</Text>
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
                label: `${t.choreStatus.overdue} (${assignments.filter((a) => a.status === 'overdue').length})`,
              },
              {
                value: 'completed',
                label: `${t.choreStatus.completed} (${assignments.filter((a) => a.status === 'completed').length})`,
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
                  setConfirmDelete(false);
                  setCameraModalOpen(false);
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
                      label={t.choreStatus[assignment.status]}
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

      {/* Create / Edit Chore Modal */}
      <ModalSheet
        visible={createOpen}
        title={editing ? t.chores.editModalTitle : t.chores.createModalTitle}
        onClose={() => {
          setCreateOpen(false);
          setEditing(null);
        }}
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
          label={editing ? t.chores.saveChanges : 'Create & Assign Chore'}
          icon="checkmark-circle-outline"
          onPress={handleSaveChore}
          loading={busy}
        />
      </ModalSheet>

      {/* Chore Detail & Camera-Only Photo Completion Modal (single Modal for iOS compatibility) */}
      <ModalSheet
        visible={Boolean(selected)}
        title={
          cameraModalOpen
            ? 'Camera Evidence'
            : (selected?.chore?.title ?? 'Chore Detail')
        }
        onClose={() => {
          if (busy) return;
          setCameraModalOpen(false);
          setConfirmDelete(false);
          setSelected(null);
        }}
      >
        {selected && cameraModalOpen ? (
          <CameraEvidenceContent
            assignmentId={selected.id}
            actorId={currentUserId}
            choreTitle={selected.chore?.title ?? 'Chore'}
            submitting={busy}
            submitError={completionError}
            onCancel={() => {
              if (!busy) {
                setCameraModalOpen(false);
                setCompletionError(null);
              }
            }}
            onSubmitCapture={handleSubmitCameraCapture}
          />
        ) : selected ? (
          <>
            <View style={styles.detailBadges}>
              <StatusBadge
                label={t.choreStatus[selected.status]}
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

            {canManageChore(selected) ? (
              <View style={styles.manageSection}>
                <View style={styles.manageBtnRow}>
                  {selected.status !== 'completed' && repository.updateChore ? (
                    <TouchableOpacity
                      style={styles.editChoreBtn}
                      onPress={() => openEditModal(selected)}
                      disabled={busy}
                    >
                      <Ionicons name="create-outline" size={16} color={colors.primary} />
                      <Text style={styles.editChoreText}>{t.chores.editBtn}</Text>
                    </TouchableOpacity>
                  ) : null}
                  {repository.deleteChore ? (
                    <TouchableOpacity
                      style={styles.deleteChoreBtn}
                      onPress={() => setConfirmDelete((prev) => !prev)}
                      disabled={busy}
                    >
                      <Ionicons name="trash-outline" size={16} color={colors.danger} />
                      <Text style={styles.deleteChoreText}>{t.chores.deleteBtn}</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {confirmDelete ? (
                  <View style={styles.deleteConfirmBox}>
                    <Text style={styles.deleteConfirmTitle}>
                      {t.chores.deleteConfirmTitle}
                    </Text>
                    <Text style={styles.deleteConfirmBody}>
                      {t.chores.deleteConfirmBody}
                    </Text>
                    <View style={styles.manageBtnRow}>
                      <TouchableOpacity
                        style={styles.cancelDeleteBtn}
                        onPress={() => setConfirmDelete(false)}
                        disabled={busy}
                      >
                        <Text style={styles.cancelDeleteText}>Cancel</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.confirmDeleteBtn}
                        onPress={() => handleDeleteChore(selected)}
                        disabled={busy}
                      >
                        <Text style={styles.confirmDeleteText}>
                          {t.chores.deleteBtn}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}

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
                  {t.choreEvidenceNote}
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
                <Text style={styles.label}>Camera-Only Completion Evidence</Text>
                <Text style={styles.evidenceDisclaimer}>
                  Only photos captured with your camera can be submitted as
                  completion evidence. No roommate approval is required.
                </Text>

                {selected.status === 'assigned' ? (
                  <SecondaryButton
                    label="Mark In Progress"
                    icon="play-outline"
                    onPress={() => handleStartChore(selected)}
                    style={{ marginVertical: spacing.sm }}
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
                  label="Take Completion Photo"
                  icon="camera-outline"
                  onPress={() => {
                    setCompletionError(null);
                    setCameraModalOpen(true);
                  }}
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
  manageSection: { marginBottom: spacing.md, gap: spacing.sm },
  manageBtnRow: { flexDirection: 'row', gap: spacing.sm },
  editChoreBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  editChoreText: { fontSize: 13, fontWeight: '700', color: colors.primary },
  deleteChoreBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.dangerBg,
  },
  deleteChoreText: { fontSize: 13, fontWeight: '700', color: colors.danger },
  deleteConfirmBox: {
    backgroundColor: colors.dangerBg,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 6,
  },
  deleteConfirmTitle: { fontSize: 13, fontWeight: '800', color: colors.danger },
  deleteConfirmBody: { fontSize: 12, color: colors.textPrimary, lineHeight: 17, marginBottom: 4 },
  cancelDeleteBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: radii.sm,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cancelDeleteText: { fontSize: 12.5, fontWeight: '700', color: colors.textPrimary },
  confirmDeleteBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: radii.sm,
    backgroundColor: colors.danger,
  },
  confirmDeleteText: { fontSize: 12.5, fontWeight: '700', color: colors.white },
});
