# Roommate Hub

> **Live Together. Share Better.**

A global-first mobile shared-living platform for university and college students worldwide — including dormitories, shared apartments, and rented accommodation. Built for **Cosmo Hacks (Tech for Student & Community Life)**.

> **Version 2.0 (Global-First):** This specification supersedes the earlier Vietnam/VietQR-oriented v1.0 draft. It removes country-specific payment rails (VietQR/bank gateways) and focuses on universal multi-currency tracking, photo-based chore accountability without approval bottlenecks, AI-assisted receipt extraction, and automated unpaid payment reminders.

---

## Core Problems

Shared student living turns small daily tasks into recurring friction:
- **Unclear household responsibilities:** Tasks are forgotten or pushed onto one person.
- **No reliable task history:** Roommates cannot see what was completed and when.
- **Manual expense splitting:** Splitting shared bills takes time and is prone to rounding or calculation errors.
- **Unclear payment status:** People repeatedly have to ask who has paid.

## Core Modules

### 1. Room Hub
- Create a room with a name, optional description, default **ISO 4217 currency**, **timezone**, and invite code/link.
- Join an existing room via invite code or link with `owner` / `member` roles.
- View room members, shared house rules, home summary (pending chores, expenses, recent activity), and optional personal room status (`Available`, `Studying`, `Sleeping`, `Away`, `Do Not Disturb`).

### 2. Smart Chores
- Create and assign tasks (manual, rotation, or recurring schedules) with due dates, optional checklists, and completion instructions.
- Clear state model: `Assigned` → `In Progress` → `Completed` / `Overdue`.
- **Photo-based completion (no approval required):** The assignee must upload a completion photo to private storage. Once the upload succeeds, the backend records `chore_evidence` and atomically transitions the chore to `Completed` — no roommate approval step is required. *(Photos are stored as user-submitted evidence, not automated cleaning-quality verification.)*

### 3. Smart Split
- **AI Receipt Extraction:** Capture or select a receipt photo; Gemini multimodal API extracts merchant, transaction date, ISO currency code, line items, subtotal/tax/discounts, and total into validated JSON. Users must review and edit extracted values (uncertainty and missing fields are surfaced rather than silently guessed).
- **Participant Selection & Deterministic Splits:** Select exactly which roommates participated in an expense. All allocations are calculated server-side using **integer minor-unit amounts** (currency-aware per ISO 4217, e.g., `JPY` vs `USD`):
  - **P0:** Equal split (with deterministic minor-unit remainder distribution so shares always sum to the total) and Custom fixed-amount split.
  - **P1:** Percentage split and Item-based split.
- **Manual Payment Tracking (No Gateway in MVP):** Each participant has an individual payment status and can tap **Mark as Paid** after transferring money externally. All status changes are logged in an audit trail (`payment_confirmations`). No VietQR, bank integration, or payment gateway is included in the MVP.

### 4. Notifications & Activity
- Timezone-aware, rate-capped notifications for assigned chores, upcoming deadlines, completed chores, new expenses, room joins, and **automated overdue payment reminders**.
- Overdue reminders target **only unpaid participants** after the configured due time and stop immediately once marked as paid.
- Room-wide `activity_logs` timeline tracking meaningful room, chore, expense, and payment events.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Mobile Client | Expo + React Native + TypeScript |
| Backend & Database | Supabase (Auth, PostgreSQL + RLS, Private Storage, Realtime, Edge Functions, Scheduled Jobs/Cron) |
| AI Extraction | Gemini multimodal API (behind server-side Edge Functions) |
| Client State | TanStack Query (+ Zustand only where needed) |
| Validation | Zod + deterministic server-side business rules |

## Database Overview

Core room-scoped schema (with unique constraints, foreign keys, and transactional server-side functions):

| Table | Purpose |
| --- | --- |
| `profiles` | User profile (`display_name`, `avatar_url`, `locale`) |
| `rooms` | Room workspace (`name`, `owner_id`, `default_currency`, `timezone`, `invite_code`) |
| `room_members` | Membership, role, join timestamp, and status |
| `room_settings` | Reminder preferences and chore settings |
| `chores` | Task definitions and recurrence rules |
| `chore_assignments` | Assignees, deadlines, statuses, and completion timestamps |
| `chore_evidence` | Private storage path, uploader, and upload timestamp |
| `expenses` | Expense header (`paid_by`, `currency_code`, `total_minor`, `due_at`) |
| `expense_items` | Extracted/edited line items (`unit_price_minor`, `line_total_minor`) |
| `expense_participants` | Per-member share (`share_minor`) and `payment_status` |
| `payment_confirmations` | Audit trail for manual payment status updates |
| `notifications` | In-app alerts and scheduled reminder records |
| `activity_logs` | Room-wide event timeline |

## Security & Integrity Principles

- **Row Level Security (RLS):** Enabled on all room-scoped tables; membership and roles verified on every server-side mutation.
- **Private Storage:** Receipts and chore evidence photos live in private buckets accessed via short-lived signed URLs, with file type, size, and ownership validation.
- **Server-side authority:** AI API keys and privileged Supabase keys stay strictly server-side; client-submitted totals and split allocations are never trusted blindly.
- **Currency-safe math:** All monetary values are stored as integer minor units using ISO 4217 currency codes — never floating point.
- **Auditability:** Payment status updates and chore completion evidence events are recorded for transparency.

## Getting Started

> This repository is initialized at the start of our **Cosmo Hacks** build window. Application code, Supabase migrations, Edge Functions, tests, and setup instructions will be committed incrementally here.

### Collaborating

1. Clone the repository:
   ```bash
   git clone https://github.com/duyjohn1412/roommate-hub.git
   cd roommate-hub
   ```
2. Work on feature branches, commit incrementally, and never commit `.env` files or API secrets.
3. All external libraries and AI tools used during Cosmo Hacks will be documented transparently.

## License

Built for Cosmo Hacks 2026–2027. License to be finalized with the team.
