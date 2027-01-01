-- Roommate Hub (v2.0) — 3-Step Onboarding, Room Capacity & Secure Hashed Invitations

-- 1. Extend profiles with non-sensitive onboarding attributes (NO nationality, gender, phone, or exact DOB)
alter table public.profiles
  add column if not exists age_range text check (age_range in ('Under 18', '18–20', '21–24', '25–29', '30+')),
  add column if not exists residence_country text,
  add column if not exists preferred_language text not null default 'English',
  add column if not exists onboarding_completed boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

-- 2. Extend rooms with member capacity (2..20) and updated_at
alter table public.rooms
  add column if not exists max_members integer not null default 4 check (max_members between 2 and 20),
  add column if not exists updated_at timestamptz not null default now();

-- 3. Secure room_invitations table storing SHA-256 hashes (not raw secrets)
create table if not exists public.room_invitations (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  invitation_code_hash text not null unique,
  created_by uuid not null references public.profiles (id),
  expires_at timestamptz not null default (now() + interval '7 days'),
  revoked_at timestamptz,
  max_uses integer not null default 20 check (max_uses between 1 and 100),
  use_count integer not null default 0 check (use_count >= 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_room_invitations_room on public.room_invitations (room_id, revoked_at, expires_at);

alter table public.room_invitations enable row level security;

create policy "room_invitations_select_member"
  on public.room_invitations for select
  using (public.is_active_room_member(room_id));

create policy "room_invitations_manage_owner"
  on public.room_invitations for all
  using (public.is_room_owner(room_id))
  with check (public.is_room_owner(room_id));

-- Backfill hashed invitation records for any existing rooms
insert into public.room_invitations (room_id, invitation_code_hash, created_by, max_uses)
select
  r.id,
  encode(digest(upper(trim(r.invite_code)), 'sha256'), 'hex'),
  r.owner_id,
  r.max_members
from public.rooms r
where not exists (
  select 1 from public.room_invitations ri where ri.room_id = r.id and ri.revoked_at is null
)
on conflict (invitation_code_hash) do nothing;

-- 4. Save Step 1 onboarding profile securely
create or replace function public.upsert_onboarding_profile(
  p_full_name text,
  p_age_range text,
  p_residence_country text default null,
  p_preferred_language text default 'English'
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if nullif(trim(coalesce(p_full_name, '')), '') is null then
    raise exception 'Full name is required';
  end if;

  if p_age_range not in ('Under 18', '18–20', '21–24', '25–29', '30+') then
    raise exception 'Valid age range is required';
  end if;

  insert into public.profiles (id, display_name, age_range, residence_country, preferred_language, updated_at)
  values (
    v_uid,
    trim(p_full_name),
    p_age_range,
    nullif(trim(coalesce(p_residence_country, '')), ''),
    coalesce(nullif(trim(coalesce(p_preferred_language, '')), ''), 'English'),
    now()
  )
  on conflict (id) do update
    set display_name = excluded.display_name,
        age_range = excluded.age_range,
        residence_country = excluded.residence_country,
        preferred_language = excluded.preferred_language,
        updated_at = now()
  returning * into v_profile;

  return v_profile;
end;
$$;

-- 5. Atomic room creation with max_members and hashed invitation record
create or replace function public.create_room_with_owner(
  p_name text,
  p_description text default null,
  p_default_currency char(3) default 'USD',
  p_timezone text default 'UTC',
  p_max_members integer default 4
)
returns public.rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_hash text;
  v_room public.rooms;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if p_max_members < 2 or p_max_members > 20 then
    raise exception 'Room capacity must be between 2 and 20 members';
  end if;

  loop
    v_code := public.generate_invite_code();
    v_hash := encode(digest(v_code, 'sha256'), 'hex');
    exit when not exists (select 1 from public.rooms where invite_code = v_code)
      and not exists (select 1 from public.room_invitations where invitation_code_hash = v_hash);
  end loop;

  insert into public.rooms (name, description, owner_id, default_currency, timezone, invite_code, max_members, updated_at)
  values (
    trim(p_name),
    nullif(trim(coalesce(p_description, '')), ''),
    v_uid,
    upper(p_default_currency),
    trim(p_timezone),
    v_code,
    p_max_members,
    now()
  )
  returning * into v_room;

  insert into public.room_members (room_id, user_id, role, membership_status)
  values (v_room.id, v_uid, 'owner', 'active');

  insert into public.room_settings (room_id)
  values (v_room.id);

  insert into public.room_invitations (room_id, invitation_code_hash, created_by, max_uses)
  values (v_room.id, v_hash, v_uid, p_max_members);

  insert into public.activity_logs (room_id, actor_id, event_type, entity_type, entity_id, summary)
  values (v_room.id, v_uid, 'room_created', 'room', v_room.id::text, 'Created room "' || v_room.name || '"');

  return v_room;
end;
$$;

-- 6. Atomic, capacity-checked & hash-validated join_room_by_code
create or replace function public.join_room_by_code(p_invite_code text)
returns public.rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_normalized text := upper(trim(coalesce(p_invite_code, '')));
  v_hash text;
  v_inv public.room_invitations;
  v_room public.rooms;
  v_active_count integer;
  v_already_active boolean;
  v_display_name text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if v_normalized = '' then
    raise exception 'Invalid invitation code or link';
  end if;

  v_hash := encode(digest(v_normalized, 'sha256'), 'hex');

  select * into v_inv
  from public.room_invitations
  where invitation_code_hash = v_hash
  for update;

  if v_inv.id is null then
    -- Fallback check against rooms.invite_code if invitation row wasn't created yet
    select * into v_room
    from public.rooms
    where upper(invite_code) = v_normalized
    for update;

    if v_room.id is null then
      raise exception 'Invalid invitation code';
    end if;
  else
    if v_inv.revoked_at is not null then
      raise exception 'This invitation has been revoked';
    end if;
    if v_inv.expires_at <= now() then
      raise exception 'This invitation has expired';
    end if;

    select * into v_room
    from public.rooms
    where id = v_inv.room_id
    for update;
  end if;

  select exists (
    select 1 from public.room_members
    where room_id = v_room.id and user_id = v_uid and membership_status = 'active'
  ) into v_already_active;

  if v_already_active then
    raise exception 'You are already a member of this room';
  end if;

  select count(*) into v_active_count
  from public.room_members
  where room_id = v_room.id and membership_status = 'active';

  if v_active_count >= v_room.max_members then
    raise exception 'This room is already full';
  end if;

  if v_inv.id is not null and v_inv.use_count >= v_inv.max_uses then
    raise exception 'This invitation has reached its usage limit';
  end if;

  insert into public.room_members (room_id, user_id, role, membership_status)
  values (v_room.id, v_uid, 'member', 'active')
  on conflict (room_id, user_id) do update
    set membership_status = 'active',
        joined_at = now();

  if v_inv.id is not null then
    update public.room_invitations
    set use_count = use_count + 1
    where id = v_inv.id;
  end if;

  select display_name into v_display_name from public.profiles where id = v_uid;

  insert into public.activity_logs (room_id, actor_id, event_type, entity_type, entity_id, summary)
  values (v_room.id, v_uid, 'member_joined', 'room', v_room.id::text, coalesce(v_display_name, 'A student') || ' joined the room');

  insert into public.notifications (room_id, recipient_id, type, title, body, payload)
  select
    v_room.id,
    rm.user_id,
    'member_joined',
    'New roommate joined',
    coalesce(v_display_name, 'A new member') || ' joined ' || v_room.name || '.',
    jsonb_build_object('roomId', v_room.id, 'memberUserId', v_uid)
  from public.room_members rm
  where rm.room_id = v_room.id
    and rm.membership_status = 'active'
    and rm.user_id <> v_uid;

  return v_room;
end;
$$;

-- 7. Mark onboarding completed only if the user is an active room member
create or replace function public.complete_user_onboarding()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_has_room boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select exists (
    select 1 from public.room_members
    where user_id = v_uid and membership_status = 'active'
  ) into v_has_room;

  if not v_has_room then
    raise exception 'Create or join a room before completing onboarding';
  end if;

  update public.profiles
  set onboarding_completed = true,
      updated_at = now()
  where id = v_uid;

  return true;
end;
$$;
