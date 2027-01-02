# Firebase Setup Guide — Roommate Hub (v2.0 Global-First)

> **Migration Note:** Roommate Hub **no longer uses Supabase**. The backend has been fully migrated to **Firebase** (**Firebase Authentication**, **Cloud Firestore**, and **Firebase Storage**).

## Live Project Info
- **Firebase Project ID:** `roommate-hub-cosmo-2027`
- **Database Region:** `nam5` (US Multi-region)
- **Authentication:** Email / Password
- **Security Rules:** `firestore.rules` (authored via strict room-member isolation) & `storage.rules`

## Firestore Data Model
- `profiles/{userId}` — basic user display names, locale, avatars
- `inviteCodes/{code}` — single-doc lookup mapping invite codes to `roomId` (`list` disabled)
- `rooms/{roomId}` — room metadata, `ownerId`, `memberIds[]`, `defaultCurrency`, `timezone`, `houseRules`, `settings`
  - `members/{userId}` — role, `membershipStatus`, `personalStatus`
  - `chores/{choreId}` — task definition, `assignmentMode` (`manual` | `rotation` | `recurring`), checklist
  - `choreAssignments/{assignmentId}` — assignee, due date, status, `evidence[]` (photo required for completion)
  - `expenses/{expenseId}` — multi-currency integer minor-unit totals, items, participants, `confirmations[]` audit trail
  - `notifications/{notificationId}` — recipient-scoped alerts (`chore_assigned`, `chore_due_soon`, `chore_completed`, `expense_created`, `payment_overdue`, `member_joined`)
  - `activityLogs/{logId}` — append-only room event timeline

## Zero-Setup Default (Teammates & Judges)
The 6 public Firebase Web App identifiers for `roommate-hub-cosmo-2027` are bundled as defaults in `src/lib/config.ts`. Anyone who clones the repo and runs `npm install && npx expo start` can immediately sign up, sign in, and sync rooms live with Cloud Firestore without creating a `.env` file. Security is enforced by Firebase Authentication and `firestore.rules`.

## Local Override (Optional `.env`)
To point the app at a different Firebase project, copy `.env.example` to `.env` and fill in your Firebase Web App SDK config:

```bash
npx -y firebase-tools@latest apps:sdkconfig WEB <APP_ID> --project roommate-hub-cosmo-2027
```

```env
EXPO_PUBLIC_FIREBASE_API_KEY=...
EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN=...
EXPO_PUBLIC_FIREBASE_PROJECT_ID=roommate-hub-cosmo-2027
EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET=...
EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
EXPO_PUBLIC_FIREBASE_APP_ID=...
EXPO_PUBLIC_FIREBASE_DATABASE_ID=
EXPO_PUBLIC_RECEIPT_API_URL=
```

> `.env` is strictly gitignored. Never commit credentials or private API keys.

## Optional Gemini Receipt Extraction Endpoint
To connect real server-side Gemini multimodal receipt scanning (`gemini-helium`), host a small HTTPS endpoint accepting `{ roomId, storagePath, imageBase64, mimeType }` with `GEMINI_API_KEY` stored securely on the server, and set `EXPO_PUBLIC_RECEIPT_API_URL` in `.env`. Without it, the app still provides the complete manual review & editing flow and Demo Mode presets.

## Deploying Rules & Indexes
```bash
npx -y firebase-tools@latest deploy --only firestore --project roommate-hub-cosmo-2027
```
