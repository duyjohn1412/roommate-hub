# Setting Up Live Supabase + Gemini (Optional)

Roommate Hub ships with a complete **Interactive Demo Mode** pre-loaded with 4 international roommates (*Alex, Mia, Kenji, An*) so you can run and demo every workflow immediately in **Expo Go** with zero cloud setup.

When you are ready to connect a live backend and real Gemini receipt extraction, follow these steps:

## 1. Create a Supabase Project
1. Go to [supabase.com](https://supabase.com/) and create a new project.
2. In **SQL Editor**, run the three migration files **in order**:
   - `supabase/migrations/202612310001_initial_schema.sql` (13 tables + profile trigger + indexes)
   - `supabase/migrations/202612310002_rls_and_storage.sql` (strict room-scoped RLS + private buckets `receipts` & `chore-evidence`)
   - `supabase/migrations/202612310003_rpc_functions.sql` (atomic RPCs for rooms, photo-based chore completion, split creation, payment audit trail)

## 2. Configure Mobile `.env`
Copy `.env.example` to `.env` and fill in your project keys from **Project Settings → API**:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_PUBLIC_KEY
```

Restart Expo (`npx expo start -c`). The app will automatically detect the credentials and unlock live **Sign Up / Sign In** alongside Demo Mode.

> Never put `GEMINI_API_KEY` or `SUPABASE_SERVICE_ROLE_KEY` in the mobile `.env` file.

## 3. Deploy Edge Functions & Set Gemini Secret
Install the Supabase CLI (`npm i -g supabase`) and run:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF

# Store secrets strictly server-side
supabase secrets set GEMINI_API_KEY=YOUR_GEMINI_API_KEY
supabase secrets set REMINDER_CRON_SECRET=YOUR_RANDOM_SECRET

# Deploy both functions
supabase functions deploy extract-receipt
supabase functions deploy send-payment-reminders
```

## 4. Schedule Automated Payment Reminders (pg_cron)
In Supabase SQL Editor, enable `pg_cron` and `pg_net`, then schedule an hourly call to `send-payment-reminders` with your `x-cron-secret` header:

```sql
select cron.schedule(
  'roommate-hub-payment-reminders',
  '0 * * * *',
  $$
  select net.http_post(
    url := 'https://YOUR_PROJECT.supabase.co/functions/v1/send-payment-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', 'YOUR_RANDOM_SECRET'
    ),
    body := '{}'::jsonb
  );
  $$
);
```

---

### Hướng dẫn tóm tắt bằng tiếng Việt
1. Tạo project trên Supabase → vào **SQL Editor** chạy lần lượt 3 file trong `supabase/migrations/`.
2. Copy `.env.example` thành `.env`, điền `EXPO_PUBLIC_SUPABASE_URL` và `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
3. Chạy `supabase secrets set GEMINI_API_KEY=...` và `supabase functions deploy extract-receipt send-payment-reminders` để bật quét hóa đơn Gemini thật và cron nhắc nợ tự động.
4. Khi chưa cấu hình `.env`, ứng dụng vẫn chạy mượt toàn bộ luồng bằng **Interactive Demo Mode** ngay trên Expo Go!
