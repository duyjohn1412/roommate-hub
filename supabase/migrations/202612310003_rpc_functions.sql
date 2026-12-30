-- Roommate Hub (v2.0 Global-First) — Transactional Server-Side RPC Functions

create or replace function public.generate_invite_code()
returns text
language plpgsql
as $$
declare
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  result text := '';
  i integer;
begin
  for i in 1..8 loop
    result := result || substr(chars, floor(random() * length(chars) + 1)::int, 1);
  end loop;
  return result;
end;
$$;

-- 1. Create a room and attach creator as owner + default settings
create or replace function public.create_room_with_owner(
  p_name text,
  p_description text default null,
  p_default_currency char(3) default 'USD',
  p_timezone text default 'UTC'
)
returns public.rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_room public.rooms;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  loop
    v_code := public.generate_invite_code();
    exit when not exists (select 1 from public.rooms where invite_code = v_code);
  end loop;

  insert into public.rooms (name, description, owner_id, default_currency, timezone, invite_code)
  values (trim(p_name), nullif(trim(coalesce(p_description, '')), ''), v_uid, upper(p_default_currency), trim(p_timezone), v_code)
  returning * into v_room;

  insert into public.room_members (room_id, user_id, role, membership_status)
  values (v_room.id, v_uid, 'owner', 'active');

  insert into public.room_settings (room_id)
  values (v_room.id);

  insert into public.activity_logs (room_id, actor_id, event_type, entity_type, entity_id, summary)
  values (v_room.id, v_uid, 'room_created', 'room', v_room.id::text, 'Created room "' || v_room.name || '"');

  return v_room;
end;
$$;

-- 2. Join an active room by invite code
create or replace function public.join_room_by_code(p_invite_code text)
returns public.rooms
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room public.rooms;
  v_display_name text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_room
  from public.rooms
  where upper(invite_code) = upper(trim(p_invite_code));

  if v_room.id is null then
    raise exception 'Invite code not found';
  end if;

  insert into public.room_members (room_id, user_id, role, membership_status)
  values (v_room.id, v_uid, 'member', 'active')
  on conflict (room_id, user_id) do update
    set membership_status = 'active';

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

-- 3. Complete a chore ONLY after evidence photo is uploaded (no approval step required)
create or replace function public.complete_chore_with_evidence(
  p_assignment_id uuid,
  p_storage_path text
)
returns public.chore_assignments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_assignment public.chore_assignments;
  v_chore_title text;
  v_display_name text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if nullif(trim(coalesce(p_storage_path, '')), '') is null then
    raise exception 'A completion photo upload is required before marking this chore completed';
  end if;

  select * into v_assignment
  from public.chore_assignments
  where id = p_assignment_id
  for update;

  if v_assignment.id is null then
    raise exception 'Chore assignment not found';
  end if;

  if not public.is_active_room_member(v_assignment.room_id) then
    raise exception 'Access denied: not an active room member';
  end if;

  if v_assignment.assignee_id <> v_uid then
    raise exception 'Only the assigned roommate can complete this chore';
  end if;

  if v_assignment.status = 'completed' then
    raise exception 'This chore is already completed';
  end if;

  if split_part(p_storage_path, '/', 1) <> v_assignment.room_id::text then
    raise exception 'Evidence storage path must belong to this room';
  end if;

  insert into public.chore_evidence (assignment_id, room_id, uploaded_by, storage_path)
  values (v_assignment.id, v_assignment.room_id, v_uid, trim(p_storage_path));

  update public.chore_assignments
  set status = 'completed',
      completed_at = now(),
      updated_at = now()
  where id = v_assignment.id
  returning * into v_assignment;

  select title into v_chore_title from public.chores where id = v_assignment.chore_id;
  select display_name into v_display_name from public.profiles where id = v_uid;

  insert into public.activity_logs (room_id, actor_id, event_type, entity_type, entity_id, summary)
  values (
    v_assignment.room_id,
    v_uid,
    'chore_completed',
    'chore_assignment',
    v_assignment.id::text,
    coalesce(v_display_name, 'Roommate') || ' uploaded completion photo for "' || coalesce(v_chore_title, 'chore') || '"'
  );

  insert into public.notifications (room_id, recipient_id, type, title, body, payload)
  select
    v_assignment.room_id,
    rm.user_id,
    'chore_completed',
    'Chore completed',
    coalesce(v_display_name, 'Roommate') || ' uploaded completion evidence for "' || coalesce(v_chore_title, 'chore') || '".',
    jsonb_build_object('assignmentId', v_assignment.id, 'choreId', v_assignment.chore_id)
  from public.room_members rm
  where rm.room_id = v_assignment.room_id
    and rm.membership_status = 'active'
    and rm.user_id <> v_uid;

  return v_assignment;
end;
$$;

