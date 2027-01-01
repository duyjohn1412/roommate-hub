import { getSupabaseClient } from '../lib/supabase';
import { evaluateReceiptExtraction } from '../domain/receiptSchema';
import {
  DEFAULT_ROOM_MEMBERS,
  parseInvitationInput,
  type AgeRange,
  type OnboardingProfileData,
} from '../domain/onboarding';
import type {
  ChoreAssignment,
  Expense,
  ExpenseParticipant,
  Room,
  RoomMember,
  RoomSettings,
  RoomSnapshot,
  RoomStatusType,
} from '../types/domain';
import type {
  CreateChoreInput,
  CreateExpenseInput,
  CreateRoomInput,
  ReminderCheckResult,
  RoommateRepository,
  ScanReceiptInput,
} from './repository';

async function uploadImageToPrivateBucket(
  bucket: 'receipts' | 'chore-evidence',
  roomId: string,
  folderEntityId: string,
  localUri: string,
): Promise<string> {
  const supabase = getSupabaseClient();
  const response = await fetch(localUri);
  const arrayBuffer = await response.arrayBuffer();
  const path = `${roomId}/${folderEntityId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, arrayBuffer, {
      contentType: 'image/jpeg',
      upsert: false,
    });
  if (error) {
    throw new Error(`Upload failed: ${error.message}`);
  }
  return path;
}

async function signStoragePath(
  bucket: 'receipts' | 'chore-evidence',
  path: string | null,
): Promise<string | null> {
  if (!path) return null;
  const supabase = getSupabaseClient();
  const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

export const supabaseRepository: RoommateRepository = {
  mode: 'live',

  async getRoomSnapshot(roomId: string, currentUserId: string): Promise<RoomSnapshot> {
    const supabase = getSupabaseClient();

    const [
      roomRes,
      settingsRes,
      membersRes,
      choresRes,
      assignmentsRes,
      evidenceRes,
      expensesRes,
      itemsRes,
      participantsRes,
      confirmationsRes,
      notifsRes,
      logsRes,
    ] = await Promise.all([
      supabase.from('rooms').select('*').eq('id', roomId).single(),
      supabase.from('room_settings').select('*').eq('room_id', roomId).single(),
      supabase
        .from('room_members')
        .select('*, profiles(*)')
        .eq('room_id', roomId)
        .eq('membership_status', 'active'),
      supabase.from('chores').select('*').eq('room_id', roomId),
      supabase.from('chore_assignments').select('*').eq('room_id', roomId).order('due_at', { ascending: true }),
      supabase.from('chore_evidence').select('*').eq('room_id', roomId),
      supabase.from('expenses').select('*').eq('room_id', roomId).order('created_at', { ascending: false }),
      supabase.from('expense_items').select('*').eq('room_id', roomId),
      supabase.from('expense_participants').select('*').eq('room_id', roomId),
      supabase.from('payment_confirmations').select('*').eq('room_id', roomId).order('created_at', { ascending: false }),
      supabase
        .from('notifications')
        .select('*')
        .eq('room_id', roomId)
        .eq('recipient_id', currentUserId)
        .order('created_at', { ascending: false }),
      supabase
        .from('activity_logs')
        .select('*')
        .eq('room_id', roomId)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    if (roomRes.error || !roomRes.data) {
      throw new Error(roomRes.error?.message ?? 'Room not found');
    }

    const r = roomRes.data;
    const room: Room = {
      id: r.id,
      name: r.name,
      description: r.description,
      ownerId: r.owner_id,
      defaultCurrency: r.default_currency,
      timezone: r.timezone,
      inviteCode: r.invite_code,
      houseRules: Array.isArray(r.house_rules) ? r.house_rules : [],
      createdAt: r.created_at,
    };

    const s = settingsRes.data;
    const settings: RoomSettings = {
      roomId: room.id,
      defaultDueHours: s?.default_due_hours ?? 48,
      reminderCooldownHours: s?.reminder_cooldown_hours ?? 24,
      maxRemindersPerParticipant: s?.max_reminders_per_participant ?? 3,
      choreDueSoonHours: s?.chore_due_soon_hours ?? 6,
      defaultChoreMode: s?.default_chore_mode ?? 'manual',
    };

    const members: RoomMember[] = (membersRes.data ?? []).map((m: Record<string, any>) => ({
      id: m.id,
      roomId: m.room_id,
      userId: m.user_id,
      role: m.role,
      joinedAt: m.joined_at,
      membershipStatus: m.membership_status,
      personalStatus: m.personal_status,
      profile: {
        id: m.profiles.id,
        displayName: m.profiles.display_name,
        avatarUrl: m.profiles.avatar_url,
        locale: m.profiles.locale,
        originLabel: m.profiles.origin_label ?? undefined,
        createdAt: m.profiles.created_at,
      },
    }));

    const chores = (choresRes.data ?? []).map((c: Record<string, any>) => ({
      id: c.id,
      roomId: c.room_id,
      title: c.title,
      description: c.description,
      assignmentMode: c.assignment_mode,
      recurrenceRule: c.recurrence_rule,
      checklist: Array.isArray(c.checklist) ? c.checklist : [],
      completionInstructions: c.completion_instructions,
      createdBy: c.created_by,
      createdAt: c.created_at,
    }));
    const choreMap = new Map(chores.map((c) => [c.id, c]));

    const signedEvidenceRows = await Promise.all(
      (evidenceRes.data ?? []).map(async (ev: Record<string, any>) => ({
        id: ev.id,
        assignmentId: ev.assignment_id,
        uploadedBy: ev.uploaded_by,
        storagePath: ev.storage_path,
        previewUrl: await signStoragePath('chore-evidence', ev.storage_path),
        uploadedAt: ev.uploaded_at,
      })),
    );

    const assignments: ChoreAssignment[] = (assignmentsRes.data ?? []).map(
      (a: Record<string, any>) => ({
        id: a.id,
        choreId: a.chore_id,
        roomId: a.room_id,
        assigneeId: a.assignee_id,
        dueAt: a.due_at,
        status: a.status,
        completedAt: a.completed_at,
        createdAt: a.created_at,
        updatedAt: a.updated_at,
        chore: choreMap.get(a.chore_id),
        evidence: signedEvidenceRows.filter((ev) => ev.assignmentId === a.id),
      }),
    );

    const expenses: Expense[] = await Promise.all(
      (expensesRes.data ?? []).map(async (e: Record<string, any>) => {
        const expParticipants: ExpenseParticipant[] = (participantsRes.data ?? [])
          .filter((p: Record<string, any>) => p.expense_id === e.id)
          .map((p: Record<string, any>) => ({
            id: p.id,
            expenseId: p.expense_id,
            userId: p.user_id,
            shareMinor: Number(p.share_minor),
            paymentStatus: p.payment_status,
            updatedAt: p.updated_at,
          }));
        const partIds = new Set(expParticipants.map((p) => p.id));

        return {
          id: e.id,
          roomId: e.room_id,
          title: e.title,
          merchant: e.merchant,
          transactionDate: e.transaction_date,
          createdBy: e.created_by,
          paidBy: e.paid_by,
          currencyCode: e.currency_code,
          subtotalMinor: e.subtotal_minor !== null ? Number(e.subtotal_minor) : null,
          taxMinor: e.tax_minor !== null ? Number(e.tax_minor) : null,
          discountMinor: e.discount_minor !== null ? Number(e.discount_minor) : null,
          totalMinor: Number(e.total_minor),
          splitMethod: e.split_method,
          dueAt: e.due_at,
          receiptStoragePath: e.receipt_storage_path,
          receiptPreviewUrl: await signStoragePath('receipts', e.receipt_storage_path),
          needsReview: Boolean(e.needs_review),
          createdAt: e.created_at,
          items: (itemsRes.data ?? [])
            .filter((i: Record<string, any>) => i.expense_id === e.id)
            .map((i: Record<string, any>) => ({
              id: i.id,
              expenseId: i.expense_id,
              name: i.name,
              quantity: Number(i.quantity),
              unitPriceMinor: Number(i.unit_price_minor),
              lineTotalMinor: Number(i.line_total_minor),
            })),
          participants: expParticipants,
          confirmations: (confirmationsRes.data ?? [])
            .filter((c: Record<string, any>) => partIds.has(c.participant_id))
            .map((c: Record<string, any>) => ({
              id: c.id,
              participantId: c.participant_id,
              actorId: c.actor_id,
              action: c.action,
              note: c.note,
              createdAt: c.created_at,
            })),
        };
      }),
    );

    const notifications = (notifsRes.data ?? []).map((n: Record<string, any>) => ({
      id: n.id,
      roomId: n.room_id,
      recipientId: n.recipient_id,
      type: n.type,
      title: n.title,
      body: n.body,
      payload: n.payload ?? {},
      readAt: n.read_at,
      createdAt: n.created_at,
    }));

    const activityLogs = (logsRes.data ?? []).map((l: Record<string, any>) => ({
      id: l.id,
      roomId: l.room_id,
      actorId: l.actor_id,
      eventType: l.event_type,
      entityType: l.entity_type,
      entityId: l.entity_id,
      summary: l.summary,
      createdAt: l.created_at,
    }));

    return {
      room,
      settings,
      members,
      chores,
      assignments,
      expenses,
      notifications,
      activityLogs,
    };
  },

  async getOnboardingProfile(userId: string): Promise<OnboardingProfileData | null> {
    const supabase = getSupabaseClient();
    const { data } = await supabase
      .from('profiles')
      .select('display_name, age_range, residence_country, preferred_language, onboarding_completed')
      .eq('id', userId)
      .maybeSingle();
    if (!data) return null;
    return {
      fullName: data.display_name ?? '',
      ageRange: (data.age_range as AgeRange | null) ?? '',
      residenceCountry: data.residence_country ?? '',
      preferredLanguage: data.preferred_language ?? 'English',
      onboardingCompleted: Boolean(data.onboarding_completed),
    };
  },

  async saveOnboardingProfile(
    _userId: string,
    input: OnboardingProfileData,
  ): Promise<OnboardingProfileData> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('upsert_onboarding_profile', {
      p_full_name: input.fullName.trim(),
      p_age_range: input.ageRange,
      p_residence_country: input.residenceCountry.trim() || null,
      p_preferred_language: input.preferredLanguage || 'English',
    });
    if (error || !data) throw new Error(error?.message ?? 'Failed to save profile');
    return {
      fullName: data.display_name,
      ageRange: (data.age_range as AgeRange | null) ?? '',
      residenceCountry: data.residence_country ?? '',
      preferredLanguage: data.preferred_language ?? 'English',
      onboardingCompleted: Boolean(data.onboarding_completed),
    };
  },

  async completeOnboarding(): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc('complete_user_onboarding');
    if (error) throw new Error(error.message);
  },

  async getJoinRoomDetails(roomId: string) {
    const supabase = getSupabaseClient();
    const [{ data: room, error: roomErr }, { count }] = await Promise.all([
      supabase.from('rooms').select('*').eq('id', roomId).single(),
      supabase
        .from('room_members')
        .select('id', { count: 'exact', head: true })
        .eq('room_id', roomId)
        .eq('membership_status', 'active'),
    ]);
    if (roomErr || !room) throw new Error(roomErr?.message ?? 'Room not found');
    const { data: ownerProf } = await supabase
      .from('profiles')
      .select('display_name')
      .eq('id', room.owner_id)
      .maybeSingle();
    return {
      room: {
        id: room.id,
        name: room.name,
        description: room.description,
        ownerId: room.owner_id,
        defaultCurrency: room.default_currency,
        timezone: room.timezone,
        inviteCode: room.invite_code,
        maxMembers: room.max_members ?? DEFAULT_ROOM_MEMBERS,
        houseRules: room.house_rules ?? [],
        createdAt: room.created_at,
      },
      memberCount: count ?? 1,
      ownerName: ownerProf?.display_name ?? 'Room Admin',
    };
  },

  async createRoom(input: CreateRoomInput): Promise<Room> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('create_room_with_owner', {
      p_name: input.name,
      p_description: input.description ?? null,
      p_default_currency: input.defaultCurrency,
      p_timezone: input.timezone,
      p_max_members: input.maxMembers ?? DEFAULT_ROOM_MEMBERS,
    });
    if (error || !data) throw new Error(error?.message ?? 'Failed to create room');
    return {
      id: data.id,
      name: data.name,
      description: data.description,
      ownerId: data.owner_id,
      defaultCurrency: data.default_currency,
      timezone: data.timezone,
      inviteCode: data.invite_code,
      maxMembers: data.max_members ?? input.maxMembers ?? DEFAULT_ROOM_MEMBERS,
      houseRules: data.house_rules ?? [],
      createdAt: data.created_at,
    };
  },

  async joinRoomByCode(inviteCode: string): Promise<Room> {
    const supabase = getSupabaseClient();
    const normalized = parseInvitationInput(inviteCode);
    const { data, error } = await supabase.rpc('join_room_by_code', {
      p_invite_code: normalized,
    });
    if (error || !data) throw new Error(error?.message ?? 'Failed to join room');
    return {
      id: data.id,
      name: data.name,
      description: data.description,
      ownerId: data.owner_id,
      defaultCurrency: data.default_currency,
      timezone: data.timezone,
      inviteCode: data.invite_code,
      maxMembers: data.max_members ?? DEFAULT_ROOM_MEMBERS,
      houseRules: data.house_rules ?? [],
      createdAt: data.created_at,
    };
  },

  async updatePersonalStatus(roomId: string, userId: string, status: RoomStatusType) {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('room_members')
      .update({ personal_status: status })
      .eq('room_id', roomId)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
  },

  async updateHouseRules(roomId: string, rules: string[]) {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('rooms')
      .update({ house_rules: rules })
      .eq('id', roomId);
    if (error) throw new Error(error.message);
  },

  async updateRoomSettings(roomId: string, patch) {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('room_settings')
      .update({
        default_due_hours: patch.defaultDueHours,
        reminder_cooldown_hours: patch.reminderCooldownHours,
        max_reminders_per_participant: patch.maxRemindersPerParticipant,
        chore_due_soon_hours: patch.choreDueSoonHours,
        default_chore_mode: patch.defaultChoreMode,
      })
      .eq('room_id', roomId)
      .select('*')
      .single();
    if (error || !data) throw new Error(error?.message ?? 'Failed to update settings');
    return {
      roomId: data.room_id,
      defaultDueHours: data.default_due_hours,
      reminderCooldownHours: data.reminder_cooldown_hours,
      maxRemindersPerParticipant: data.max_reminders_per_participant,
      choreDueSoonHours: data.chore_due_soon_hours,
      defaultChoreMode: data.default_chore_mode,
    };
  },

  async createChore(input: CreateChoreInput, actorId: string): Promise<ChoreAssignment> {
    const supabase = getSupabaseClient();
    const { data: chore, error: choreErr } = await supabase
      .from('chores')
      .insert({
        room_id: input.roomId,
        title: input.title,
        description: input.description ?? null,
        assignment_mode: input.assignmentMode,
        recurrence_rule: input.recurrenceRule ?? null,
        checklist: input.checklist ?? [],
        completion_instructions: input.completionInstructions ?? null,
        created_by: actorId,
      })
      .select('*')
      .single();
    if (choreErr || !chore) throw new Error(choreErr?.message ?? 'Failed to create chore');

    const { data: assign, error: assignErr } = await supabase
      .from('chore_assignments')
      .insert({
        chore_id: chore.id,
        room_id: input.roomId,
        assignee_id: input.assigneeId,
        due_at: input.dueAt,
        status: 'assigned',
      })
      .select('*')
      .single();
    if (assignErr || !assign) throw new Error(assignErr?.message ?? 'Failed to assign chore');

    return {
      id: assign.id,
      choreId: assign.chore_id,
      roomId: assign.room_id,
      assigneeId: assign.assignee_id,
      dueAt: assign.due_at,
      status: assign.status,
      completedAt: assign.completed_at,
      createdAt: assign.created_at,
      updatedAt: assign.updated_at,
    };
  },

  async startChore(assignmentId: string) {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('chore_assignments')
      .update({ status: 'in_progress', updated_at: new Date().toISOString() })
      .eq('id', assignmentId);
    if (error) throw new Error(error.message);
  },

  async reassignChore(assignmentId: string, newAssigneeId: string) {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('chore_assignments')
      .update({ assignee_id: newAssigneeId, updated_at: new Date().toISOString() })
      .eq('id', assignmentId);
    if (error) throw new Error(error.message);
  },

  async completeChoreWithPhoto(input) {
    const supabase = getSupabaseClient();
    if (input.simulateUploadFailure) {
      throw new Error('Simulated upload failure. Chore remains incomplete.');
    }

    const { data: existing, error: fetchErr } = await supabase
      .from('chore_assignments')
      .select('id, room_id')
      .eq('id', input.assignmentId)
      .single();
    if (fetchErr || !existing) throw new Error('Assignment not found');

    const storagePath = await uploadImageToPrivateBucket(
      'chore-evidence',
      existing.room_id,
      input.assignmentId,
      input.photoUri,
    );

    const { data, error } = await supabase.rpc('complete_chore_with_evidence', {
      p_assignment_id: input.assignmentId,
      p_storage_path: storagePath,
    });
    if (error || !data) throw new Error(error?.message ?? 'Failed to complete chore');

    return {
      id: data.id,
      choreId: data.chore_id,
      roomId: data.room_id,
      assigneeId: data.assignee_id,
      dueAt: data.due_at,
      status: data.status,
      completedAt: data.completed_at,
      createdAt: data.created_at,
      updatedAt: data.updated_at,
    };
  },

  async scanReceipt(input: ScanReceiptInput) {
    const supabase = getSupabaseClient();
    if (!input.photoUri) {
      throw new Error('Please capture or select a receipt photo first.');
    }
    const storagePath = await uploadImageToPrivateBucket(
      'receipts',
      input.roomId,
      'pending-scan',
      input.photoUri,
    );
    const { data, error } = await supabase.functions.invoke('extract-receipt', {
      body: {
        roomId: input.roomId,
        storagePath,
        mimeType: input.mimeType ?? 'image/jpeg',
      },
    });
    if (error) throw new Error(error.message);

    const previewUrl = await signStoragePath('receipts', storagePath);
    if (data?.extraction) {
      return {
        ...data,
        storagePath,
        previewUrl,
      };
    }
    return evaluateReceiptExtraction(data, { storagePath, previewUrl });
  },

  async createExpense(input: CreateExpenseInput): Promise<Expense> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('create_expense_with_split', {
      p_room_id: input.roomId,
      p_title: input.title,
      p_merchant: input.merchant ?? null,
      p_transaction_date: input.transactionDate ?? null,
      p_currency_code: input.currencyCode,
      p_subtotal_minor: input.subtotalMinor ?? null,
      p_tax_minor: input.taxMinor ?? null,
      p_discount_minor: input.discountMinor ?? null,
      p_total_minor: input.totalMinor,
      p_split_method: input.splitMethod,
      p_due_at: input.dueAt,
      p_paid_by: input.paidBy,
      p_receipt_storage_path: input.receiptStoragePath ?? null,
      p_needs_review: input.needsReview,
      p_items_json: input.items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        unit_price_minor: item.unitPriceMinor,
        line_total_minor: item.lineTotalMinor,
      })),
      p_participants_json: input.allocations.map((a) => ({
        user_id: a.userId,
        share_minor: a.shareMinor,
      })),
    });
    if (error || !data) throw new Error(error?.message ?? 'Failed to save expense');
    return {
      id: data.id,
      roomId: data.room_id,
      title: data.title,
      merchant: data.merchant,
      transactionDate: data.transaction_date,
      createdBy: data.created_by,
      paidBy: data.paid_by,
      currencyCode: data.currency_code,
      subtotalMinor: data.subtotal_minor,
      taxMinor: data.tax_minor,
      discountMinor: data.discount_minor,
      totalMinor: Number(data.total_minor),
      splitMethod: data.split_method,
      dueAt: data.due_at,
      receiptStoragePath: data.receipt_storage_path,
      receiptPreviewUrl: null,
      needsReview: Boolean(data.needs_review),
      createdAt: data.created_at,
      items: [],
      participants: [],
      confirmations: [],
    };
  },

  async updatePaymentStatus(input): Promise<ExpenseParticipant> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc('update_payment_status', {
      p_participant_id: input.participantId,
      p_new_status: input.newStatus,
      p_action: input.action,
      p_note: input.note ?? null,
    });
    if (error || !data) throw new Error(error?.message ?? 'Failed to update payment status');
    return {
      id: data.id,
      expenseId: data.expense_id,
      userId: data.user_id,
      shareMinor: Number(data.share_minor),
      paymentStatus: data.payment_status,
      updatedAt: data.updated_at,
    };
  },

  async markNotificationRead(notificationId: string) {
    const supabase = getSupabaseClient();
    await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('id', notificationId);
  },

  async markAllNotificationsRead(roomId: string, recipientId: string) {
    const supabase = getSupabaseClient();
    await supabase
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .eq('room_id', roomId)
      .eq('recipient_id', recipientId)
      .is('read_at', null);
  },

  async runOverdueReminderCheck(): Promise<ReminderCheckResult> {
    throw new Error(
      'In Live Supabase mode, overdue payment reminders run automatically via the scheduled Edge Function (send-payment-reminders).',
    );
  },
};
