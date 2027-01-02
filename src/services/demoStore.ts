import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  buildNextChoreCycle,
  canSubmitCameraEvidence,
  deriveChoreStatus,
} from '../domain/choreRules';
import { formatMinorUnits } from '../domain/currency';
import { evaluateReceiptExtraction } from '../domain/receiptSchema';
import { appConfig } from '../lib/config';
import { extractReceiptWithGemini } from '../lib/geminiReceipt';
import {
  selectChoresDueSoon,
  selectParticipantsForPaymentReminder,
} from '../domain/reminderRules';
import {
  calculateEqualSplit,
  validateAndBuildCustomSplit,
} from '../domain/splitEngine';
import type {
  ActivityLog,
  ChatMessage,
  Chore,
  ChoreAssignment,
  Expense,
  ExpenseParticipant,
  NotificationRecord,
  Profile,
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
  DemoReceiptPreset,
  ReminderCheckResult,
  RoommateRepository,
  ScanReceiptInput,
  UpdateChoreInput,
  UpdateRoomInfoInput,
} from './repository';

const STORAGE_KEY = 'roommate_hub_demo_state_v2';

export const DEMO_SAMPLE_CHORE_PHOTO =
  'https://images.unsplash.com/photo-1581578731548-c64695cc6952?w=640&q=70';