-- 4. Create an expense with server-validated exact minor-unit shares atomically
create or replace function public.create_expense_with_split(
  p_room_id uuid,
  p_title text,
  p_merchant text,
  p_transaction_date date,
  p_currency_code char(3),
  p_subtotal_minor bigint,
  p_tax_minor bigint,
  p_discount_minor bigint,
  p_total_minor bigint,
  p_split_method text,
  p_due_at timestamptz,
  p_paid_by uuid,
  p_receipt_storage_path text,
  p_needs_review boolean,
  p_items_json jsonb,
  p_participants_json jsonb
)
returns public.expenses
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_expense public.expenses;
  v_participant_count integer;
  v_shares_sum bigint;
  v_item jsonb;
  v_part jsonb;
  v_display_name text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if not public.is_active_room_member(p_room_id) then
    raise exception 'Access denied: not an active room member';
  end if;

  if p_total_minor is null or p_total_minor <= 0 then
    raise exception 'Expense total must be a positive integer in minor units';
  end if;

  select count(*), coalesce(sum((elem ->> 'share_minor')::bigint), 0)
  into v_participant_count, v_shares_sum
  from jsonb_array_elements(coalesce(p_participants_json, '[]'::jsonb)) elem;

  if v_participant_count = 0 then
    raise exception 'At least one participant must be selected';
  end if;

  if v_shares_sum <> p_total_minor then
    raise exception 'Participant shares (%) must equal expense total (%)', v_shares_sum, p_total_minor;
  end if;

  insert into public.expenses (
    room_id, title, merchant, transaction_date, created_by, paid_by,
    currency_code, subtotal_minor, tax_minor, discount_minor, total_minor,
    split_method, due_at, receipt_storage_path, needs_review
  )
  values (
    p_room_id,
    trim(p_title),
    nullif(trim(coalesce(p_merchant, '')), ''),
    p_transaction_date,
    v_uid,
    coalesce(p_paid_by, v_uid),
    upper(p_currency_code),
    p_subtotal_minor,
    p_tax_minor,
    p_discount_minor,
    p_total_minor,
    p_split_method,
    p_due_at,
    nullif(trim(coalesce(p_receipt_storage_path, '')), ''),
    coalesce(p_needs_review, false)
  )
  returning * into v_expense;

  for v_item in select * from jsonb_array_elements(coalesce(p_items_json, '[]'::jsonb)) loop
    insert into public.expense_items (expense_id, room_id, name, quantity, unit_price_minor, line_total_minor)
    values (
      v_expense.id,
      p_room_id,
      trim(v_item ->> 'name'),
      coalesce((v_item ->> 'quantity')::numeric, 1),
      coalesce((v_item ->> 'unit_price_minor')::bigint, 0),
      coalesce((v_item ->> 'line_total_minor')::bigint, 0)
    );
  end loop;

  for v_part in select * from jsonb_array_elements(p_participants_json) loop
    insert into public.expense_participants (expense_id, room_id, user_id, share_minor, payment_status)
    values (
      v_expense.id,
      p_room_id,
      (v_part ->> 'user_id')::uuid,
      (v_part ->> 'share_minor')::bigint,
      case when (v_part ->> 'user_id')::uuid = v_expense.paid_by then 'paid' else 'unpaid' end
    );
  end loop;

  select display_name into v_display_name from public.profiles where id = v_uid;

  insert into public.activity_logs (room_id, actor_id, event_type, entity_type, entity_id, summary)
  values (
    p_room_id,
    v_uid,
    'expense_created',
    'expense',
    v_expense.id::text,
    coalesce(v_display_name, 'Roommate') || ' added expense "' || v_expense.title || '" (' || v_expense.currency_code || ')'
  );

  insert into public.notifications (room_id, recipient_id, type, title, body, payload)
  select
    p_room_id,
    ep.user_id,
    'expense_created',
    'New shared expense',
    'A new shared expense "' || v_expense.title || '" requires your contribution.',
    jsonb_build_object('expenseId', v_expense.id, 'currencyCode', v_expense.currency_code, 'shareMinor', ep.share_minor)
  from public.expense_participants ep
  where ep.expense_id = v_expense.id
    and ep.user_id <> v_uid;

  return v_expense;
end;
$$;

-- 5. Manual payment status update with audit trail
create or replace function public.update_payment_status(
  p_participant_id uuid,
  p_new_status text,
  p_action text default 'marked_paid',
  p_note text default null
)
returns public.expense_participants
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_part public.expense_participants;
  v_expense public.expenses;
  v_display_name text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  if p_new_status not in ('unpaid', 'paid') then
    raise exception 'Invalid payment status';
  end if;

  select * into v_part
  from public.expense_participants
  where id = p_participant_id
  for update;

  if v_part.id is null then
    raise exception 'Expense participant not found';
  end if;

  select * into v_expense from public.expenses where id = v_part.expense_id;

  if not public.is_active_room_member(v_part.room_id) then
    raise exception 'Access denied: not an active room member';
  end if;

  if v_part.user_id <> v_uid and v_expense.created_by <> v_uid and v_expense.paid_by <> v_uid then
    raise exception 'Only the participant or expense payer/creator can update payment status';
  end if;

  update public.expense_participants
  set payment_status = p_new_status,
      updated_at = now()
  where id = v_part.id
  returning * into v_part;

  insert into public.payment_confirmations (participant_id, room_id, actor_id, action, note)
  values (v_part.id, v_part.room_id, v_uid, p_action, nullif(trim(coalesce(p_note, '')), ''));

  select display_name into v_display_name from public.profiles where id = v_uid;

  insert into public.activity_logs (room_id, actor_id, event_type, entity_type, entity_id, summary)
  values (
    v_part.room_id,
    v_uid,
    'payment_status_updated',
    'expense',
    v_part.expense_id::text,
    coalesce(v_display_name, 'Roommate') || ' marked payment as ' || upper(p_new_status) || ' for "' || v_expense.title || '"'
  );

  return v_part;
end;
$$;
