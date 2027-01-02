import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { getFirebaseAuth, getFirebaseStorage, getFirestoreDb } from '../lib/firebase';
import { appConfig } from '../lib/config';
import { extractReceiptWithGemini } from '../lib/geminiReceipt';
import { compressImageForCrossDevice } from '../lib/imageCompression';
import {
  buildNextChoreCycle,
  canSubmitCameraEvidence,
  deriveChoreStatus,
} from '../domain/choreRules';
import { formatMinorUnits } from '../domain/currency';
import { evaluateReceiptExtraction } from '../domain/receiptSchema';

const inFlightReceiptScans = new Map<
  string,
  Promise<ReturnType<typeof evaluateReceiptExtraction>>
>();
import {
  selectChoresDueSoon,
  selectParticipantsForPaymentReminder,
} from '../domain/reminderRules';
import { validateAndBuildCustomSplit } from '../domain/splitEngine';
import type {
  ActivityLog,
  ChatMessage,
  Chore,
  ChoreAssignment,
  Expense,
  ExpenseParticipant,
  NotificationRecord,
  PaymentConfirmation,
  Room,
  RoomMember,
  RoomSettings,
  RoomSnapshot,
  RoomStatusType,
  SharedLocation,
} from '../types/domain';
import {
  DEFAULT_ROOM_MEMBERS,
  MAX_ROOM_MEMBERS,
  MIN_ROOM_MEMBERS,
  parseInvitationInput,
  type AgeRange,
  type OnboardingProfileData,
} from '../domain/onboarding';
import type {
  CompleteChoreResult,
  CreateChoreInput,
  CreateExpenseInput,
  CreateRoomInput,
  JoinRoomDetails,
  ReminderCheckResult,
  RoommateRepository,
  ScanReceiptInput,
  UpdateChoreInput,
  UpdateRoomInfoInput,
} from './repository';

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 8; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

const DEFAULT_SETTINGS = {
  defaultDueHours: 48,
  reminderCooldownHours: 24,
  maxRemindersPerParticipant: 3,
  choreDueSoonHours: 6,
  defaultChoreMode: 'rotation' as const,
};

async function getCurrentProfileSummary(userId: string): Promise<{
  displayName: string;
  avatarUrl: string | null;
  locale: string;
  originLabel?: string;
}> {
  const db = getFirestoreDb();
  const profileSnap = await getDoc(doc(db, 'profiles', userId));
  if (profileSnap.exists()) {
    const d = profileSnap.data();
    return {
      displayName: String(d.displayName ?? 'Student'),
      avatarUrl: (d.avatarUrl as string | null) ?? null,
      locale: String(d.locale ?? 'en-US'),
      originLabel: d.originLabel ? String(d.originLabel) : undefined,
    };
  }
  const authUser = getFirebaseAuth().currentUser;
  const fallbackName =
    authUser?.displayName?.trim() ||
    authUser?.email?.split('@')[0] ||
    'Student';
  return {
    displayName: fallbackName,
    avatarUrl: authUser?.photoURL ?? null,
    locale: 'en-US',
  };
}

/**
 * Attempts upload to Firebase Storage under rooms/{roomId}/{category}/{fileName}.
 * If Cloud Storage is not enabled on the project (e.g., Spark Free tier), falls back
 * gracefully to storing the local URI so evidence & receipt flows continue working.
 */
async function uploadRoomImageWithFallback(
  roomId: string,
  category: 'receipts' | 'chore-evidence',
  localUri: string,
): Promise<{ storagePath: string; previewUrl: string }> {
  const fileName = `${Date.now()}.jpg`;
  const storagePath = `rooms/${roomId}/${category}/${fileName}`;
  try {
    const storage = getFirebaseStorage();
    const res = await fetch(localUri);
    const blob = await res.blob();
    const fileRef = ref(storage, storagePath);
    await uploadBytes(fileRef, blob, { contentType: 'image/jpeg' });
    const downloadUrl = await getDownloadURL(fileRef);
    return { storagePath, previewUrl: downloadUrl };
  } catch {
    // Fallback for Firebase Spark Free tier (when Cloud Storage isn't enabled):
    // compress to a compact JPEG data URI (<380 KB) so 2 devices see each other's photos via Firestore.
    const compressed = await compressImageForCrossDevice(localUri);
    return { storagePath, previewUrl: compressed };
  }
}

