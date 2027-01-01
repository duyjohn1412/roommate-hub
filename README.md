# Roommate Hub

> **Live Together. Share Better.**

A global-first mobile shared-living platform for university and college students worldwide — including dormitories, shared apartments, and rented accommodation. Built for **Cosmo Hacks (Tech for Student & Community Life)**.

> **Backend Migration Notice (v2.1):** **Roommate Hub no longer uses Supabase.** We have migrated the entire backend to **Firebase** (**Firebase Authentication**, **Cloud Firestore**, and **Firebase Storage**) with strict Firestore Security Rules and real-time `onSnapshot` synchronization across roommates.

> **Version 2.0+ (Global-First):** Removes country-specific payment rails (VietQR/bank gateways) and focuses on universal multi-currency tracking, photo-based chore accountability without approval bottlenecks, AI-assisted receipt extraction, automatic chore rotation, item-based expense splitting, and smart reminders.

---

## Core Modules & Completed Features (P0 + P1)

### 1. Room Hub
- Create or join a room via invite code, configured with a default **ISO 4217 currency** and **timezone**.
- Edit room details (`name`, `description`, `defaultCurrency`, `timezone`), shared house rules, reminder policies, and **Leave Room** support.
- View live room members, roles (`owner` / `member`), personal room status indicators (`Available`, `Studying`, `Sleeping`, `Away`, `Do Not Disturb`), home KPI summary, and recent activity.

### 2. Smart Chores
- Create and assign tasks (`manual`, `rotation`, or `recurring`) with due dates, optional checklists, and completion instructions.
- Clear state model: `Assigned` → `In Progress` → `Completed` / `Overdue`.
- **Photo-based completion (no approval required):** The assignee uploads a completion photo; once uploaded, the chore automatically transitions to `Completed` and stores `evidence[]`.
- **P1 Auto-Rotation & Recurring Cycles:** Completing a `rotation` or `recurring` chore automatically schedules the next assignment cycle with the next roommate and computed due date.

### 3. Smart Split
- **AI Receipt Capture & Mandatory Review:** Capture/select a receipt photo (or test with 3 built-in demo presets: *Clean USD*, *Blurry / Uncertain*, *JPY 0 decimals*). Extracted fields are validated with **Zod**, flagging missing currency, unreadable totals, or line-item mismatches — users always review and edit before saving.
- **Receipt Photo Viewer (P1):** Attached receipt images display inside the Expense Detail modal.
- **Multi-Currency Deterministic Splits (ISO 4217 Integer Minor Units):**
  - **Equal Split (P0):** Deterministic minor-unit remainder distribution.
  - **Custom Split (P0):** Fixed integer allocations validated against total.
  - **Percentage Split (P1):** Basis-point Largest Remainder Method.
  - **Item-Based Split (P1):** Assign individual receipt line items to roommates with proportional tax/rounding distribution.
- **Expense Summary & Visual Charts (P1):** Currency-grouped total spend, paid vs. unpaid collection progress bars, and per-roommate share vs. paid bar charts.
- **Manual Payment Tracking + Payer Verification (P0 + P1):** Participants mark transfers as **Paid** (clearly labeled manual self-report, no bank verification), and payers/creators can optionally **Verify Receipt** (`creator_confirmed`), recorded in an auditable `confirmations[]` trail.

### 4. Notifications & Activity
- **Real-time Firebase Sync:** Live `onSnapshot` listeners sync room status, chores, expenses, and notifications across devices.
- **Smart Reminder Engine:** Sends `chore_due_soon` alerts (configurable window) and `payment_overdue` reminders **only to unpaid participants**, respecting reminder caps and cooldowns.
- Room-wide append-only `activityLogs` timeline.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Mobile Client | Expo SDK 58 + React Native + TypeScript (Android & iOS / Expo Go) |
| Backend & Database | **Firebase** (Firebase Authentication + Cloud Firestore + Firebase Storage) |
| Security Rules | `firestore.rules` (strict room-member isolation, default deny) & `storage.rules` |
| State & Data | TanStack Query + React Context + Live Firestore `onSnapshot` |
| Validation & Math | Zod + pure integer minor-unit ISO 4217 split engine (`BigInt`) |
| AI Receipt Extraction | Gemini multimodal API (`gemini-helium`) via optional server endpoint + Demo presets |
| Testing | Vitest unit tests (`src/domain/__tests__/`) |

## Firestore Data Model

- `profiles/{userId}` — basic display name, locale, avatar
- `inviteCodes/{code}` — single-doc lookup mapping invite codes to `roomId` (`list` disabled)
- `rooms/{roomId}` — room metadata, `ownerId`, `memberIds[]`, `defaultCurrency`, `timezone`, `houseRules`, `settings`
  - `members/{userId}` — role, membership status, personal status
  - `chores/{choreId}` — task definition, assignment mode, recurrence rule, checklist
  - `choreAssignments/{assignmentId}` — assignee, due date, status, `evidence[]`
  - `expenses/{expenseId}` — multi-currency integer minor-unit totals, items, participants, `confirmations[]`
  - `notifications/{notificationId}` — recipient-scoped alerts
  - `activityLogs/{logId}` — append-only room event log

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```
2. Run unit tests & TypeScript checks:
   ```bash
   npm test
   npm run typecheck
   ```
3. Start in **Expo Go** (works immediately in **Interactive Demo Mode** with 4 seeded roommates: *Alex, Mia, Kenji, An*):
   ```bash
   npx expo start
   ```
4. For live Firebase Auth + Cloud Firestore, see [docs/SETUP_FIREBASE_GEMINI.md](docs/SETUP_FIREBASE_GEMINI.md).

## License

Built for Cosmo Hacks 2026–2027. License to be finalized with the team.