interface DemoDatabase {
  profiles: Profile[];
  rooms: Room[];
  settings: RoomSettings[];
  members: RoomMember[];
  chores: Chore[];
  assignments: ChoreAssignment[];
  expenses: Expense[];
  notifications: NotificationRecord[];
  activityLogs: ActivityLog[];
  chatMessages?: ChatMessage[];
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function isoOffsetHours(hoursFromNow: number): string {
  return new Date(Date.now() + hoursFromNow * 60 * 60 * 1000).toISOString();
}

export function createSeededDemoDatabase(): DemoDatabase {
  const now = new Date().toISOString();
  const roomId = 'room-apt-4b';

  const profiles: Profile[] = [
    {
      id: 'user-alex',
      displayName: 'Alex',
      originLabel: 'US',
      locale: 'en-US',
      avatarUrl: null,
      createdAt: isoOffsetHours(-240),
    },
    {
      id: 'user-mia',
      displayName: 'Mia',
      originLabel: 'Germany',
      locale: 'en-DE',
      avatarUrl: null,
      createdAt: isoOffsetHours(-230),
    },
    {
      id: 'user-kenji',
      displayName: 'Kenji',
      originLabel: 'Japan',
      locale: 'en-JP',
      avatarUrl: null,
      createdAt: isoOffsetHours(-220),
    },
    {
      id: 'user-an',
      displayName: 'An',
      originLabel: 'Vietnam',
      locale: 'en-VN',
      avatarUrl: null,
      createdAt: isoOffsetHours(-210),
    },
  ];

  const room: Room = {
    id: roomId,
    name: 'Apt 4B — International House',
    description: 'Four students, one apartment, zero friction.',
    ownerId: 'user-alex',
    defaultCurrency: 'USD',
    timezone: 'America/Chicago',
    inviteCode: 'INTL4B27',
    houseRules: [
      'Quiet hours: 11:00 PM – 7:00 AM on weeknights',
      'Wash dishes or load the dishwasher before bed',
      'Upload a completion photo to close your assigned chore',
      'Mark your share as Paid once you transfer externally',
    ],
    createdAt: isoOffsetHours(-240),
  };

  const settings: RoomSettings = {
    roomId,
    defaultDueHours: 48,
    reminderCooldownHours: 24,
    maxRemindersPerParticipant: 3,
    choreDueSoonHours: 6,
    defaultChoreMode: 'rotation',
  };

  const statuses: Record<string, RoomStatusType> = {
    'user-alex': 'available',
    'user-mia': 'studying',
    'user-kenji': 'available',
    'user-an': 'away',
  };

  const seededLocations: Record<string, SharedLocation | null> = {
    'user-alex': null,
    'user-mia': {
      label: 'Main Campus Library',
      preset: 'on_campus',
      privacyMode: 'approximate',
      latitude: null,
      longitude: null,
      note: 'Studying until 9 PM',
      sharedAt: isoOffsetHours(-0.2),
      expiresAt: isoOffsetHours(2),
    },
    'user-kenji': null,
    'user-an': {
      label: 'Trader Joe’s Market',
      preset: 'grocery',
      privacyMode: 'exact',
      latitude: 41.8902,
      longitude: -87.6244,
      note: 'Grabbing milk & eggs, need anything?',
      sharedAt: isoOffsetHours(-0.1),
      expiresAt: isoOffsetHours(0.75),
    },
  };

  const members: RoomMember[] = profiles.map((profile, idx) => ({
    id: `mem-${profile.id}`,
    roomId,
    userId: profile.id,
    role: idx === 0 ? 'owner' : 'member',
    joinedAt: profile.createdAt,
    membershipStatus: 'active',
    personalStatus: statuses[profile.id] ?? 'available',
    sharedLocation: seededLocations[profile.id] ?? null,
    profile,
  }));

  const choreKitchen: Chore = {
    id: 'chore-kitchen',
    roomId,
    title: 'Clean the kitchen',
    description: 'Wipe counters, clean stovetop, and empty the sink strainer.',
    assignmentMode: 'rotation',
    recurrenceRule: 'Weekly (Sunday)',
    checklist: ['Wipe stove & countertops', 'Empty food strainer', 'Sweep floor'],
    completionInstructions: 'Take one quick photo of the clean sink and counter.',
    createdBy: 'user-alex',
    createdAt: isoOffsetHours(-72),
  };

  const choreTrash: Chore = {
    id: 'chore-trash',
    roomId,
    title: 'Take out trash & recycling',
    description: 'Separate paper/plastics and replace bin liners.',
    assignmentMode: 'recurring',
    recurrenceRule: 'Every Tue & Fri',
    checklist: ['Tie trash bag', 'Break down cardboard boxes', 'Replace liners'],
    completionInstructions: 'Snap a photo of the empty bins with fresh liners.',
    createdBy: 'user-mia',
    createdAt: isoOffsetHours(-48),
  };

  const choreBath: Chore = {
    id: 'chore-bath',
    roomId,
    title: 'Restock bathroom supplies',
    description: 'Refill hand soap, toilet paper, and wipe mirror.',
    assignmentMode: 'manual',
    recurrenceRule: null,
    checklist: ['Refill soap', 'Check paper stock', 'Wipe mirror'],
    completionInstructions: 'Upload a photo after restocking.',
    createdBy: 'user-an',
    createdAt: isoOffsetHours(-30),
  };

  const assignments: ChoreAssignment[] = [
    {
      id: 'assign-kitchen',
      choreId: choreKitchen.id,
      roomId,
      assigneeId: 'user-kenji',
      dueAt: isoOffsetHours(4), // inside 6h chore_due_soon window
      status: 'assigned',
      completedAt: null,
      createdAt: isoOffsetHours(-24),
      updatedAt: isoOffsetHours(-24),
      evidence: [],
    },
    {
      id: 'assign-trash',
      choreId: choreTrash.id,
      roomId,
      assigneeId: 'user-mia',
      dueAt: isoOffsetHours(-5),
      status: 'overdue',
      completedAt: null,
      createdAt: isoOffsetHours(-48),
      updatedAt: isoOffsetHours(-5),
      evidence: [],
    },
    {
      id: 'assign-bath',
      choreId: choreBath.id,
      roomId,
      assigneeId: 'user-alex',
      dueAt: isoOffsetHours(-12),
      status: 'completed',
      completedAt: isoOffsetHours(-14),
      createdAt: isoOffsetHours(-30),
      updatedAt: isoOffsetHours(-14),
      evidence: [
        {
          id: 'ev-bath-1',
          assignmentId: 'assign-bath',
          uploadedBy: 'user-alex',
          storagePath: `${roomId}/assign-bath/demo-evidence.jpg`,
          previewUrl: DEMO_SAMPLE_CHORE_PHOTO,
          uploadedAt: isoOffsetHours(-14),
        },
      ],
    },
  ];

  const exp1Id = 'exp-groceries-usd';
  const exp1Split = calculateEqualSplit(5000, [
    'user-alex',
    'user-mia',
    'user-kenji',
    'user-an',
  ]);
  const exp1Participants: ExpenseParticipant[] = exp1Split.map((s) => ({
    id: `ep-1-${s.userId}`,
    expenseId: exp1Id,
    userId: s.userId,
    shareMinor: s.shareMinor,
    paymentStatus: s.userId === 'user-alex' || s.userId === 'user-kenji' ? 'paid' : 'unpaid',
    updatedAt: s.userId === 'user-kenji' ? isoOffsetHours(-10) : isoOffsetHours(-60),
  }));

  const exp2Id = 'exp-ramen-jpy';
  const exp2Split = calculateEqualSplit(4600, ['user-alex', 'user-kenji', 'user-an']);
  const exp2Participants: ExpenseParticipant[] = exp2Split.map((s) => ({
    id: `ep-2-${s.userId}`,
    expenseId: exp2Id,
    userId: s.userId,
    shareMinor: s.shareMinor,
    paymentStatus: s.userId === 'user-kenji' ? 'paid' : 'unpaid',
    updatedAt: isoOffsetHours(-20),
  }));

  const expenses: Expense[] = [
    {
      id: exp1Id,
      roomId,
      title: 'Shared groceries & dish soap',
      merchant: 'Trader Joe’s',
      transactionDate: now.slice(0, 10),
      createdBy: 'user-alex',
      paidBy: 'user-alex',
      currencyCode: 'USD',
      subtotalMinor: 4545,
      taxMinor: 455,
      discountMinor: 0,
      totalMinor: 5000,
      splitMethod: 'equal',
      dueAt: isoOffsetHours(-6),
      receiptStoragePath: null,
      receiptPreviewUrl: null,
      needsReview: false,
      createdAt: isoOffsetHours(-60),
      items: [
        {
          id: 'item-1',
          expenseId: exp1Id,
          name: 'Basmati rice (5kg)',
          quantity: 1,
          unitPriceMinor: 1645,
          lineTotalMinor: 1645,
        },
        {
          id: 'item-2',
          expenseId: exp1Id,
          name: 'Dish soap & sponges',
          quantity: 2,
          unitPriceMinor: 750,
          lineTotalMinor: 1500,
        },
        {
          id: 'item-3',
          expenseId: exp1Id,
          name: 'Eggs & oat milk',
          quantity: 1,
          unitPriceMinor: 1400,
          lineTotalMinor: 1400,
        },
      ],
      participants: exp1Participants,
      confirmations: [
        {
          id: 'pc-1',
          participantId: 'ep-1-user-kenji',
          actorId: 'user-kenji',
          action: 'marked_paid',
          note: 'Transferred via bank app',
          createdAt: isoOffsetHours(-10),
        },
      ],
    },
    {
      id: exp2Id,
      roomId,
      title: 'Tokyo Ramen Night (JPY)',
      merchant: 'Ichiran Ramen',
      transactionDate: now.slice(0, 10),
      createdBy: 'user-kenji',
      paidBy: 'user-kenji',
      currencyCode: 'JPY',
      subtotalMinor: 4600,
      taxMinor: 0,
      discountMinor: 0,
      totalMinor: 4600,
      splitMethod: 'equal',
      dueAt: isoOffsetHours(36),
      receiptStoragePath: null,
      receiptPreviewUrl: null,
      needsReview: false,
      createdAt: isoOffsetHours(-20),
      items: [
        {
          id: 'item-jpy-1',
          expenseId: exp2Id,
          name: 'Tonkotsu Ramen bowls',
          quantity: 3,
          unitPriceMinor: 1200,
          lineTotalMinor: 3600,
        },
        {
          id: 'item-jpy-2',
          expenseId: exp2Id,
          name: 'Gyoza plates',
          quantity: 2,
          unitPriceMinor: 500,
          lineTotalMinor: 1000,
        },
      ],
      participants: exp2Participants,
      confirmations: [],
    },
  ];

  const notifications: NotificationRecord[] = [
    {
      id: 'notif-1',
      roomId,
      recipientId: 'user-kenji',
      type: 'chore_assigned',
      title: 'You have a new chore',
      body: 'Clean the kitchen is assigned to you. Upload a photo when finished.',
      payload: { assignmentId: 'assign-kitchen' },
      readAt: null,
      createdAt: isoOffsetHours(-24),
    },
    {
      id: 'notif-2',
      roomId,
      recipientId: 'user-mia',
      type: 'expense_created',
      title: 'New shared expense',
      body: 'Alex added "Shared groceries & dish soap" ($12.50 your share).',
      payload: { expenseId: exp1Id },
      readAt: null,
      createdAt: isoOffsetHours(-60),
    },
  ];

  const activityLogs: ActivityLog[] = [
    {
      id: 'act-1',
      roomId,
      actorId: 'user-kenji',
      eventType: 'payment_status_updated',
      entityType: 'expense',
      entityId: exp1Id,
      summary: 'Kenji marked payment as PAID for "Shared groceries & dish soap"',
      createdAt: isoOffsetHours(-10),
    },
    {
      id: 'act-2',
      roomId,
      actorId: 'user-alex',
      eventType: 'chore_completed',
      entityType: 'chore_assignment',
      entityId: 'assign-bath',
      summary: 'Alex uploaded completion photo for "Restock bathroom supplies"',
      createdAt: isoOffsetHours(-14),
    },
    {
      id: 'act-3',
      roomId,
      actorId: 'user-kenji',
      eventType: 'expense_created',
      entityType: 'expense',
      entityId: exp2Id,
      summary: 'Kenji added expense "Tokyo Ramen Night (JPY)" (¥4,600)',
      createdAt: isoOffsetHours(-20),
    },
    {
      id: 'act-4',
      roomId,
      actorId: 'user-alex',
      eventType: 'room_created',
      entityType: 'room',
      entityId: roomId,
      summary: 'Alex created "Apt 4B — International House" (USD, America/Chicago)',
      createdAt: isoOffsetHours(-240),
    },
  ];

  return {
    profiles,
    rooms: [room],
    settings: [settings],
    members,
    chores: [choreKitchen, choreTrash, choreBath],
    assignments,
    expenses,
    notifications,
    activityLogs,
  };
}

let memoryDb: DemoDatabase | null = null;

async function loadDb(): Promise<DemoDatabase> {
  if (memoryDb) return memoryDb;
  const raw = await AsyncStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      memoryDb = JSON.parse(raw) as DemoDatabase;
      return memoryDb;
    } catch {
      // fall through
    }
  }
  memoryDb = createSeededDemoDatabase();
  await persistDb(memoryDb);
  return memoryDb;
}

