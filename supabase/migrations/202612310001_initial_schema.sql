-- Roommate Hub (v2.0 Global-First) — Initial Database Schema
-- 13 core room-scoped tables with ISO 4217 multi-currency minor-unit integer math

create extension if not exists "pgcrypto";

-- 1. profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) > 0),
  avatar_url text,
  locale text not null default 'en-US',
  origin_label text,
  created_at timestamptz not null default now()
);

-- Automatically provision a profile when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name, locale)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(coalesce(new.email, 'Student'), '@', 1)),
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'locale'), ''), 'en-US')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. rooms
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 2 and 80),
  description text,
  owner_id uuid not null references public.profiles (id),
  default_currency char(3) not null default 'USD' check (default_currency ~ '^[A-Z]{3}$'),
  timezone text not null default 'UTC',
  invite_code text not null unique check (char_length(trim(invite_code)) between 6 and 16),
  house_rules jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- 3. room_members
create table if not exists public.room_members (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  membership_status text not null default 'active' check (membership_status in ('active', 'left')),
  personal_status text not null default 'available' check (personal_status in ('available', 'studying', 'sleeping', 'away', 'do_not_disturb')),
  unique (room_id, user_id)
);

-- 4. room_settings
create table if not exists public.room_settings (
  room_id uuid primary key references public.rooms (id) on delete cascade,
  default_due_hours integer not null default 48 check (default_due_hours between 1 and 720),
  reminder_cooldown_hours integer not null default 24 check (reminder_cooldown_hours between 1 and 168),
  max_reminders_per_participant integer not null default 3 check (max_reminders_per_participant between 1 and 10),
  chore_due_soon_hours integer not null default 6 check (chore_due_soon_hours between 1 and 72),
  default_chore_mode text not null default 'manual' check (default_chore_mode in ('manual', 'rotation', 'recurring')),
  updated_at timestamptz not null default now()
);

-- 5. chores
create table if not exists public.chores (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 120),
  description text,
  assignment_mode text not null default 'manual' check (assignment_mode in ('manual', 'rotation', 'recurring')),
  recurrence_rule text,
  checklist jsonb not null default '[]'::jsonb,
  completion_instructions text,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now()
);

-- 6. chore_assignments
create table if not exists public.chore_assignments (
  id uuid primary key default gen_random_uuid(),
  chore_id uuid not null references public.chores (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  assignee_id uuid not null references public.profiles (id),
  due_at timestamptz not null,
  status text not null default 'assigned' check (status in ('assigned', 'in_progress', 'completed', 'overdue')),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. chore_evidence (photo upload required for completion — no roommate approval)
create table if not exists public.chore_evidence (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.chore_assignments (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  uploaded_by uuid not null references public.profiles (id),
  storage_path text not null check (char_length(trim(storage_path)) > 0),
  uploaded_at timestamptz not null default now()
);

-- 8. expenses (integer minor-unit amounts per ISO 4217 currency)
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 2 and 120),
  merchant text,
  transaction_date date,
  created_by uuid not null references public.profiles (id),
  paid_by uuid not null references public.profiles (id),
  currency_code char(3) not null check (currency_code ~ '^[A-Z]{3}$'),
  subtotal_minor bigint check (subtotal_minor is null or subtotal_minor >= 0),
  tax_minor bigint check (tax_minor is null or tax_minor >= 0),
  discount_minor bigint check (discount_minor is null or discount_minor >= 0),
  total_minor bigint not null check (total_minor > 0),
  split_method text not null default 'equal' check (split_method in ('equal', 'custom', 'percentage', 'item_based')),
  due_at timestamptz not null,
  receipt_storage_path text,
  needs_review boolean not null default false,
  created_at timestamptz not null default now()
);

-- 9. expense_items
create table if not exists public.expense_items (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  quantity numeric(10, 3) not null default 1 check (quantity > 0),
  unit_price_minor bigint not null check (unit_price_minor >= 0),
  line_total_minor bigint not null check (line_total_minor >= 0)
);

-- 10. expense_participants
create table if not exists public.expense_participants (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id),
  share_minor bigint not null check (share_minor >= 0),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid', 'paid')),
  updated_at timestamptz not null default now(),
  unique (expense_id, user_id)
);

-- 11. payment_confirmations (audit trail for manual self-reported payments)
create table if not exists public.payment_confirmations (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.expense_participants (id) on delete cascade,
  room_id uuid not null references public.rooms (id) on delete cascade,
  actor_id uuid not null references public.profiles (id),
  action text not null check (action in ('marked_paid', 'marked_unpaid', 'creator_confirmed', 'reported_mistake')),
  note text,
  created_at timestamptz not null default now()
);

-- 12. notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  type text not null check (type in ('chore_assigned', 'chore_due_soon', 'chore_completed', 'expense_created', 'payment_overdue', 'member_joined')),
  title text not null,
  body text not null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

-- 13. activity_logs
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  actor_id uuid not null references public.profiles (id),
  event_type text not null,
  entity_type text not null,
  entity_id text not null,
  summary text not null,
  created_at timestamptz not null default now()
);

-- Helpful indexes for room queries and reminder cron jobs
create index if not exists idx_room_members_user on public.room_members (user_id, membership_status);
create index if not exists idx_chore_assignments_room_status on public.chore_assignments (room_id, status, due_at);
create index if not exists idx_expenses_room_due on public.expenses (room_id, due_at);
create index if not exists idx_expense_participants_unpaid on public.expense_participants (expense_id, payment_status);
create index if not exists idx_notifications_recipient on public.notifications (recipient_id, read_at, created_at desc);
create index if not exists idx_activity_logs_room on public.activity_logs (room_id, created_at desc);
