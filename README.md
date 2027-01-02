# Roommate Hub

> **Live Together. Share Better.**

A global-first mobile shared-living platform for university and college students worldwide — including dormitories, shared apartments, and rented accommodation. Built for **Cosmo Hacks (Tech for Student & Community Life)**.

> **Backend Migration Notice (v2.1):** **Roommate Hub no longer uses Supabase.** We have migrated the entire backend to **Firebase** (**Firebase Authentication**, **Cloud Firestore**, and **Firebase Storage**) with strict Firestore Security Rules and real-time `onSnapshot` synchronization across roommates.

> **Version 2.0+ (Global-First):** Removes country-specific payment rails (VietQR/bank gateways) and focuses on universal multi-currency tracking, photo-based chore accountability without approval bottlenecks, AI-assisted receipt extraction, automatic chore rotation, item-based expense splitting, and smart reminders.

---

## Core Modules & Completed Features (P0 + P1)

### 1. Room Hub & Auth
- **Email/Password, Google Sign-In & Forgot Password:** Live Firebase Authentication (`roommate-hub-cosmo-2027`) with dedicated Sign Up, Web/Mobile **Google Sign-In**, and **Forgot Password** (`sendPasswordResetEmail`).
- Create or join a room via invite code or QR code, configured with a default **ISO 4217 currency** and **timezone**.
- Edit room details (`name`, `description`, `defaultCurrency`, `timezone`), shared house rules, reminder policies, and **Leave Room** support.
- View live room members, roles (`owner` / `member`), personal room status indicators (`Available`, `Studying`, `Sleeping`, `Away`, `Do Not Disturb`), home KPI summary, and recent activity.
- **Opt-In Location Check-In & Map Pin Sharing:** Privacy-first foreground location sharing (`expo-location`, off by default, zero background tracking) with auto-expiring timers (`30m / 2h / 8h / 24h`), area-only vs. exact map pin modes, distance calculation, and one-tap **Open in Maps** links.
- **Multi-Language UI (`EN / VI / DE / JA`):** Switch between English, Vietnamese, German, and Japanese instantly with persistence in `AsyncStorage`.

### 2. Smart Chores
- Create, **edit, and delete** tasks (`manual`, `rotation`, or `recurring`) with due dates, optional checklists, and completion instructions (edit/delete restricted by Firestore Rules to the room owner or chore creator).
- Clear state model: `Assigned` → `In Progress` → `Completed` / `Overdue`.
- **Camera-only photo completion (no approval required):** The assignee captures a live camera photo; it is compressed cross-device (`expo-image-manipulator`) and uploaded automatically so the chore transitions to `Completed` with `evidence[]`.
- **P1 Auto-Rotation & Recurring Cycles:** Completing a `rotation` or `recurring` chore automatically schedules the next assignment cycle with the next roommate and computed due date.

### 3. Smart Split, Forecast & Gamification
- **5-Step AI Receipt Scan Flow:** Capture/select a receipt photo → AI Processing (`gemini-helium` Interactions API, `store: false`) → Mandatory Review & Edit → **Split (`Equal`, `Custom`, `Percentage`, `By Item`)** → Confirm Expense. Also supports 3 built-in demo presets (*Clean USD*, *Blurry / Uncertain*, *JPY 0 decimals*).
- **Receipt Photo Viewer (P1):** Attached compressed receipt images display inside the Expense Detail modal across devices.
- **Multi-Currency Deterministic Splits (ISO 4217 Integer Minor Units):**
  - **Equal Split (P0):** Deterministic minor-unit remainder distribution.
  - **Custom Split (P0):** Fixed integer allocations validated against total.
  - **Percentage Split (P1):** Basis-point Largest Remainder Method (works in both manual and scan flows).
  - **Item-Based Split (P1):** Assign individual receipt line items to roommates with proportional tax/rounding distribution (works in both manual and scan flows).
- **Insights & Forecast Tab:** Currency-grouped spending summary & collection charts, **30-Day Recurring Spend Forecast** (integer minor-unit projection + confidence + top recurring items), and **Roommate Gamification Leaderboard** (points & badges for completed chores, on-time finishes, paid shares, and payer verifications).
- **Manual Payment Tracking + Payer Verification (P0 + P1):** Participants mark transfers as **Paid** (clearly labeled manual self-report, no bank verification), and payers/creators can optionally **Verify Receipt** (`creator_confirmed`), recorded in an auditable `confirmations[]` trail.

### 4. AI Room Assistant & Push Notifications
- **Room Chat & AI Room Assistant:** Segmented chat tab combining live roommate messaging with a Gemini-powered **AI Room Assistant** (`gemini-helium`, `store: false`) that reads room data strictly through allowlisted read-only tools (today's chores, your balance, pending payments, 30-day forecast) with deterministic offline fallback.
- **Real-time Firebase Sync & Device Push Notifications:** Live `onSnapshot` listeners sync changes across devices, paired with mobile-safe **local/push notifications** (`expo-notifications`, Web no-op) for unread alerts and payment reminders.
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
| AI Receipt & Assistant | Gemini Interactions API (`gemini-helium`, `store: false`) with offline fallback |
| Notifications & Media | `expo-notifications` (mobile-safe local alerts) + `expo-image-manipulator` |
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