async function persistDb(db: DemoDatabase): Promise<void> {
  memoryDb = db;
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

export async function resetDemoDatabase(): Promise<RoomSnapshot> {
  const fresh = createSeededDemoDatabase();
  await persistDb(fresh);
  return demoRepository.getRoomSnapshot(fresh.rooms[0].id, 'user-alex');
}

export async function getDemoRooms(): Promise<Room[]> {
  const db = await loadDb();
  return db.rooms;
}

function findProfileName(db: DemoDatabase, userId: string): string {
  return db.profiles.find((p) => p.id === userId)?.displayName ?? 'Roommate';
}

function buildDemoReceiptPayload(preset: DemoReceiptPreset) {
  const today = new Date().toISOString().slice(0, 10);
  if (preset === 'uncertain_eur') {
    return {
      merchant: 'REWE Supermarket (blurry edge)',
      transaction_date: today,
      currency_code: null,
      subtotal_minor: 2450,
      tax_minor: 0,
      discount_minor: 0,
      total_minor: 2680,
      items: [
        { name: 'Laundry detergent', quantity: 1, unit_price_minor: 1450, line_total_minor: 1450 },
        { name: 'Toilet paper (12 roll)', quantity: 1, unit_price_minor: 1000, line_total_minor: 1000 },
      ],
      uncertainty_notes: [
        'Currency symbol was cropped at the bottom edge — please confirm EUR or USD.',
        'Possible extra deposit line item obscured near the fold.',
      ],
    };
  }
  if (preset === 'ramen_jpy') {
    return {
      merchant: '7-Eleven Shibuya',
      transaction_date: today,
      currency_code: 'JPY',
      subtotal_minor: 3100,
      tax_minor: 0,
      discount_minor: 0,
      total_minor: 3100,
      items: [
        { name: 'Onigiri pack', quantity: 4, unit_price_minor: 200, line_total_minor: 800 },
        { name: 'Green tea 2L', quantity: 3, unit_price_minor: 300, line_total_minor: 900 },
        { name: 'Bento dinners', quantity: 2, unit_price_minor: 700, line_total_minor: 1400 },
      ],
      uncertainty_notes: [],
    };
  }
  return {
    merchant: 'Whole Foods Market',
    transaction_date: today,
    currency_code: 'USD',
    subtotal_minor: 4200,
    tax_minor: 300,
    discount_minor: 0,
    total_minor: 4500,
    items: [
      { name: 'Organic olive oil', quantity: 1, unit_price_minor: 1500, line_total_minor: 1500 },
      { name: 'Paper towels (6 pack)', quantity: 1, unit_price_minor: 1200, line_total_minor: 1200 },
      { name: 'Pasta & tomato sauce', quantity: 3, unit_price_minor: 500, line_total_minor: 1500 },
    ],
    uncertainty_notes: [],
  };
}

export const demoRepository: RoommateRepository = {
  mode: 'demo',

  async getRoomSnapshot(roomId: string, currentUserId: string): Promise<RoomSnapshot> {
    const db = await loadDb();
    const room = db.rooms.find((r) => r.id === roomId) ?? db.rooms[0];
    const settings = db.settings.find((s) => s.roomId === room.id) ?? {
      roomId: room.id,
      defaultDueHours: 48,
      reminderCooldownHours: 24,
      maxRemindersPerParticipant: 3,
      choreDueSoonHours: 6,
      defaultChoreMode: 'manual' as const,
    };

    const nowIso = new Date().toISOString();
    const chores = db.chores.filter((c) => c.roomId === room.id);
    const choreMap = new Map(chores.map((c) => [c.id, c]));

    const assignments = db.assignments
      .filter((a) => a.roomId === room.id)
      .map((a) => ({
        ...a,
        status: deriveChoreStatus(a, nowIso),
        chore: choreMap.get(a.choreId),
      }))
      .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));

    const expenses = db.expenses
      .filter((e) => e.roomId === room.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const notifications = db.notifications
      .filter((n) => n.roomId === room.id && n.recipientId === currentUserId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const activityLogs = db.activityLogs
      .filter((l) => l.roomId === room.id)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const chatMessages = (db.chatMessages ?? [])
      .filter((m) => m.roomId === room.id)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

    return {
      room,
      settings,
      members: db.members.filter(
        (m) => m.roomId === room.id && m.membershipStatus === 'active',
      ),
      chores,
      assignments,
      expenses,
      notifications,
      activityLogs,
      chatMessages,
    };
  },

  async getOnboardingProfile(userId: string): Promise<OnboardingProfileData | null> {
    const db = await loadDb();
    const profile = db.profiles.find((p) => p.id === userId);
    if (!profile) return null;
    return {
      fullName: profile.displayName === 'New Student' ? '' : profile.displayName,
      ageRange: (profile.ageRange as AgeRange | undefined) ?? '',
      residenceCountry: profile.residenceCountry ?? '',
      preferredLanguage: profile.preferredLanguage ?? 'English',
      onboardingCompleted: Boolean(profile.onboardingCompleted),
    };
  },

  async saveOnboardingProfile(
    userId: string,
    input: OnboardingProfileData,
  ): Promise<OnboardingProfileData> {
    const db = await loadDb();
    const fullName = input.fullName.trim();
    if (!fullName) throw new Error('Full name is required');
    if (!input.ageRange) throw new Error('Age range is required');

    let profile = db.profiles.find((p) => p.id === userId);
    if (!profile) {
      profile = {
        id: userId,
        displayName: fullName,
        avatarUrl: null,
        locale: 'en-US',
        ageRange: input.ageRange,
        residenceCountry: input.residenceCountry.trim() || null,
        preferredLanguage: input.preferredLanguage || 'English',
        onboardingCompleted: false,
        createdAt: new Date().toISOString(),
      };
      db.profiles.push(profile);
    } else {
      profile.displayName = fullName;
      profile.ageRange = input.ageRange;
      profile.residenceCountry = input.residenceCountry.trim() || null;
      profile.preferredLanguage = input.preferredLanguage || 'English';
    }
    await persistDb(db);
    return {
      fullName: profile.displayName,
      ageRange: (profile.ageRange as AgeRange) ?? '',
      residenceCountry: profile.residenceCountry ?? '',
      preferredLanguage: profile.preferredLanguage ?? 'English',
      onboardingCompleted: Boolean(profile.onboardingCompleted),
    };
  },

  async completeOnboarding(userId: string): Promise<void> {
    const db = await loadDb();
    const hasRoom = db.members.some(
      (m) => m.userId === userId && m.membershipStatus === 'active',
    );
    if (!hasRoom) {
      throw new Error('Create or join a room before completing onboarding.');
    }
    const profile = db.profiles.find((p) => p.id === userId);
    if (profile) {
      profile.onboardingCompleted = true;
      await persistDb(db);
    }
  },

  async getJoinRoomDetails(roomId: string) {
    const db = await loadDb();
    const room = db.rooms.find((r) => r.id === roomId);
    if (!room) throw new Error('Room not found');
    const activeMembers = db.members.filter(
      (m) => m.roomId === roomId && m.membershipStatus === 'active',
    );
    const ownerProfile = db.profiles.find((p) => p.id === room.ownerId);
    return {
      room,
      memberCount: activeMembers.length,
      ownerName: ownerProfile?.displayName ?? 'Room Admin',
    };
  },

  async createRoom(input: CreateRoomInput, currentUserId: string): Promise<Room> {
    const db = await loadDb();
    const maxMembers = input.maxMembers ?? DEFAULT_ROOM_MEMBERS;
    if (maxMembers < MIN_ROOM_MEMBERS || maxMembers > MAX_ROOM_MEMBERS) {
      throw new Error(
        `Number of members must be between ${MIN_ROOM_MEMBERS} and ${MAX_ROOM_MEMBERS}.`,
      );
    }
    const code = Math.random().toString(36).slice(2, 10).toUpperCase();
    const room: Room = {
      id: makeId('room'),
      name: input.name.trim(),
      description: input.description?.trim() || null,
      ownerId: currentUserId,
      defaultCurrency: input.defaultCurrency.toUpperCase(),
      timezone: input.timezone || 'UTC',
      inviteCode: code,
      maxMembers,
      houseRules: ['Keep shared areas clean', 'Respect quiet hours after 11 PM'],
      createdAt: new Date().toISOString(),
    };
    const profile = db.profiles.find((p) => p.id === currentUserId) ?? db.profiles[0];
    db.rooms.push(room);
    db.settings.push({
      roomId: room.id,
      defaultDueHours: 48,
      reminderCooldownHours: 24,
      maxRemindersPerParticipant: 3,
      choreDueSoonHours: 6,
      defaultChoreMode: 'manual',
    });
    db.members.push({
      id: makeId('mem'),
      roomId: room.id,
      userId: profile.id,
      role: 'owner',
      joinedAt: room.createdAt,
      membershipStatus: 'active',
      personalStatus: 'available',
      profile,
    });
    db.activityLogs.unshift({
      id: makeId('act'),
      roomId: room.id,
      actorId: profile.id,
      eventType: 'room_created',
      entityType: 'room',
      entityId: room.id,
      summary: `${profile.displayName} created room "${room.name}" (${room.defaultCurrency})`,
      createdAt: room.createdAt,
    });
    await persistDb(db);
    return room;
  },

  async joinRoomByCode(inviteCode: string, currentUserId: string): Promise<Room> {
    const db = await loadDb();
    const normalized = parseInvitationInput(inviteCode);
    const room = db.rooms.find(
      (r) => r.inviteCode.toUpperCase() === normalized,
    );
    if (!room) {
      throw new Error('Invite code not found. Try INTL4B27 in Demo Mode.');
    }
    const activeMembers = db.members.filter(
      (m) => m.roomId === room.id && m.membershipStatus === 'active',
    );
    const existing = db.members.find(
      (m) => m.roomId === room.id && m.userId === currentUserId,
    );
    if (!existing || existing.membershipStatus !== 'active') {
      const cap = room.maxMembers ?? 6;
      if (activeMembers.length >= cap) {
        throw new Error('This room is already full.');
      }
    }
    if (existing) {
      existing.membershipStatus = 'active';
    } else {
      const profile = db.profiles.find((p) => p.id === currentUserId) ?? db.profiles[0];
      db.members.push({
        id: makeId('mem'),
        roomId: room.id,
        userId: profile.id,
        role: 'member',
        joinedAt: new Date().toISOString(),
        membershipStatus: 'active',
        personalStatus: 'available',
        profile,
      });
    }
    await persistDb(db);
    return room;
  },

  async updateRoomInfo(
    roomId: string,
    patch: UpdateRoomInfoInput,
    actorId: string,
  ): Promise<Room> {
    const db = await loadDb();
    const room = db.rooms.find((r) => r.id === roomId);
    if (!room) throw new Error('Room not found');
    if (patch.name !== undefined) room.name = patch.name.trim();
    if (patch.description !== undefined) {
      room.description = patch.description?.trim() || null;
    }
    if (patch.defaultCurrency !== undefined) {
      room.defaultCurrency = patch.defaultCurrency.toUpperCase();
    }
    if (patch.timezone !== undefined) room.timezone = patch.timezone.trim() || 'UTC';
    db.activityLogs.unshift({
      id: makeId('act'),
      roomId,
      actorId,
      eventType: 'room_updated',
      entityType: 'room',
      entityId: roomId,
      summary: `${findProfileName(db, actorId)} updated room details (${room.defaultCurrency}, ${room.timezone})`,
      createdAt: new Date().toISOString(),
    });
    await persistDb(db);
    return room;
  },

  async leaveRoom(roomId: string, userId: string): Promise<void> {
    const db = await loadDb();
    const member = db.members.find((m) => m.roomId === roomId && m.userId === userId);
    if (member) {
      member.membershipStatus = 'left';
      db.activityLogs.unshift({
        id: makeId('act'),
        roomId,
        actorId: userId,
        eventType: 'member_left',
        entityType: 'room',
        entityId: roomId,
        summary: `${findProfileName(db, userId)} left the room`,
        createdAt: new Date().toISOString(),
      });
      await persistDb(db);
    }
  },

  async updatePersonalStatus(
    roomId: string,
    userId: string,
    status: RoomStatusType,
  ): Promise<void> {
    const db = await loadDb();
    const member = db.members.find((m) => m.roomId === roomId && m.userId === userId);
    if (!member) throw new Error('Member not found');
    member.personalStatus = status;
    await persistDb(db);
  },

  async updateSharedLocation(
    roomId: string,
    userId: string,
    location: SharedLocation | null,
  ): Promise<void> {
    const db = await loadDb();
    const member = db.members.find((m) => m.roomId === roomId && m.userId === userId);
    if (!member) throw new Error('Member not found');
    member.sharedLocation = location;
    db.activityLogs.push({
      id: makeId('act'),
      roomId,
      actorId: userId,
      eventType: location ? 'location_shared' : 'location_stopped',
      entityType: 'member',
      entityId: userId,
      summary: location
        ? `${member.profile.displayName} checked in at ${location.label}`
        : `${member.profile.displayName} stopped sharing location`,
      createdAt: new Date().toISOString(),
    });
    await persistDb(db);
  },

  async updateHouseRules(
    roomId: string,
    rules: string[],
    actorId: string,
  ): Promise<void> {
    const db = await loadDb();
    const room = db.rooms.find((r) => r.id === roomId);
    if (!room) throw new Error('Room not found');
    room.houseRules = rules.map((r) => r.trim()).filter(Boolean);
    db.activityLogs.unshift({
      id: makeId('act'),
      roomId,
      actorId,
      eventType: 'house_rules_updated',
      entityType: 'room',
      entityId: roomId,
      summary: `${findProfileName(db, actorId)} updated shared house rules`,
      createdAt: new Date().toISOString(),
    });
    await persistDb(db);
  },

  async updateRoomSettings(
    roomId: string,
    patch: Partial<Omit<RoomSettings, 'roomId'>>,
    actorId: string,
  ): Promise<RoomSettings> {
    const db = await loadDb();
    const settings = db.settings.find((s) => s.roomId === roomId);
    if (!settings) throw new Error('Settings not found');
    Object.assign(settings, patch);
    db.activityLogs.unshift({
      id: makeId('act'),
      roomId,
      actorId,
      eventType: 'settings_updated',
      entityType: 'room',
      entityId: roomId,
      summary: `${findProfileName(db, actorId)} updated room reminder settings`,
      createdAt: new Date().toISOString(),
    });
    await persistDb(db);
    return settings;
  },

  async createChore(input: CreateChoreInput, actorId: string): Promise<ChoreAssignment> {
    const db = await loadDb();
    const now = new Date().toISOString();
    const chore: Chore = {
      id: makeId('chore'),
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
      id: makeId('assign'),
      choreId: chore.id,
      roomId: input.roomId,
      assigneeId: input.assigneeId,
      dueAt: input.dueAt,
      status: 'assigned',
      completedAt: null,
      createdAt: now,
      updatedAt: now,
      evidence: [],
    };
    db.chores.push(chore);
    db.assignments.push(assignment);

    db.notifications.unshift({
      id: makeId('notif'),
      roomId: input.roomId,
      recipientId: input.assigneeId,
      type: 'chore_assigned',
      title: 'New chore assigned',
      body: `You have a new chore: ${chore.title}.`,
      payload: { assignmentId: assignment.id, choreId: chore.id },
      readAt: null,
      createdAt: now,
    });
    db.activityLogs.unshift({
      id: makeId('act'),
      roomId: input.roomId,
      actorId,
      eventType: 'chore_assigned',
      entityType: 'chore_assignment',
      entityId: assignment.id,
      summary: `${findProfileName(db, actorId)} assigned "${chore.title}" to ${findProfileName(db, input.assigneeId)}`,
      createdAt: now,
    });
    await persistDb(db);
    return { ...assignment, chore };
  },

  async updateChore(input: UpdateChoreInput, actorId: string): Promise<ChoreAssignment> {
    const db = await loadDb();
    const chore = db.chores.find((c) => c.id === input.choreId);
    const assignment = db.assignments.find((a) => a.id === input.assignmentId);
    if (!chore || !assignment) {
      throw new Error('Chore or assignment not found.');
    }
    const now = new Date().toISOString();
    chore.title = input.title.trim();
    chore.description = input.description?.trim() || null;
    chore.assignmentMode = input.assignmentMode;
    chore.recurrenceRule = input.recurrenceRule ?? null;
    chore.checklist = (input.checklist ?? []).map((i) => i.trim()).filter(Boolean);
    chore.completionInstructions = input.completionInstructions?.trim() || null;

    assignment.assigneeId = input.assigneeId;
    assignment.dueAt = input.dueAt;
    assignment.updatedAt = now;

    db.activityLogs.unshift({
      id: makeId('act'),
      roomId: input.roomId,
      actorId,
      eventType: 'chore_updated',
      entityType: 'chore',
      entityId: chore.id,
      summary: `${findProfileName(db, actorId)} updated chore "${chore.title}"`,
      createdAt: now,
    });
    await persistDb(db);
    return { ...assignment, chore };
  },

  async deleteChore(input: {
    roomId: string;
    choreId: string;
    assignmentId: string;
    actorId: string;
  }): Promise<void> {
    const db = await loadDb();
    const chore = db.chores.find((c) => c.id === input.choreId);
    const title = chore?.title ?? 'chore';
    db.assignments = db.assignments.filter((a) => a.id !== input.assignmentId);
    const remainingForChore = db.assignments.some((a) => a.choreId === input.choreId);
    if (!remainingForChore) {
      db.chores = db.chores.filter((c) => c.id !== input.choreId);
    }
    db.activityLogs.unshift({
      id: makeId('act'),
      roomId: input.roomId,
      actorId: input.actorId,
      eventType: 'chore_deleted',
      entityType: 'chore',
      entityId: input.choreId,
      summary: `${findProfileName(db, input.actorId)} deleted chore "${title}"`,
      createdAt: new Date().toISOString(),
    });
    await persistDb(db);
  },

  async startChore(assignmentId: string, actorId: string): Promise<void> {
    const db = await loadDb();
    const assignment = db.assignments.find((a) => a.id === assignmentId);
    if (!assignment) throw new Error('Assignment not found');
    if (assignment.assigneeId !== actorId) {
      throw new Error('Only the assigned roommate can start this chore.');
    }
    if (assignment.status !== 'completed') {
      assignment.status = 'in_progress';
      assignment.updatedAt = new Date().toISOString();
      await persistDb(db);
    }
  },

  async reassignChore(
    assignmentId: string,
    newAssigneeId: string,
    actorId: string,
  ): Promise<void> {
    const db = await loadDb();
    const assignment = db.assignments.find((a) => a.id === assignmentId);
    if (!assignment) throw new Error('Assignment not found');
    if (assignment.status === 'completed') {
      throw new Error('Cannot reassign a completed chore.');
    }
    assignment.assigneeId = newAssigneeId;
    assignment.updatedAt = new Date().toISOString();
    const chore = db.chores.find((c) => c.id === assignment.choreId);
    db.notifications.unshift({
      id: makeId('notif'),
      roomId: assignment.roomId,
      recipientId: newAssigneeId,
      type: 'chore_assigned',
      title: 'Chore reassigned to you',
      body: `"${chore?.title ?? 'Chore'}" is now assigned to you.`,
      payload: { assignmentId },
      readAt: null,
      createdAt: new Date().toISOString(),
    });
    db.activityLogs.unshift({
      id: makeId('act'),
      roomId: assignment.roomId,
      actorId,
      eventType: 'chore_reassigned',
      entityType: 'chore_assignment',
      entityId: assignmentId,
      summary: `${findProfileName(db, actorId)} reassigned "${chore?.title ?? 'chore'}" to ${findProfileName(db, newAssigneeId)}`,
      createdAt: new Date().toISOString(),
    });
    await persistDb(db);
  },

  async completeChoreWithPhoto(input): Promise<CompleteChoreResult> {
    const db = await loadDb();
    const assignment = db.assignments.find((a) => a.id === input.assignmentId);
    if (!assignment) throw new Error('Chore assignment not found');

    if (input.simulateUploadFailure) {
      throw new Error(
        'Photo upload failed (simulated network error). The chore remains incomplete — please retry.',
      );
    }

    const check = canSubmitCameraEvidence(
      assignment,
      input.actorId,
      input.captureSession,
    );
    if (!check.ok) {
      throw new Error(check.reason);
    }

    const now = new Date().toISOString();
    const evidenceRecord = {
      id: makeId('ev'),
      assignmentId: assignment.id,
      uploadedBy: input.actorId,
      storagePath: `${assignment.roomId}/${assignment.id}/${Date.now()}.jpg`,
      previewUrl: input.captureSession.photoUri,
      uploadedAt: now,
    };
    assignment.evidence = [...(assignment.evidence ?? []), evidenceRecord];
    assignment.status = 'completed';
    assignment.completedAt = now;
    assignment.updatedAt = now;

    const chore = db.chores.find((c) => c.id === assignment.choreId);
    const actorName = findProfileName(db, input.actorId);

    db.activityLogs.unshift({
      id: makeId('act'),
      roomId: assignment.roomId,
      actorId: input.actorId,
      eventType: 'chore_completed',
      entityType: 'chore_assignment',
      entityId: assignment.id,
      summary: `${actorName} uploaded completion photo for "${chore?.title ?? 'chore'}"`,
      createdAt: now,
    });

    const activeMembers = db.members.filter(
      (m) => m.roomId === assignment.roomId && m.membershipStatus === 'active',
    );
    for (const member of activeMembers) {
      if (member.userId === input.actorId) continue;
      db.notifications.unshift({
        id: makeId('notif'),
        roomId: assignment.roomId,
        recipientId: member.userId,
        type: 'chore_completed',
        title: 'Chore completed',
        body: `${actorName} uploaded completion evidence for "${chore?.title ?? 'chore'}".`,
        payload: { assignmentId: assignment.id },
        readAt: null,
        createdAt: now,
      });
    }

    // P1: Auto-spawn next cycle for rotation / recurring chores
    let nextAssignment: ChoreAssignment | null = null;
    if (chore) {
      const nextPlan = buildNextChoreCycle({
        chore,
        completedAssignment: assignment,
        activeMemberIds: activeMembers.map((m) => m.userId),
        nowIso: now,
      });
      if (nextPlan) {
        nextAssignment = {
          id: makeId('assign'),
          choreId: nextPlan.choreId,
          roomId: nextPlan.roomId,
          assigneeId: nextPlan.assigneeId,
          dueAt: nextPlan.dueAt,
          status: 'assigned',
          completedAt: null,
          createdAt: now,
          updatedAt: now,
          evidence: [],
          chore,
        };
        db.assignments.push(nextAssignment);
        db.notifications.unshift({
          id: makeId('notif'),
          roomId: assignment.roomId,
          recipientId: nextPlan.assigneeId,
          type: 'chore_assigned',
          title: 'Next chore cycle scheduled',
          body: `"${chore.title}" is now assigned to you (due ${new Date(nextPlan.dueAt).toLocaleDateString()}).`,
          payload: { assignmentId: nextAssignment.id, choreId: chore.id },
          readAt: null,
          createdAt: now,
        });
        db.activityLogs.unshift({
          id: makeId('act'),
          roomId: assignment.roomId,
          actorId: input.actorId,
          eventType: 'chore_auto_scheduled',
          entityType: 'chore_assignment',
          entityId: nextAssignment.id,
          summary: `Auto-scheduled next cycle of "${chore.title}" for ${findProfileName(db, nextPlan.assigneeId)}`,
          createdAt: now,
        });
      }
    }

    await persistDb(db);
    return { completed: { ...assignment, chore }, nextAssignment };
  },

  async scanReceipt(input: ScanReceiptInput) {
    // When user captures/selects a real receipt photo and a local Gemini key is configured, run live OCR
    if (!input.demoPreset && input.photoUri && appConfig.geminiApiKey) {
      return extractReceiptWithGemini({
        photoUri: input.photoUri,
        mimeType: input.mimeType,
        apiKey: appConfig.geminiApiKey,
        model: appConfig.geminiModel,
        storagePath: `${input.roomId}/receipts/${Date.now()}.jpg`,
        previewUrl: input.photoUri,
      });
    }

    await new Promise((resolve) => setTimeout(resolve, 600));
    const preset: DemoReceiptPreset = input.demoPreset ?? 'clean_usd';
    const raw = buildDemoReceiptPayload(preset);
    return evaluateReceiptExtraction(raw, {
      storagePath: input.photoUri ? `${input.roomId}/receipts/${Date.now()}.jpg` : null,
      previewUrl: input.photoUri ?? null,
    });
  },

  async createExpense(input: CreateExpenseInput, actorId: string): Promise<Expense> {
    const db = await loadDb();
    const validatedShares = validateAndBuildCustomSplit(
      input.totalMinor,
      input.allocations,
    );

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
      items: input.items.map((item) => ({
        id: makeId('item'),
        expenseId,
        name: item.name,
        quantity: item.quantity,
        unitPriceMinor: item.unitPriceMinor,
        lineTotalMinor: item.lineTotalMinor,
        assignedUserIds: item.assignedUserIds,
      })),
      participants,
      confirmations: [],
    };

    db.expenses.unshift(expense);
    const actorName = findProfileName(db, actorId);

    for (const part of participants) {
      if (part.userId === actorId) continue;
      db.notifications.unshift({
        id: makeId('notif'),
        roomId: input.roomId,
        recipientId: part.userId,
        type: 'expense_created',
        title: 'New shared expense',
        body: `${actorName} added "${expense.title}" — your share is ${formatMinorUnits(part.shareMinor, expense.currencyCode)}.`,
        payload: {
          expenseId,
          currencyCode: expense.currencyCode,
          shareMinor: part.shareMinor,
        },
        readAt: null,
        createdAt: now,
      });
    }

    db.activityLogs.unshift({
      id: makeId('act'),
      roomId: input.roomId,
      actorId,
      eventType: 'expense_created',
      entityType: 'expense',
      entityId: expenseId,
      summary: `${actorName} added expense "${expense.title}" (${formatMinorUnits(expense.totalMinor, expense.currencyCode)})`,
      createdAt: now,
    });

    await persistDb(db);
    return expense;
  },

  async updatePaymentStatus(input): Promise<ExpenseParticipant> {
    const db = await loadDb();
    let targetExpense: Expense | undefined;
    let targetParticipant: ExpenseParticipant | undefined;

    for (const expense of db.expenses) {
      const found = expense.participants.find((p) => p.id === input.participantId);
      if (found) {
        targetExpense = expense;
        targetParticipant = found;
        break;
      }
    }

    if (!targetExpense || !targetParticipant) {
      throw new Error('Expense participant not found');
    }

    const canEdit =
      targetParticipant.userId === input.actorId ||
      targetExpense.createdBy === input.actorId ||
      targetExpense.paidBy === input.actorId;
    if (!canEdit) {
      throw new Error('Only the participant or payer/creator can update payment status.');
    }

    const now = new Date().toISOString();
    targetParticipant.paymentStatus = input.newStatus;
    targetParticipant.updatedAt = now;

    targetExpense.confirmations.unshift({
      id: makeId('pc'),
      participantId: targetParticipant.id,
      actorId: input.actorId,
      action: input.action,
      note: input.note?.trim() || null,
      createdAt: now,
    });

    db.activityLogs.unshift({
      id: makeId('act'),
      roomId: targetExpense.roomId,
      actorId: input.actorId,
      eventType: 'payment_status_updated',
      entityType: 'expense',
      entityId: targetExpense.id,
      summary: `${findProfileName(db, input.actorId)} recorded "${input.action.replace('_', ' ')}" for ${findProfileName(db, targetParticipant.userId)} on "${targetExpense.title}"`,
      createdAt: now,
    });

    await persistDb(db);
    return targetParticipant;
  },

  async markNotificationRead(notificationId: string): Promise<void> {
    const db = await loadDb();
    const notif = db.notifications.find((n) => n.id === notificationId);
    if (notif && !notif.readAt) {
      notif.readAt = new Date().toISOString();
      await persistDb(db);
    }
  },

  async markAllNotificationsRead(roomId: string, recipientId: string): Promise<void> {
    const db = await loadDb();
    const now = new Date().toISOString();
    for (const notif of db.notifications) {
      if (notif.roomId === roomId && notif.recipientId === recipientId && !notif.readAt) {
        notif.readAt = now;
      }
    }
    await persistDb(db);
  },

  async sendChatMessage(roomId: string, senderId: string, body: string): Promise<void> {
    const trimmed = body.trim();
    if (!trimmed) return;
    const db = await loadDb();
    if (!db.chatMessages) db.chatMessages = [];
    db.chatMessages.push({
      id: makeId('msg'),
      roomId,
      senderId,
      body: trimmed,
      readBy: [senderId],
      createdAt: new Date().toISOString(),
    });
    await persistDb(db);
  },

  async markChatMessagesRead(roomId: string, userId: string): Promise<void> {
    const db = await loadDb();
    if (!db.chatMessages) return;
    let changed = false;
    for (const msg of db.chatMessages) {
      if (msg.roomId === roomId && !msg.readBy.includes(userId)) {
        msg.readBy.push(userId);
        changed = true;
      }
    }
    if (changed) await persistDb(db);
  },

  async runOverdueReminderCheck(roomId: string): Promise<ReminderCheckResult> {
    const db = await loadDb();
    const nowIso = new Date().toISOString();
    const settings = db.settings.find((s) => s.roomId === roomId);
    const maxReminders = settings?.maxRemindersPerParticipant ?? 3;
    const cooldownHours = settings?.reminderCooldownHours ?? 24;
    const dueSoonHours = settings?.choreDueSoonHours ?? 6;

    let choresMarkedOverdue = 0;
    for (const assignment of db.assignments) {
      if (assignment.roomId !== roomId) continue;
      const derived = deriveChoreStatus(assignment, nowIso);
      if (derived === 'overdue' && assignment.status !== 'overdue') {
        assignment.status = 'overdue';
        assignment.updatedAt = nowIso;
        choresMarkedOverdue += 1;
      }
    }

    // P1: chore_due_soon alerts
    const roomAssignments = db.assignments.filter((a) => a.roomId === roomId);
    const dueSoonTargets = selectChoresDueSoon({
      assignments: roomAssignments,
      existingNotifications: db.notifications,
      nowIso,
      dueSoonHours,
    });
    let choresDueSoonAlerted = 0;
    for (const assignment of dueSoonTargets) {
      const fullAssignment = roomAssignments.find((a) => a.id === assignment.id);
      const chore = fullAssignment
        ? db.chores.find((c) => c.id === fullAssignment.choreId)
        : undefined;
      db.notifications.unshift({
        id: makeId('notif'),
        roomId,
        recipientId: assignment.assigneeId,
        type: 'chore_due_soon',
        title: 'Chore due soon',
        body: `"${chore?.title ?? 'Your chore'}" is due within ${dueSoonHours} hours.`,
        payload: { assignmentId: assignment.id },
        readAt: null,
        createdAt: nowIso,
      });
      choresDueSoonAlerted += 1;
    }

    let remindersSent = 0;
    const roomExpenses = db.expenses.filter((e) => e.roomId === roomId);
    for (const expense of roomExpenses) {
      const eligible = selectParticipantsForPaymentReminder({
        expense,
        participants: expense.participants,
        existingReminders: db.notifications,
        nowIso,
        maxRemindersPerParticipant: maxReminders,
        cooldownHours,
      });

      for (const participant of eligible) {
        db.notifications.unshift({
          id: makeId('notif'),
          roomId,
          recipientId: participant.userId,
          type: 'payment_overdue',
          title: 'Payment overdue',
          body: `Your share of ${formatMinorUnits(participant.shareMinor, expense.currencyCode)} for "${expense.title}" is overdue. Tap Mark as Paid once transferred.`,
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

    if (remindersSent > 0 || choresMarkedOverdue > 0 || choresDueSoonAlerted > 0) {
      db.activityLogs.unshift({
        id: makeId('act'),
        roomId,
        actorId: db.profiles[0]?.id ?? 'system',
        eventType: 'reminder_job_ran',
        entityType: 'room',
        entityId: roomId,
        summary: `Reminder check: ${remindersSent} unpaid reminder(s), ${choresDueSoonAlerted} due-soon chore alert(s), ${choresMarkedOverdue} overdue chore(s)`,
        createdAt: nowIso,
      });
    }

    await persistDb(db);
    return { choresMarkedOverdue, choresDueSoonAlerted, remindersSent };
  },
};
