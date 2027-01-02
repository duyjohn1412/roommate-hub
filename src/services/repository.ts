import type {
  AssignmentMode,
  ChoreAssignment,
  ChoreCaptureSession,
  Expense,
  ExpenseParticipant,
  PaymentAction,
  PaymentStatus,
  ReceiptExtractionResult,
  Room,
  RoomSettings,
  RoomSnapshot,
  RoomStatusType,
  SharedLocation,
  SplitMethod,
} from '../types/domain';
import type { OnboardingProfileData } from '../domain/onboarding';
import type { SplitAllocation } from '../domain/splitEngine';

export interface CreateRoomInput {
  name: string;
  description?: string;
  defaultCurrency: string;
  timezone: string;
  maxMembers?: number;
}

export interface JoinRoomDetails {
  room: Room;
  memberCount: number;
  ownerName: string;
}

export interface UpdateRoomInfoInput {
  name?: string;
  description?: string | null;
  defaultCurrency?: string;
  timezone?: string;
}

export interface CreateChoreInput {
  roomId: string;
  title: string;
  description?: string;
  assignmentMode: AssignmentMode;
  recurrenceRule?: string | null;
  checklist?: string[];
  completionInstructions?: string;
  assigneeId: string;
  dueAt: string;
}

export interface UpdateChoreInput extends CreateChoreInput {
  choreId: string;
  assignmentId: string;
}

export interface CompleteChoreResult {
  completed: ChoreAssignment;
  nextAssignment: ChoreAssignment | null;
}

export interface CreateExpenseInput {
  roomId: string;
  title: string;
  merchant?: string | null;
  transactionDate?: string | null;
  currencyCode: string;
  subtotalMinor?: number | null;
  taxMinor?: number | null;
  discountMinor?: number | null;
  totalMinor: number;
  splitMethod: SplitMethod;
  dueAt: string;
  paidBy: string;
  receiptStoragePath?: string | null;
  receiptPreviewUrl?: string | null;
  needsReview: boolean;
  items: Array<{
    name: string;
    quantity: number;
    unitPriceMinor: number;
    lineTotalMinor: number;
    assignedUserIds?: string[];
  }>;
  allocations: SplitAllocation[];
}

export type DemoReceiptPreset = 'clean_usd' | 'uncertain_eur' | 'ramen_jpy';

export interface ScanReceiptInput {
  roomId: string;
  photoUri?: string | null;
  mimeType?: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/heic';
  demoPreset?: DemoReceiptPreset;
}

export interface ReminderCheckResult {
  choresMarkedOverdue: number;
  choresDueSoonAlerted: number;
  remindersSent: number;
}

export interface RoommateRepository {
  mode: 'demo' | 'live';
  getOnboardingProfile(userId: string): Promise<OnboardingProfileData | null>;
  saveOnboardingProfile(
    userId: string,
    input: OnboardingProfileData,
  ): Promise<OnboardingProfileData>;
  completeOnboarding(userId: string): Promise<void>;
  getJoinRoomDetails(roomId: string): Promise<JoinRoomDetails>;
  getRoomSnapshot(roomId: string, currentUserId: string): Promise<RoomSnapshot>;
  subscribeToRoom?(
    roomId: string,
    currentUserId: string,
    onChange: () => void,
  ): () => void;
  createRoom(input: CreateRoomInput, currentUserId: string): Promise<Room>;
  joinRoomByCode(inviteCode: string, currentUserId: string): Promise<Room>;
  updateRoomInfo(
    roomId: string,
    patch: UpdateRoomInfoInput,
    actorId: string,
  ): Promise<Room>;
  leaveRoom(roomId: string, userId: string): Promise<void>;
  updatePersonalStatus(
    roomId: string,
    userId: string,
    status: RoomStatusType,
  ): Promise<void>;
  updateSharedLocation?(
    roomId: string,
    userId: string,
    location: SharedLocation | null,
  ): Promise<void>;
  updateHouseRules(roomId: string, rules: string[], actorId: string): Promise<void>;
  updateRoomSettings(
    roomId: string,
    patch: Partial<Omit<RoomSettings, 'roomId'>>,
    actorId: string,
  ): Promise<RoomSettings>;
  createChore(input: CreateChoreInput, actorId: string): Promise<ChoreAssignment>;
  updateChore?(input: UpdateChoreInput, actorId: string): Promise<ChoreAssignment>;
  deleteChore?(input: {
    roomId: string;
    choreId: string;
    assignmentId: string;
    actorId: string;
  }): Promise<void>;
  startChore(assignmentId: string, actorId: string, roomId?: string): Promise<void>;
  reassignChore(
    assignmentId: string,
    newAssigneeId: string,
    actorId: string,
    roomId?: string,
  ): Promise<void>;
  completeChoreWithPhoto(input: {
    assignmentId: string;
    roomId?: string;
    actorId: string;
    captureSession: ChoreCaptureSession;
    simulateUploadFailure?: boolean;
  }): Promise<CompleteChoreResult>;
  scanReceipt(input: ScanReceiptInput): Promise<ReceiptExtractionResult>;
  createExpense(input: CreateExpenseInput, actorId: string): Promise<Expense>;
  updatePaymentStatus(input: {
    participantId: string;
    expenseId?: string;
    roomId?: string;
    actorId: string;
    newStatus: PaymentStatus;
    action: PaymentAction;
    note?: string;
  }): Promise<ExpenseParticipant>;
  markNotificationRead(notificationId: string, roomId?: string): Promise<void>;
  markAllNotificationsRead(roomId: string, recipientId: string): Promise<void>;
  sendChatMessage?(roomId: string, senderId: string, body: string): Promise<void>;
  markChatMessagesRead?(roomId: string, userId: string): Promise<void>;
  runOverdueReminderCheck(roomId: string): Promise<ReminderCheckResult>;
}