export const firebaseRepository: RoommateRepository = {
  mode: 'live',

  async getOnboardingProfile(userId: string): Promise<OnboardingProfileData | null> {
    const db = getFirestoreDb();
    const snap = await getDoc(doc(db, 'profiles', userId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      fullName: String(d.displayName ?? ''),
      ageRange: (d.ageRange as AgeRange | undefined) ?? '',
      residenceCountry: String(d.residenceCountry ?? ''),
      preferredLanguage: String(d.preferredLanguage ?? 'English'),
      onboardingCompleted: Boolean(d.onboardingCompleted),
    };
  },

  async saveOnboardingProfile(
    userId: string,
    input: OnboardingProfileData,
  ): Promise<OnboardingProfileData> {
    const db = getFirestoreDb();
    const fullName = input.fullName.trim();
    if (!fullName) throw new Error('Full name is required');
    if (!input.ageRange) throw new Error('Age range is required');

    const profileRef = doc(db, 'profiles', userId);
    const existing = await getDoc(profileRef);
    const now = new Date().toISOString();
    await setDoc(
      profileRef,
      {
        id: userId,
        displayName: fullName,
        avatarUrl: existing.data()?.avatarUrl ?? null,
        locale: existing.data()?.locale ?? 'en-US',
        originLabel: existing.data()?.originLabel ?? null,
        ageRange: input.ageRange,
        residenceCountry: input.residenceCountry.trim() || null,
        preferredLanguage: input.preferredLanguage || 'English',
        onboardingCompleted: Boolean(existing.data()?.onboardingCompleted),
        createdAt: existing.data()?.createdAt ?? now,
      },
      { merge: true },
    );

    return {
      fullName,
      ageRange: input.ageRange,
      residenceCountry: input.residenceCountry.trim(),
      preferredLanguage: input.preferredLanguage || 'English',
      onboardingCompleted: Boolean(existing.data()?.onboardingCompleted),
    };
  },

  async completeOnboarding(userId: string): Promise<void> {
    const db = getFirestoreDb();
    await updateDoc(doc(db, 'profiles', userId), {
      onboardingCompleted: true,
    });
  },

  async getJoinRoomDetails(roomId: string): Promise<JoinRoomDetails> {
    const db = getFirestoreDb();
    const roomSnap = await getDoc(doc(db, 'rooms', roomId));
    if (!roomSnap.exists()) throw new Error('Room not found');
    const r = roomSnap.data();
    const membersSnap = await getDocs(collection(db, 'rooms', roomId, 'members'));
    const activeMembers = membersSnap.docs.filter(
      (m) => m.data().membershipStatus !== 'left',
    );
    const ownerMember = activeMembers.find((m) => m.data().userId === r.ownerId);
    const room: Room = {
      id: roomSnap.id,
      name: String(r.name),
      description: (r.description as string | null) ?? null,
      ownerId: String(r.ownerId),
      defaultCurrency: String(r.defaultCurrency ?? 'USD'),
      timezone: String(r.timezone ?? 'UTC'),
      inviteCode: String(r.inviteCode),
      maxMembers: typeof r.maxMembers === 'number' ? r.maxMembers : DEFAULT_ROOM_MEMBERS,
      houseRules: Array.isArray(r.houseRules) ? (r.houseRules as string[]) : [],
      createdAt: String(r.createdAt ?? new Date().toISOString()),
    };
    return {
      room,
      memberCount: activeMembers.length,
      ownerName: String(ownerMember?.data().displayName ?? 'Room Admin'),
    };
  },

  async getRoomSnapshot(roomId: string, currentUserId: string): Promise<RoomSnapshot> {
    const db = getFirestoreDb();
    const roomSnap = await getDoc(doc(db, 'rooms', roomId));
    if (!roomSnap.exists()) {
      throw new Error('Room not found or access denied');
    }

    const r = roomSnap.data();
    const room: Room = {
      id: roomSnap.id,
      name: String(r.name),
      description: (r.description as string | null) ?? null,
      ownerId: String(r.ownerId),
      defaultCurrency: String(r.defaultCurrency ?? 'USD'),
      timezone: String(r.timezone ?? 'UTC'),
      inviteCode: String(r.inviteCode),
      houseRules: Array.isArray(r.houseRules) ? (r.houseRules as string[]) : [],
      createdAt: String(r.createdAt ?? new Date().toISOString()),
    };

    const settings: RoomSettings = {
      roomId: room.id,
      defaultDueHours: Number(r.settings?.defaultDueHours ?? DEFAULT_SETTINGS.defaultDueHours),
      reminderCooldownHours: Number(
        r.settings?.reminderCooldownHours ?? DEFAULT_SETTINGS.reminderCooldownHours,
      ),
      maxRemindersPerParticipant: Number(
        r.settings?.maxRemindersPerParticipant ?? DEFAULT_SETTINGS.maxRemindersPerParticipant,
      ),
      choreDueSoonHours: Number(
        r.settings?.choreDueSoonHours ?? DEFAULT_SETTINGS.choreDueSoonHours,
      ),
      defaultChoreMode:
        (r.settings?.defaultChoreMode as RoomSettings['defaultChoreMode']) ??
        DEFAULT_SETTINGS.defaultChoreMode,
    };

    const [
      membersSnap,
      choresSnap,
      assignmentsSnap,
      expensesSnap,
      notifsSnap,
      logsSnap,
      messagesSnap,
    ] = await Promise.all([
      getDocs(collection(db, 'rooms', roomId, 'members')),
      getDocs(collection(db, 'rooms', roomId, 'chores')),
      getDocs(collection(db, 'rooms', roomId, 'choreAssignments')),
      getDocs(
        query(collection(db, 'rooms', roomId, 'expenses'), orderBy('createdAt', 'desc')),
      ),
      getDocs(
        query(
          collection(db, 'rooms', roomId, 'notifications'),
          where('recipientId', '==', currentUserId),
        ),
      ),
      getDocs(
        query(
          collection(db, 'rooms', roomId, 'activityLogs'),
          orderBy('createdAt', 'desc'),
        ),
      ),
      getDocs(
        query(
          collection(db, 'rooms', roomId, 'messages'),
          orderBy('createdAt', 'asc'),
        ),
      ),
    ]);

    const members: RoomMember[] = membersSnap.docs
      .map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          roomId,
          userId: String(d.userId),
          role: d.role === 'owner' ? 'owner' : 'member',
          joinedAt: String(d.joinedAt ?? new Date().toISOString()),
          membershipStatus: d.membershipStatus === 'left' ? 'left' : 'active',
          personalStatus: (d.personalStatus ?? 'available') as RoomMember['personalStatus'],
          sharedLocation: (d.sharedLocation as SharedLocation | null) ?? null,
          profile: {
            id: String(d.userId),
            displayName: String(d.displayName ?? 'Student'),
            avatarUrl: (d.avatarUrl as string | null) ?? null,
            locale: String(d.locale ?? 'en-US'),
            originLabel: d.originLabel ? String(d.originLabel) : undefined,
            createdAt: String(d.joinedAt ?? new Date().toISOString()),
          },
        } satisfies RoomMember;
      })
      .filter((m) => m.membershipStatus === 'active');

    const chores: Chore[] = choresSnap.docs.map((snap) => {
      const d = snap.data();
      return {
        id: snap.id,
        roomId,
        title: String(d.title),
        description: (d.description as string | null) ?? null,
        assignmentMode: d.assignmentMode ?? 'manual',
        recurrenceRule: (d.recurrenceRule as string | null) ?? null,
        checklist: Array.isArray(d.checklist) ? (d.checklist as string[]) : [],
        completionInstructions: (d.completionInstructions as string | null) ?? null,
        createdBy: String(d.createdBy),
        createdAt: String(d.createdAt ?? new Date().toISOString()),
      };
    });
    const choreMap = new Map(chores.map((c) => [c.id, c]));

    const nowIso = new Date().toISOString();
    const assignments: ChoreAssignment[] = assignmentsSnap.docs
      .map((snap) => {
        const d = snap.data();
        const raw: ChoreAssignment = {
          id: snap.id,
          choreId: String(d.choreId),
          roomId,
          assigneeId: String(d.assigneeId),
          dueAt: String(d.dueAt),
          status: d.status ?? 'assigned',
          completedAt: (d.completedAt as string | null) ?? null,
          createdAt: String(d.createdAt ?? nowIso),
          updatedAt: String(d.updatedAt ?? nowIso),
          evidence: Array.isArray(d.evidence) ? d.evidence : [],
          chore: choreMap.get(String(d.choreId)),
        };
        return { ...raw, status: deriveChoreStatus(raw, nowIso) };
      })
      .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));

    const expenses: Expense[] = expensesSnap.docs.map((snap) => {
      const d = snap.data();
      return {
        id: snap.id,
        roomId,
        title: String(d.title),
        merchant: (d.merchant as string | null) ?? null,
        transactionDate: (d.transactionDate as string | null) ?? null,
        createdBy: String(d.createdBy),
        paidBy: String(d.paidBy),
        currencyCode: String(d.currencyCode),
        subtotalMinor: d.subtotalMinor !== undefined ? (d.subtotalMinor as number | null) : null,
        taxMinor: d.taxMinor !== undefined ? (d.taxMinor as number | null) : null,
        discountMinor: d.discountMinor !== undefined ? (d.discountMinor as number | null) : null,
        totalMinor: Number(d.totalMinor),
        splitMethod: d.splitMethod ?? 'equal',
        dueAt: String(d.dueAt),
        receiptStoragePath: (d.receiptStoragePath as string | null) ?? null,
        receiptPreviewUrl: (d.receiptPreviewUrl as string | null) ?? null,
        needsReview: Boolean(d.needsReview),
        createdAt: String(d.createdAt ?? nowIso),
        items: Array.isArray(d.items) ? d.items : [],
        participants: Array.isArray(d.participants) ? d.participants : [],
        confirmations: Array.isArray(d.confirmations) ? d.confirmations : [],
      };
    });

    const notifications: NotificationRecord[] = notifsSnap.docs
      .map((snap) => {
        const d = snap.data();
        return {
          id: snap.id,
          roomId,
          recipientId: String(d.recipientId),
          type: d.type,
          title: String(d.title),
          body: String(d.body),
          payload: (d.payload ?? {}) as NotificationRecord['payload'],
          readAt: (d.readAt as string | null) ?? null,
          createdAt: String(d.createdAt ?? nowIso),
        };
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const activityLogs: ActivityLog[] = logsSnap.docs.slice(0, 100).map((snap) => {
      const d = snap.data();
      return {
        id: snap.id,
        roomId,
        actorId: String(d.actorId),
        eventType: String(d.eventType),
        entityType: String(d.entityType),
        entityId: String(d.entityId),
        summary: String(d.summary),
        createdAt: String(d.createdAt ?? nowIso),
      };
    });

    const chatMessages: ChatMessage[] = messagesSnap.docs.map((snap) => {
      const d = snap.data();
      return {
        id: snap.id,
        roomId,
        senderId: String(d.senderId),
        body: String(d.body),
        readBy: Array.isArray(d.readBy) ? d.readBy.map(String) : [],
        createdAt: String(d.createdAt ?? nowIso),
      };
    });

    return {
      room,
      settings,
      members,
      chores,
      assignments,
      expenses,
      notifications,
      activityLogs,
      chatMessages,
    };
  },

  /**
   * Real-time Firestore listener (`onSnapshot`) — used explicitly because live
   * multi-roommate synchronization across devices is a core application requirement.
   */
  subscribeToRoom(roomId: string, currentUserId: string, onChange: () => void): () => void {
    const db = getFirestoreDb();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const trigger = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => onChange(), 180);
    };

    const unsubs = [
      onSnapshot(doc(db, 'rooms', roomId), trigger, () => {}),
      onSnapshot(collection(db, 'rooms', roomId, 'members'), trigger, () => {}),
      onSnapshot(collection(db, 'rooms', roomId, 'choreAssignments'), trigger, () => {}),
      onSnapshot(collection(db, 'rooms', roomId, 'expenses'), trigger, () => {}),
      onSnapshot(
        query(
          collection(db, 'rooms', roomId, 'notifications'),
          where('recipientId', '==', currentUserId),
        ),
        trigger,
        () => {},
      ),
      onSnapshot(collection(db, 'rooms', roomId, 'messages'), trigger, () => {}),
    ];

    return () => {
      if (timer) clearTimeout(timer);
      for (const unsub of unsubs) unsub();
    };
  },

  async createRoom(input: CreateRoomInput, currentUserId: string): Promise<Room> {
    const db = getFirestoreDb();
    const roomId = makeId('room');
    const inviteCode = generateInviteCode();
    const now = new Date().toISOString();
    const profile = await getCurrentProfileSummary(currentUserId);

    const maxMembers = input.maxMembers ?? DEFAULT_ROOM_MEMBERS;
    if (maxMembers < MIN_ROOM_MEMBERS || maxMembers > MAX_ROOM_MEMBERS) {
      throw new Error(
        `Number of members must be between ${MIN_ROOM_MEMBERS} and ${MAX_ROOM_MEMBERS}.`,
      );
    }

    const room: Room = {
      id: roomId,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      ownerId: currentUserId,
      defaultCurrency: input.defaultCurrency.toUpperCase(),
      timezone: input.timezone.trim() || 'UTC',
      inviteCode,
      maxMembers,
      houseRules: [
        'Quiet hours: 11:00 PM – 7:00 AM',
        'Upload a completion photo to close your assigned chore',
      ],
      createdAt: now,
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'rooms', roomId), {
      ...room,
      memberIds: [currentUserId],
      settings: DEFAULT_SETTINGS,
    });
    batch.set(doc(db, 'inviteCodes', inviteCode), {
      roomId,
      ownerId: currentUserId,
      createdAt: now,
    });
    batch.set(doc(db, 'rooms', roomId, 'members', currentUserId), {
      id: currentUserId,
      roomId,
      userId: currentUserId,
      role: 'owner',
      joinedAt: now,
      membershipStatus: 'active',
      personalStatus: 'available',
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      locale: profile.locale,
      originLabel: profile.originLabel ?? null,
    });
    const createLogId = makeId('act');
    batch.set(doc(db, 'rooms', roomId, 'activityLogs', createLogId), {
      id: createLogId,
      roomId,
      actorId: currentUserId,
      eventType: 'room_created',
      entityType: 'room',
      entityId: roomId,
      summary: `${profile.displayName} created room "${room.name}" (${room.defaultCurrency})`,
      createdAt: now,
    });

    await batch.commit();
    return room;
  },

  async joinRoomByCode(inviteCode: string, currentUserId: string): Promise<Room> {
    const db = getFirestoreDb();
    const normalized = parseInvitationInput(inviteCode);
    const inviteSnap = await getDoc(doc(db, 'inviteCodes', normalized));
    if (!inviteSnap.exists()) {
      throw new Error('Invite code not found. Double-check the 8-character code.');
    }

    const roomId = String(inviteSnap.data().roomId);
    const profile = await getCurrentProfileSummary(currentUserId);
    const now = new Date().toISOString();

    // Update membership via writeBatch first without reading rooms/{roomId}
    // (required by strict Firestore Security Rules: only existing members can read a room).
    const batch = writeBatch(db);
    batch.update(doc(db, 'rooms', roomId), {
      memberIds: arrayUnion(currentUserId),
    });
    batch.set(doc(db, 'rooms', roomId, 'members', currentUserId), {
      id: currentUserId,
      roomId,
      userId: currentUserId,
      role: 'member',
      joinedAt: now,
      membershipStatus: 'active',
      personalStatus: 'available',
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      locale: profile.locale,
      originLabel: profile.originLabel ?? null,
    });
    const logId = makeId('act');
    batch.set(doc(db, 'rooms', roomId, 'activityLogs', logId), {
      id: logId,
      roomId,
      actorId: currentUserId,
      eventType: 'member_joined',
      entityType: 'room',
      entityId: roomId,
      summary: `${profile.displayName} joined the room`,
      createdAt: now,
    });
    await batch.commit();

    const roomSnap = await getDoc(doc(db, 'rooms', roomId));
    const data = roomSnap.data()!;
    return {
      id: roomSnap.id,
      name: String(data.name),
      description: (data.description as string | null) ?? null,
      ownerId: String(data.ownerId),
      defaultCurrency: String(data.defaultCurrency),
      timezone: String(data.timezone),
      inviteCode: String(data.inviteCode),
      houseRules: Array.isArray(data.houseRules) ? data.houseRules : [],
      createdAt: String(data.createdAt),
    };
  },

  async updateRoomInfo(
    roomId: string,
    patch: UpdateRoomInfoInput,
    actorId: string,
  ): Promise<Room> {
    const db = getFirestoreDb();
    const roomRef = doc(db, 'rooms', roomId);
    const updatePayload: Record<string, unknown> = {};
    if (patch.name !== undefined) updatePayload.name = patch.name.trim();
    if (patch.description !== undefined) {
      updatePayload.description = patch.description?.trim() || null;
    }
    if (patch.defaultCurrency !== undefined) {
      updatePayload.defaultCurrency = patch.defaultCurrency.toUpperCase();
    }
    if (patch.timezone !== undefined) updatePayload.timezone = patch.timezone.trim() || 'UTC';

    await updateDoc(roomRef, updatePayload);
    const profile = await getCurrentProfileSummary(actorId);
    const roomUpdLogId = makeId('act');
    await setDoc(doc(db, 'rooms', roomId, 'activityLogs', roomUpdLogId), {
      id: roomUpdLogId,
      roomId,
      actorId,
      eventType: 'room_updated',
      entityType: 'room',
      entityId: roomId,
      summary: `${profile.displayName} updated room settings`,
      createdAt: new Date().toISOString(),
    });

    const refreshed = await getDoc(roomRef);
    const d = refreshed.data()!;
    return {
      id: refreshed.id,
      name: String(d.name),
      description: (d.description as string | null) ?? null,
      ownerId: String(d.ownerId),
      defaultCurrency: String(d.defaultCurrency),
      timezone: String(d.timezone),
      inviteCode: String(d.inviteCode),
      houseRules: Array.isArray(d.houseRules) ? d.houseRules : [],
      createdAt: String(d.createdAt),
    };
  },

  async leaveRoom(roomId: string, userId: string): Promise<void> {
    const db = getFirestoreDb();
    const batch = writeBatch(db);
    batch.update(doc(db, 'rooms', roomId, 'members', userId), {
      membershipStatus: 'left',
    });
    batch.update(doc(db, 'rooms', roomId), {
      memberIds: arrayRemove(userId),
    });
    await batch.commit();
  },

  async updatePersonalStatus(
    roomId: string,
    userId: string,
    status: RoomStatusType,
  ): Promise<void> {
    const db = getFirestoreDb();
    await updateDoc(doc(db, 'rooms', roomId, 'members', userId), {
      personalStatus: status,
    });
  },

  async updateSharedLocation(
    roomId: string,
    userId: string,
    location: SharedLocation | null,
  ): Promise<void> {
    const db = getFirestoreDb();
    await updateDoc(doc(db, 'rooms', roomId, 'members', userId), {
      sharedLocation: location,
    });
    const profile = await getCurrentProfileSummary(userId);
    const locLogId = makeId('act');
    await setDoc(doc(db, 'rooms', roomId, 'activityLogs', locLogId), {
      id: locLogId,
      roomId,
      actorId: userId,
      eventType: location ? 'location_shared' : 'location_stopped',
      entityType: 'member',
      entityId: userId,
      summary: location
        ? `${profile.displayName} checked in at ${location.label}`
        : `${profile.displayName} stopped sharing location`,
      createdAt: new Date().toISOString(),
    });
  },

  async updateHouseRules(roomId: string, rules: string[], actorId: string): Promise<void> {
    const db = getFirestoreDb();
    const cleanRules = rules.map((r) => r.trim()).filter(Boolean);
    await updateDoc(doc(db, 'rooms', roomId), { houseRules: cleanRules });
    const profile = await getCurrentProfileSummary(actorId);
    const hrLogId = makeId('act');
    await setDoc(doc(db, 'rooms', roomId, 'activityLogs', hrLogId), {
      id: hrLogId,
      roomId,
      actorId,
      eventType: 'house_rules_updated',
      entityType: 'room',
      entityId: roomId,
      summary: `${profile.displayName} updated shared house rules`,
      createdAt: new Date().toISOString(),
    });
  },

  async updateRoomSettings(
    roomId: string,
    patch: Partial<Omit<RoomSettings, 'roomId'>>,
    actorId: string,
  ): Promise<RoomSettings> {
    const db = getFirestoreDb();
    const roomRef = doc(db, 'rooms', roomId);
    const snap = await getDoc(roomRef);
    const current = (snap.data()?.settings ?? DEFAULT_SETTINGS) as Omit<RoomSettings, 'roomId'>;
    const merged: Omit<RoomSettings, 'roomId'> = { ...current, ...patch };
    await updateDoc(roomRef, { settings: merged });
    const profile = await getCurrentProfileSummary(actorId);
    const setLogId = makeId('act');
    await setDoc(doc(db, 'rooms', roomId, 'activityLogs', setLogId), {
      id: setLogId,
      roomId,
      actorId,
      eventType: 'settings_updated',
      entityType: 'room',
      entityId: roomId,
      summary: `${profile.displayName} updated room reminder policy`,
      createdAt: new Date().toISOString(),
    });
    return { roomId, ...merged };
  },

  async createChore(input: CreateChoreInput, actorId: string): Promise<ChoreAssignment> {
    const db = getFirestoreDb();
    const now = new Date().toISOString();
    const choreId = makeId('chore');
    const assignmentId = makeId('assign');

    const chore: Chore = {
      id: choreId,
      roomId: input.roomId,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      assignmentMode: input.assignmentMode,
      recurrenceRule: input.recurrenceRule ?? null,
      checklist: (input.checklist ?? []).map((i) => i.trim()).filter(Boolean),
      completionInstructions: input.completionInstructions?.trim() || null,
      createdBy: actorId,
      createdAt: now,
    };

    const assignment: ChoreAssignment = {
      id: assignmentId,
      choreId,
      roomId: input.roomId,
      assigneeId: input.assigneeId,
      dueAt: input.dueAt,
      status: 'assigned',
      completedAt: null,
      createdAt: now,
      updatedAt: now,
      evidence: [],
    };

    const profile = await getCurrentProfileSummary(actorId);
    const batch = writeBatch(db);
    batch.set(doc(db, 'rooms', input.roomId, 'chores', choreId), chore);
    batch.set(doc(db, 'rooms', input.roomId, 'choreAssignments', assignmentId), assignment);
    const cnId = makeId('notif');
    batch.set(doc(db, 'rooms', input.roomId, 'notifications', cnId), {
      id: cnId,
      roomId: input.roomId,
      recipientId: input.assigneeId,
      type: 'chore_assigned',
      title: 'New chore assigned',
      body: `You have a new chore: ${chore.title}.`,
      payload: { assignmentId, choreId },
      readAt: null,
      createdAt: now,
    });
    const caLogId = makeId('act');
    batch.set(doc(db, 'rooms', input.roomId, 'activityLogs', caLogId), {
      id: caLogId,
      roomId: input.roomId,
      actorId,
      eventType: 'chore_assigned',
      entityType: 'chore_assignment',
      entityId: assignmentId,
      summary: `${profile.displayName} assigned "${chore.title}"`,
      createdAt: now,
    });
    await batch.commit();

    return { ...assignment, chore };
  },

  async updateChore(input: UpdateChoreInput, actorId: string): Promise<ChoreAssignment> {
    const db = getFirestoreDb();
    const now = new Date().toISOString();
    const choreRef = doc(db, 'rooms', input.roomId, 'chores', input.choreId);
    const assignRef = doc(db, 'rooms', input.roomId, 'choreAssignments', input.assignmentId);
    const [choreSnap, assignSnap] = await Promise.all([getDoc(choreRef), getDoc(assignRef)]);
    if (!choreSnap.exists() || !assignSnap.exists()) {
      throw new Error('Chore or assignment not found.');
    }

    const updatedChore: Chore = {
      ...(choreSnap.data() as Chore),
      title: input.title.trim(),
      description: input.description?.trim() || null,
      assignmentMode: input.assignmentMode,
      recurrenceRule: input.recurrenceRule ?? null,
      checklist: (input.checklist ?? []).map((i) => i.trim()).filter(Boolean),
      completionInstructions: input.completionInstructions?.trim() || null,
    };

    const existingAssign = assignSnap.data() as ChoreAssignment;
    const updatedAssign: ChoreAssignment = {
      ...existingAssign,
      assigneeId: input.assigneeId,
      dueAt: input.dueAt,
      updatedAt: now,
    };

    const profile = await getCurrentProfileSummary(actorId);
    const batch = writeBatch(db);
    batch.update(choreRef, {
      title: updatedChore.title,
      description: updatedChore.description,
      assignmentMode: updatedChore.assignmentMode,
      recurrenceRule: updatedChore.recurrenceRule,
      checklist: updatedChore.checklist,
      completionInstructions: updatedChore.completionInstructions,
    });
    batch.update(assignRef, {
      assigneeId: updatedAssign.assigneeId,
      dueAt: updatedAssign.dueAt,
      updatedAt: now,
    });
    const logId = makeId('act');
    batch.set(doc(db, 'rooms', input.roomId, 'activityLogs', logId), {
      id: logId,
      roomId: input.roomId,
      actorId,
      eventType: 'chore_updated',
      entityType: 'chore',
      entityId: input.choreId,
      summary: `${profile.displayName} updated chore "${updatedChore.title}"`,
      createdAt: now,
    });
    await batch.commit();
    return { ...updatedAssign, chore: updatedChore };
  },

  async deleteChore(input: {
    roomId: string;
    choreId: string;
    assignmentId: string;
    actorId: string;
  }): Promise<void> {
    const db = getFirestoreDb();
    const choreRef = doc(db, 'rooms', input.roomId, 'chores', input.choreId);
    const assignRef = doc(db, 'rooms', input.roomId, 'choreAssignments', input.assignmentId);
    const choreSnap = await getDoc(choreRef);
    const title = choreSnap.exists() ? String(choreSnap.data().title ?? 'chore') : 'chore';
    const profile = await getCurrentProfileSummary(input.actorId);
    const now = new Date().toISOString();

    const batch = writeBatch(db);
    batch.delete(assignRef);
    batch.delete(choreRef);
    const logId = makeId('act');
    batch.set(doc(db, 'rooms', input.roomId, 'activityLogs', logId), {
      id: logId,
      roomId: input.roomId,
      actorId: input.actorId,
      eventType: 'chore_deleted',
      entityType: 'chore',
      entityId: input.choreId,
      summary: `${profile.displayName} deleted chore "${title}"`,
      createdAt: now,
    });
    await batch.commit();
  },

  async startChore(assignmentId: string, actorId: string, roomId?: string): Promise<void> {
    if (!roomId) throw new Error('Room ID is required in live mode');
    const db = getFirestoreDb();
    const refDoc = doc(db, 'rooms', roomId, 'choreAssignments', assignmentId);
    const snap = await getDoc(refDoc);
    if (!snap.exists()) throw new Error('Assignment not found');
    if (snap.data().assigneeId !== actorId) {
      throw new Error('Only the assigned roommate can start this chore.');
    }
    await updateDoc(refDoc, {
      status: 'in_progress',
      updatedAt: new Date().toISOString(),
    });
  },

  async reassignChore(
    assignmentId: string,
    newAssigneeId: string,
    actorId: string,
    roomId?: string,
  ): Promise<void> {
    if (!roomId) throw new Error('Room ID is required in live mode');
    const db = getFirestoreDb();
    const assignRef = doc(db, 'rooms', roomId, 'choreAssignments', assignmentId);
    const now = new Date().toISOString();
    await updateDoc(assignRef, {
      assigneeId: newAssigneeId,
      updatedAt: now,
    });
    const profile = await getCurrentProfileSummary(actorId);
    const reId = makeId('notif');
    await setDoc(doc(db, 'rooms', roomId, 'notifications', reId), {
      id: reId,
      roomId,
      recipientId: newAssigneeId,
      type: 'chore_assigned',
      title: 'Chore reassigned to you',
      body: `${profile.displayName} reassigned a chore to you.`,
      payload: { assignmentId },
      readAt: null,
      createdAt: now,
    });
  },

  async completeChoreWithPhoto(input): Promise<CompleteChoreResult> {
    if (!input.roomId) throw new Error('Room ID is required in live mode');
    if (input.simulateUploadFailure) {
      throw new Error(
        'Photo upload failed (simulated network error). Chore remains incomplete — please retry.',
      );
    }

    const db = getFirestoreDb();
    const roomId = input.roomId;
    const assignRef = doc(db, 'rooms', roomId, 'choreAssignments', input.assignmentId);
    const assignSnap = await getDoc(assignRef);
    if (!assignSnap.exists()) throw new Error('Chore assignment not found');

    const assignData = assignSnap.data();
    const check = canSubmitCameraEvidence(
      {
        id: input.assignmentId,
        assigneeId: String(assignData.assigneeId),
        status: assignData.status,
      },
      input.actorId,
      input.captureSession,
    );
    if (!check.ok) throw new Error(check.reason);

    const uploaded = await uploadRoomImageWithFallback(
      roomId,
      'chore-evidence',
      input.captureSession.photoUri,
    );

    const now = new Date().toISOString();
    const evidenceEntry = {
      id: makeId('ev'),
      assignmentId: input.assignmentId,
      uploadedBy: input.actorId,
      storagePath: uploaded.storagePath,
      previewUrl: uploaded.previewUrl,
      uploadedAt: now,
    };

    const existingEvidence = Array.isArray(assignData.evidence)
      ? assignData.evidence
      : [];
    const nextEvidence = [...existingEvidence, evidenceEntry];

    const choreSnap = await getDoc(doc(db, 'rooms', roomId, 'chores', String(assignData.choreId)));
    const choreData = choreSnap.exists() ? (choreSnap.data() as Chore) : undefined;

    const roomSnap = await getDoc(doc(db, 'rooms', roomId));
    const activeMemberIds: string[] = Array.isArray(roomSnap.data()?.memberIds)
      ? roomSnap.data()!.memberIds
      : [input.actorId];

    const batch = writeBatch(db);
    batch.update(assignRef, {
      status: 'completed',
      completedAt: now,
      updatedAt: now,
      evidence: nextEvidence,
    });

    const profile = await getCurrentProfileSummary(input.actorId);
    const ccLogId = makeId('act');
    batch.set(doc(db, 'rooms', roomId, 'activityLogs', ccLogId), {
      id: ccLogId,
      roomId,
      actorId: input.actorId,
      eventType: 'chore_completed',
      entityType: 'chore_assignment',
      entityId: input.assignmentId,
      summary: `${profile.displayName} uploaded completion photo for "${choreData?.title ?? 'chore'}"`,
      createdAt: now,
    });

    // Notify all other active members (no approval needed!)
    for (const memberId of activeMemberIds) {
      if (memberId === input.actorId) continue;
      const nId = makeId('notif');
      batch.set(doc(db, 'rooms', roomId, 'notifications', nId), {
        id: nId,
        roomId,
        recipientId: memberId,
        type: 'chore_completed',
        title: 'Chore completed',
        body: `${profile.displayName} uploaded completion evidence for "${choreData?.title ?? 'chore'}".`,
        payload: { assignmentId: input.assignmentId },
        readAt: null,
        createdAt: now,
      });
    }

    // P1: Auto-spawn next cycle for rotation / recurring chores
    let nextAssignment: ChoreAssignment | null = null;
    if (choreData) {
      const nextPlan = buildNextChoreCycle({
        chore: choreData,
        completedAssignment: {
          assigneeId: String(assignData.assigneeId),
          dueAt: String(assignData.dueAt),
        },
        activeMemberIds,
        nowIso: now,
      });
      if (nextPlan) {
        const nextId = makeId('assign');
        nextAssignment = {
          id: nextId,
          choreId: nextPlan.choreId,
          roomId: nextPlan.roomId,
          assigneeId: nextPlan.assigneeId,
          dueAt: nextPlan.dueAt,
          status: 'assigned',
          completedAt: null,
          createdAt: now,
          updatedAt: now,
          evidence: [],
          chore: choreData,
        };
        batch.set(doc(db, 'rooms', roomId, 'choreAssignments', nextId), {
          id: nextId,
          choreId: nextPlan.choreId,
          roomId: nextPlan.roomId,
          assigneeId: nextPlan.assigneeId,
          dueAt: nextPlan.dueAt,
          status: 'assigned',
          completedAt: null,
          createdAt: now,
          updatedAt: now,
          evidence: [],
        });
        const nextNotifId = makeId('notif');
        batch.set(doc(db, 'rooms', roomId, 'notifications', nextNotifId), {
          id: nextNotifId,
          roomId,
          recipientId: nextPlan.assigneeId,
          type: 'chore_assigned',
          title: 'Next chore cycle assigned',
          body: `"${choreData.title}" rotated/repeated to you (due ${new Date(nextPlan.dueAt).toLocaleDateString()}).`,
          payload: { assignmentId: nextId, choreId: choreData.id },
          readAt: null,
          createdAt: now,
        });
      }
    }

    await batch.commit();

    return {
      completed: {
        id: input.assignmentId,
        choreId: String(assignData.choreId),
        roomId,
        assigneeId: String(assignData.assigneeId),
        dueAt: String(assignData.dueAt),
        status: 'completed',
        completedAt: now,
        createdAt: String(assignData.createdAt),
        updatedAt: now,
        evidence: nextEvidence,
        chore: choreData,
      },
      nextAssignment,
    };
  },

  async scanReceipt(input: ScanReceiptInput) {
    const dedupeKey = `${input.roomId}:${input.photoUri ?? 'manual'}`;
    const existing = inFlightReceiptScans.get(dedupeKey);
    if (existing) {
      return existing;
    }

    const promise = (async () => {
      let storagePath: string | null = null;
      let previewUrl: string | null = input.photoUri ?? null;

      if (input.photoUri) {
        const uploaded = await uploadRoomImageWithFallback(
          input.roomId,
          'receipts',
          input.photoUri,
        );
        storagePath = uploaded.storagePath;
        previewUrl = uploaded.previewUrl;
      }

      // Priority 1: Backend Cloud Functions proxy endpoint (preferred for production)
      if (appConfig.receiptApiUrl && input.photoUri) {
        const token = await getFirebaseAuth().currentUser?.getIdToken();
        if (!token) {
          throw new Error('Authentication required to scan receipts.');
        }

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 25_000);

        let response: Response;
        try {
          response = await fetch(appConfig.receiptApiUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              roomId: input.roomId,
              storagePath,
              mimeType: input.mimeType ?? 'image/jpeg',
            }),
            signal: controller.signal,
          });
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') {
            throw new Error('Receipt analysis timed out. Please try again.');
          }
          throw new Error('Network error while reading receipt. Please try again.');
        } finally {
          clearTimeout(timer);
        }

        if (!response.ok) {
          let friendly = `Could not read this receipt (HTTP ${response.status}).`;
          try {
            const errBody = (await response.json()) as { error?: string };
            if (typeof errBody?.error === 'string' && errBody.error.trim()) {
              friendly = errBody.error.trim();
            }
          } catch {
            // Keep generic friendly message
          }
          throw new Error(friendly);
        }

        const raw = await response.json();
        return evaluateReceiptExtraction(raw?.extraction ?? raw, {
          storagePath,
          previewUrl,
        });
      }

      // Priority 2: Direct Gemini Interactions API when EXPO_PUBLIC_GEMINI_API_KEY is set in local `.env`
      // (lets receipt OCR work immediately on Spark Free tier without deploying Blaze Cloud Functions)
      if (appConfig.geminiApiKey && input.photoUri) {
        return extractReceiptWithGemini({
          photoUri: input.photoUri,
          mimeType: input.mimeType,
          apiKey: appConfig.geminiApiKey,
          model: appConfig.geminiModel,
          storagePath,
          previewUrl,
        });
      }

      // Priority 3: Safe human-in-the-loop fallback when no Gemini endpoint or local key is set
      return evaluateReceiptExtraction(
        {
          merchant: null,
          transaction_date: new Date().toISOString().slice(0, 10),
          currency_code: null,
          subtotal_minor: null,
          tax_minor: null,
          discount_minor: null,
          total_minor: null,
          items: [],
          uncertainty_notes: [
            'Receipt photo attached. Set EXPO_PUBLIC_RECEIPT_API_URL or EXPO_PUBLIC_GEMINI_API_KEY (local .env) to enable live Gemini OCR, or enter the fields below manually.',
          ],
        },
        { storagePath, previewUrl },
      );
    })();

    inFlightReceiptScans.set(dedupeKey, promise);
    try {
      return await promise;
    } finally {
      inFlightReceiptScans.delete(dedupeKey);
    }
  },

  async createExpense(input: CreateExpenseInput, actorId: string): Promise<Expense> {
    const db = getFirestoreDb();
    const validatedShares = validateAndBuildCustomSplit(
      input.totalMinor,
      input.allocations,
    );

    const roomSnap = await getDoc(doc(db, 'rooms', input.roomId));
    if (!roomSnap.exists()) {
      throw new Error('Room not found');
    }
    const roomMemberIds: string[] = Array.isArray(roomSnap.data()?.memberIds)
      ? roomSnap.data()!.memberIds
      : [];
    if (roomMemberIds.length > 0) {
      if (!roomMemberIds.includes(actorId)) {
        throw new Error('Only room members can create expenses in this room');
      }
      if (!roomMemberIds.includes(input.paidBy)) {
        throw new Error('Payer must be a member of this room');
      }
      for (const share of validatedShares) {
        if (!roomMemberIds.includes(share.userId)) {
          throw new Error('All split participants must be members of this room');
        }
      }
    }

    const now = new Date().toISOString();
    const expenseId = makeId('exp');

    const participants: ExpenseParticipant[] = validatedShares.map((s) => ({
      id: makeId('ep'),
      expenseId,
      userId: s.userId,
      shareMinor: s.shareMinor,
      paymentStatus: s.userId === input.paidBy ? 'paid' : 'unpaid',
      updatedAt: now,
    }));

    const items = input.items.map((item) => ({
      id: makeId('item'),
      expenseId,
      name: item.name,
      quantity: item.quantity,
      unitPriceMinor: item.unitPriceMinor,
      lineTotalMinor: item.lineTotalMinor,
      assignedUserIds: item.assignedUserIds ?? [],
    }));

    const expense: Expense = {
      id: expenseId,
      roomId: input.roomId,
      title: input.title.trim(),
      merchant: input.merchant ?? null,
      transactionDate: input.transactionDate ?? null,
      createdBy: actorId,
      paidBy: input.paidBy,
      currencyCode: input.currencyCode.toUpperCase(),
      subtotalMinor: input.subtotalMinor ?? null,
      taxMinor: input.taxMinor ?? null,
      discountMinor: input.discountMinor ?? null,
      totalMinor: input.totalMinor,
      splitMethod: input.splitMethod,
      dueAt: input.dueAt,
      receiptStoragePath: input.receiptStoragePath ?? null,
      receiptPreviewUrl: input.receiptPreviewUrl ?? null,
      needsReview: input.needsReview,
      createdAt: now,
      items,
      participants,
      confirmations: [],
    };

    const profile = await getCurrentProfileSummary(actorId);
    const batch = writeBatch(db);
    batch.set(doc(db, 'rooms', input.roomId, 'expenses', expenseId), expense);

    for (const part of participants) {
      if (part.userId === actorId) continue;
      const expNId = makeId('notif');
      batch.set(doc(db, 'rooms', input.roomId, 'notifications', expNId), {
        id: expNId,
        roomId: input.roomId,
        recipientId: part.userId,
        type: 'expense_created',
        title: 'New shared expense',
        body: `${profile.displayName} added "${expense.title}" — your share is ${formatMinorUnits(part.shareMinor, expense.currencyCode)}.`,
        payload: {
          expenseId,
          currencyCode: expense.currencyCode,
          shareMinor: part.shareMinor,
        },
        readAt: null,
        createdAt: now,
      });
    }

    const expLogId = makeId('act');
    batch.set(doc(db, 'rooms', input.roomId, 'activityLogs', expLogId), {
      id: expLogId,
      roomId: input.roomId,
      actorId,
      eventType: 'expense_created',
      entityType: 'expense',
      entityId: expenseId,
      summary: `${profile.displayName} added expense "${expense.title}" (${formatMinorUnits(expense.totalMinor, expense.currencyCode)})`,
      createdAt: now,
    });

    await batch.commit();
    return expense;
  },

  async updatePaymentStatus(input): Promise<ExpenseParticipant> {
    if (!input.roomId || !input.expenseId) {
      throw new Error('Room ID and Expense ID are required in live mode');
    }
    const db = getFirestoreDb();
    const expenseRef = doc(db, 'rooms', input.roomId, 'expenses', input.expenseId);
    const now = new Date().toISOString();
    const profile = await getCurrentProfileSummary(input.actorId);

    const updated = await runTransaction(db, async (tx) => {
      const snap = await tx.get(expenseRef);
      if (!snap.exists()) throw new Error('Expense not found');
      const data = snap.data();
      const participants: ExpenseParticipant[] = Array.isArray(data.participants)
        ? [...data.participants]
        : [];
      const confirmations: PaymentConfirmation[] = Array.isArray(data.confirmations)
        ? [...data.confirmations]
        : [];

      const idx = participants.findIndex((p) => p.id === input.participantId);
      if (idx === -1) throw new Error('Expense participant not found');

      const nextParticipant: ExpenseParticipant = {
        ...participants[idx],
        paymentStatus: input.newStatus,
        updatedAt: now,
      };
      participants[idx] = nextParticipant;

      const conf: PaymentConfirmation = {
        id: makeId('pc'),
        participantId: nextParticipant.id,
        actorId: input.actorId,
        action: input.action,
        note: input.note?.trim() || null,
        createdAt: now,
      };
      confirmations.unshift(conf);

      tx.update(expenseRef, { participants, confirmations });
      return { participant: nextParticipant, title: String(data.title) };
    });

    const payLogId = makeId('act');
    await setDoc(doc(db, 'rooms', input.roomId, 'activityLogs', payLogId), {
      id: payLogId,
      roomId: input.roomId,
      actorId: input.actorId,
      eventType: 'payment_status_updated',
      entityType: 'expense',
      entityId: input.expenseId,
      summary: `${profile.displayName} updated payment (${input.action.replace('_', ' ')}) for "${updated.title}"`,
      createdAt: now,
    });

    return updated.participant;
  },

  async markNotificationRead(notificationId: string, roomId?: string): Promise<void> {
    if (!roomId) return;
    const db = getFirestoreDb();
    await updateDoc(doc(db, 'rooms', roomId, 'notifications', notificationId), {
      readAt: new Date().toISOString(),
    });
  },

  async markAllNotificationsRead(roomId: string, recipientId: string): Promise<void> {
    const db = getFirestoreDb();
    const snap = await getDocs(
      query(
        collection(db, 'rooms', roomId, 'notifications'),
        where('recipientId', '==', recipientId),
      ),
    );
    const now = new Date().toISOString();
    const batch = writeBatch(db);
    snap.docs.forEach((docSnap) => {
      if (!docSnap.data().readAt) {
        batch.update(docSnap.ref, { readAt: now });
      }
    });
    await batch.commit();
  },

  async runOverdueReminderCheck(roomId: string): Promise<ReminderCheckResult> {
    const db = getFirestoreDb();
    const authUser = getFirebaseAuth().currentUser;
    if (!authUser) throw new Error('Sign in required');
    const snap = await this.getRoomSnapshot(roomId, authUser.uid);
    const nowIso = new Date().toISOString();

    let choresMarkedOverdue = 0;
    let choresDueSoonAlerted = 0;
    let remindersSent = 0;
    const batch = writeBatch(db);

    for (const assignment of snap.assignments) {
      if (assignment.status === 'overdue') {
        const storedRef = doc(db, 'rooms', roomId, 'choreAssignments', assignment.id);
        batch.update(storedRef, { status: 'overdue', updatedAt: nowIso });
        choresMarkedOverdue += 1;
      }
    }

    const dueSoon = selectChoresDueSoon({
      assignments: snap.assignments,
      existingNotifications: snap.notifications,
      nowIso,
      dueSoonHours: snap.settings.choreDueSoonHours,
    });
    for (const assignment of dueSoon) {
      const dsId = makeId('notif');
      batch.set(doc(db, 'rooms', roomId, 'notifications', dsId), {
        id: dsId,
        roomId,
        recipientId: assignment.assigneeId,
        type: 'chore_due_soon',
        title: 'Chore due soon',
        body: `Your assigned chore is due soon. Upload a photo once completed.`,
        payload: { assignmentId: assignment.id },
        readAt: null,
        createdAt: nowIso,
      });
      choresDueSoonAlerted += 1;
    }

    for (const expense of snap.expenses) {
      const eligible = selectParticipantsForPaymentReminder({
        expense,
        participants: expense.participants,
        existingReminders: snap.notifications,
        nowIso,
        maxRemindersPerParticipant: snap.settings.maxRemindersPerParticipant,
        cooldownHours: snap.settings.reminderCooldownHours,
      });
      for (const participant of eligible) {
        const odId = makeId('notif');
        batch.set(doc(db, 'rooms', roomId, 'notifications', odId), {
          id: odId,
          roomId,
          recipientId: participant.userId,
          type: 'payment_overdue',
          title: 'Payment overdue',
          body: `Your share of ${formatMinorUnits(participant.shareMinor, expense.currencyCode)} for "${expense.title}" is overdue.`,
          payload: {
            expenseId: expense.id,
            currencyCode: expense.currencyCode,
            shareMinor: participant.shareMinor,
          },
          readAt: null,
          createdAt: nowIso,
        });
        remindersSent += 1;
      }
    }

    if (choresMarkedOverdue > 0 || choresDueSoonAlerted > 0 || remindersSent > 0) {
      const remLogId = makeId('act');
      batch.set(doc(db, 'rooms', roomId, 'activityLogs', remLogId), {
        id: remLogId,
        roomId,
        actorId: authUser.uid,
        eventType: 'reminder_job_ran',
        entityType: 'room',
        entityId: roomId,
        summary: `Reminder check: ${remindersSent} unpaid reminder(s), ${choresDueSoonAlerted} due-soon alert(s)`,
        createdAt: nowIso,
      });
      await batch.commit();
    }

    return { choresMarkedOverdue, choresDueSoonAlerted, remindersSent };
  },

  async sendChatMessage(roomId: string, senderId: string, body: string): Promise<void> {
    const trimmed = body.trim();
    if (!trimmed) return;
    const db = getFirestoreDb();
    const msgId = makeId('msg');
    await setDoc(doc(db, 'rooms', roomId, 'messages', msgId), {
      id: msgId,
      roomId,
      senderId,
      body: trimmed,
      readBy: [senderId],
      createdAt: new Date().toISOString(),
    });
  },

  async markChatMessagesRead(roomId: string, userId: string): Promise<void> {
    const db = getFirestoreDb();
    const snap = await getDocs(collection(db, 'rooms', roomId, 'messages'));
    const batch = writeBatch(db);
    let count = 0;
    for (const msgDoc of snap.docs) {
      const d = msgDoc.data();
      const readBy = Array.isArray(d.readBy) ? d.readBy.map(String) : [];
      if (!readBy.includes(userId)) {
        batch.update(msgDoc.ref, { readBy: [...readBy, userId] });
        count += 1;
      }
    }
    if (count > 0) await batch.commit();
  },
};
