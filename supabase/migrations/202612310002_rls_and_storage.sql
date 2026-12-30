-- Roommate Hub (v2.0 Global-First) — Row Level Security & Private Storage Policies

-- Helper: returns true only if the current user is an active member of target_room_id
create or replace function public.is_active_room_member(target_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.room_members rm
    where rm.room_id = target_room_id
      and rm.user_id = auth.uid()
      and rm.membership_status = 'active'
  );
$$;

-- Helper: returns true only if the current user is an active owner of target_room_id
create or replace function public.is_room_owner(target_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.room_members rm
    where rm.room_id = target_room_id
      and rm.user_id = auth.uid()
      and rm.membership_status = 'active'
      and rm.role = 'owner'
  );
$$;

-- Enable RLS on all 13 tables
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.room_settings enable row level security;
alter table public.chores enable row level security;
alter table public.chore_assignments enable row level security;
alter table public.chore_evidence enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_items enable row level security;
alter table public.expense_participants enable row level security;
alter table public.payment_confirmations enable row level security;
alter table public.notifications enable row level security;
alter table public.activity_logs enable row level security;

-- 1. profiles: read self or roommates sharing an active room; update self
create policy "profiles_select_self_or_roommates"
  on public.profiles for select
  using (
    id = auth.uid()
    or exists (
      select 1
      from public.room_members me
      join public.room_members other on other.room_id = me.room_id
      where me.user_id = auth.uid()
        and me.membership_status = 'active'
        and other.user_id = profiles.id
        and other.membership_status = 'active'
    )
  );

create policy "profiles_update_self"
  on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid());

-- 2. rooms: active members can read; owners can update
create policy "rooms_select_member"
  on public.rooms for select
  using (public.is_active_room_member(id));

create policy "rooms_update_owner"
  on public.rooms for update
  using (public.is_room_owner(id))
  with check (public.is_room_owner(id));

-- 3. room_members: active members can view roster; user can update their own personal_status
create policy "room_members_select_member"
  on public.room_members for select
  using (public.is_active_room_member(room_id));

create policy "room_members_update_self_status"
  on public.room_members for update
  using (user_id = auth.uid() and public.is_active_room_member(room_id))
  with check (user_id = auth.uid());

-- 4. room_settings
create policy "room_settings_select_member"
  on public.room_settings for select
  using (public.is_active_room_member(room_id));

create policy "room_settings_update_owner"
  on public.room_settings for update
  using (public.is_room_owner(room_id))
  with check (public.is_room_owner(room_id));

-- 5. chores
create policy "chores_select_member"
  on public.chores for select
  using (public.is_active_room_member(room_id));

create policy "chores_insert_member"
  on public.chores for insert
  with check (public.is_active_room_member(room_id) and created_by = auth.uid());

create policy "chores_update_member"
  on public.chores for update
  using (public.is_active_room_member(room_id));

-- 6. chore_assignments
create policy "chore_assignments_select_member"
  on public.chore_assignments for select
  using (public.is_active_room_member(room_id));

create policy "chore_assignments_insert_member"
  on public.chore_assignments for insert
  with check (public.is_active_room_member(room_id));

create policy "chore_assignments_update_assignee_or_owner"
  on public.chore_assignments for update
  using (
    public.is_active_room_member(room_id)
    and (assignee_id = auth.uid() or public.is_room_owner(room_id))
  );

-- 7. chore_evidence (insert strictly via RPC complete_chore_with_evidence or active uploader)
create policy "chore_evidence_select_member"
  on public.chore_evidence for select
  using (public.is_active_room_member(room_id));

-- 8. expenses (insert strictly via transactional RPC create_expense_with_split)
create policy "expenses_select_member"
  on public.expenses for select
  using (public.is_active_room_member(room_id));

-- 9. expense_items
create policy "expense_items_select_member"
  on public.expense_items for select
  using (public.is_active_room_member(room_id));

-- 10. expense_participants
create policy "expense_participants_select_member"
  on public.expense_participants for select
  using (public.is_active_room_member(room_id));

-- 11. payment_confirmations
create policy "payment_confirmations_select_member"
  on public.payment_confirmations for select
  using (public.is_active_room_member(room_id));

-- 12. notifications: recipients see only their own notifications inside active rooms
create policy "notifications_select_recipient"
  on public.notifications for select
  using (recipient_id = auth.uid() and public.is_active_room_member(room_id));

create policy "notifications_update_read_recipient"
  on public.notifications for update
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

-- 13. activity_logs
create policy "activity_logs_select_member"
  on public.activity_logs for select
  using (public.is_active_room_member(room_id));

-- Private Storage Buckets: receipts & chore-evidence
-- Folder path convention: <room_id>/<entity_id>/<filename>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('receipts', 'receipts', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
  ('chore-evidence', 'chore-evidence', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy "private_room_files_select"
  on storage.objects for select
  using (
    bucket_id in ('receipts', 'chore-evidence')
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and public.is_active_room_member(((storage.foldername(name))[1])::uuid)
  );

create policy "private_room_files_insert"
  on storage.objects for insert
  with check (
    bucket_id in ('receipts', 'chore-evidence')
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and public.is_active_room_member(((storage.foldername(name))[1])::uuid)
  );
