# Roommate Hub

> **Live together. Split fairly. Stay harmonious.**

An AI-powered student living platform built for **Cosmo Hacks (Tech for Student & Community Life)**. Roommate Hub helps students living in university dormitories and shared rentals eliminate everyday friction around bills, chores, and communication.

---

## Problem

Living with roommates often turns small recurring issues into ongoing conflict:
- **Unfair shared expenses:** Splitting electricity, water, and grocery bills when roommates travel home or move in/out mid-month, with scattered receipts and unclear repayment status.
- **Unclear chores & schedules:** Forgotten cleaning duties, difficult shift swaps during exams, and noise disturbances when someone is sleeping or studying.
- **Awkward communication:** Hesitating to remind roommates about chores, noise, or pending bills directly in group chats.

## Core Features (P0)

### 1. Room Hub
- **Room Onboarding:** Create or join a room via invite code or QR code, with optional owner approval and support for both dorms and shared student rentals (`room_type`).
- **Smart Chores:** Create, assign, rotate, and complete household chores, plus peer-approved **chore swap requests**.
- **Live Room Status:** Share real-time availability (`Available`, `Studying`, `Sleeping`, `Quiet Please`, `Away`) with optional expiration timers. `Away` dates connect cleanly with stay/absence tracking for fair utility splits.

### 2. Anonymous Reminder + AI Tone Rewriter
- Select a topic (noise, cleaning, shared supplies, payments, or other) and write a quick note.
- AI rewrites blunt or frustrated phrasing into a short (1–2 sentence), polite, neutral message that the sender must **review and approve** before sending.
- Recipients never see the sender's identity, while `sender_id` is stored strictly server-side for rate limiting, moderation, and abuse prevention.

### 3. Smart Split
- **AI Receipt Scanner:** Snap or upload a receipt photo to extract merchant, date, line items, and totals using Gemini Vision with **Zod schema validation** and a mandatory human-in-the-loop **Review** screen (`needs_review` flag for blurry or mismatched totals).
- **Fair Split Engine:** Category-based splitting rules (`FIXED`, `UTILITY`, `SHARED`, `PERSONAL`, `CUSTOM`). Utility bills are prorated by actual days stayed:
  ```text
  Share_i = Total * Days_i / sum(Days_j)
  ```
  Calculated using integer currency units and Largest Remainder rounding so allocations always reconcile to the exact total.
- **VietQR / EMVCo Bank QR:** Generate per-member transfer QR codes containing bank, account, amount, and reference note, paired with transparent manual payment confirmation (`Pending` by default).

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Mobile-First Client | Expo + React Native + TypeScript + NativeWind |
| State & Data Fetching | TanStack Query + Zustand |
| Backend & Realtime | Supabase (Auth, PostgreSQL + RLS, Private Storage, Edge Functions, Realtime) |
| AI Gateway | Gemini API (Vision OCR + Tone Rewriter) |
| Validation | Zod |
| Payments | VietQR-compatible EMVCo bank transfer QR |

## Security & Integrity Principles

- **Integer currency:** All monetary amounts are stored as integers (no floating-point arithmetic).
- **Backend-authoritative math:** The client never computes final allocations; Edge Functions calculate and persist splits inside transactions with a `split_snapshot`.
- **Room isolation & anonymity:** Every room-scoped table enforces membership via PostgreSQL Row Level Security (RLS), and `sender_id` is never exposed to clients on anonymous reminders.
- **Private receipt storage:** Receipt images live in private storage accessed via short-lived signed URLs.
- **Prompt-injection defense:** Receipt text/images are treated strictly as untrusted data; AI outputs are validated with Zod before user confirmation.

## Getting Started

> This repository is initialized at the start of our **Cosmo Hacks** build window. Full application code, Supabase migrations, Edge Functions, and setup instructions will be added here with incremental commits.

### Collaborating

1. Clone the repository:
   ```bash
   git clone https://github.com/duyjohn1412/roommate-hub.git
   cd roommate-hub
   ```
2. Create a feature branch, commit changes incrementally, and never commit `.env` files or API secrets.
3. All prior work and external libraries used during Cosmo Hacks will be documented transparently here.

## License

Built for Cosmo Hacks 2026–2027. License to be finalized with the team.
