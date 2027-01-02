export type MemberRole = 'owner' | 'member';

export type MembershipStatus = 'active' | 'left';

export type RoomStatusType =
  | 'available'
  | 'studying'
  | 'sleeping'
  | 'away'
  | 'do_not_disturb';

export type AssignmentMode = 'manual' | 'rotation' | 'recurring';

export type ChoreAssignmentStatus =
  | 'assigned'
  | 'in_progress'
  | 'completed'
  | 'overdue';

export type SplitMethod = 'equal' | 'custom' | 'percentage' | 'item_based';

export type PaymentStatus = 'unpaid' | 'paid';

export type PaymentAction =
  | 'marked_paid'
  | 'marked_unpaid'
  | 'creator_confirmed'
  | 'reported_mistake';

export type NotificationType =
  | 'chore_assigned'
  | 'chore_due_soon'
  | 'chore_completed'
  | 'expense_created'
  | 'payment_overdue'
  | 'member_joined';

export interface Profile {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  locale: string;
  email?: string;
  originLabel?: string; // e.g., "US", "Germany", "Japan", "Vietnam"
  ageRange?: string | null;
  residenceCountry?: string | null;
  preferredLanguage?: string;
  onboardingCompleted?: boolean;
  createdAt: string;
}

export interface Room {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  defaultCurrency: string; // ISO 4217
  timezone: string; // IANA timezone, e.g., "America/Chicago"
  inviteCode: string;
  maxMembers?: number;
  houseRules: string[];
  createdAt: string;
}

export type LocationPrivacyMode = 'approximate' | 'exact';
export type LocationPreset = 'at_dorm' | 'on_campus' | 'grocery' | 'commuting' | 'custom';

export interface SharedLocation {
  label: string;
  preset: LocationPreset;
  privacyMode: LocationPrivacyMode;
  latitude: number | null;
  longitude: number | null;
  note: string | null;
  sharedAt: string;
  expiresAt: string;
}

export interface RoomMember {
  id: string;
  roomId: string;
  userId: string;
  role: MemberRole;
  joinedAt: string;
  membershipStatus: MembershipStatus;
  personalStatus: RoomStatusType;
  sharedLocation?: SharedLocation | null;
  profile: Profile;
}

export interface RoomSettings {
  roomId: string;
  defaultDueHours: number;
  reminderCooldownHours: number;
  maxRemindersPerParticipant: number;
  choreDueSoonHours: number;
  defaultChoreMode: AssignmentMode;
}

export interface Chore {
  id: string;
  roomId: string;
  title: string;
  description: string | null;
  assignmentMode: AssignmentMode;
  recurrenceRule: string | null;
  checklist: string[];
  completionInstructions: string | null;
  createdBy: string;
  createdAt: string;
}

export interface ChoreEvidence {
  id: string;
  assignmentId: string;
  uploadedBy: string;
  storagePath: string;
  previewUrl: string | null;
  uploadedAt: string;
}

export interface ChoreCaptureSession {
  sessionId: string;
  assignmentId: string;
  actorId: string;
  photoUri: string;
  capturedAt: string;
  expiresAt: string;
  source: 'live_camera';
}

export interface ChoreAssignment {
  id: string;
  choreId: string;
  roomId: string;
  assigneeId: string;
  dueAt: string;
  status: ChoreAssignmentStatus;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  chore?: Chore;
  evidence?: ChoreEvidence[];
}

export interface ExpenseItem {
  id: string;
  expenseId: string;
  name: string;
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
  assignedUserIds?: string[];
}

export interface ExpenseParticipant {
  id: string;
  expenseId: string;
  userId: string;
  shareMinor: number;
  paymentStatus: PaymentStatus;
  updatedAt: string;
}

export interface PaymentConfirmation {
  id: string;
  participantId: string;
  actorId: string;
  action: PaymentAction;
  note: string | null;
  createdAt: string;
}

export interface Expense {
  id: string;
  roomId: string;
  title: string;
  merchant: string | null;
  transactionDate: string | null;
  createdBy: string;
  paidBy: string;
  currencyCode: string; // ISO 4217
  subtotalMinor: number | null;
  taxMinor: number | null;
  discountMinor: number | null;
  totalMinor: number;
  splitMethod: SplitMethod;
  dueAt: string;
  receiptStoragePath: string | null;
  receiptPreviewUrl: string | null;
  needsReview: boolean;
  createdAt: string;
  items: ExpenseItem[];
  participants: ExpenseParticipant[];
  confirmations: PaymentConfirmation[];
}

export interface NotificationRecord {
  id: string;
  roomId: string;
  recipientId: string;
  type: NotificationType;
  title: string;
  body: string;
  payload: Record<string, string | number | boolean | null>;
  readAt: string | null;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  roomId: string;
  actorId: string;
  eventType: string;
  entityType: string;
  entityId: string;
  summary: string;
  createdAt: string;
}

export interface ExtractedReceiptItem {
  name: string;
  quantity: number;
  unitPriceMinor: number | null;
  lineTotalMinor: number | null;
}

export interface ReceiptExtractionPayload {
  merchant: string | null;
  transactionDate: string | null;
  currencyCode: string | null;
  subtotalMinor: number | null;
  taxMinor: number | null;
  discountMinor: number | null;
  totalMinor: number | null;
  items: ExtractedReceiptItem[];
  uncertaintyNotes: string[];
}

export interface ReceiptExtractionResult {
  extraction: ReceiptExtractionPayload;
  warnings: string[];
  needsReview: boolean;
  storagePath: string | null;
  previewUrl: string | null;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  body: string;
  readBy: string[];
  createdAt: string;
}

export interface RoomSnapshot {
  room: Room;
  settings: RoomSettings;
  members: RoomMember[];
  chores: Chore[];
  assignments: ChoreAssignment[];
  expenses: Expense[];
  notifications: NotificationRecord[];
  activityLogs: ActivityLog[];
  chatMessages: ChatMessage[];
}
