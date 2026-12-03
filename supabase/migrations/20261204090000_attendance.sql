-- Attendance (émargement), part A: rotating QR code shown by the trainer,
-- scanned by the learner; the trainer can attest a learner as a last resort.
--
-- The database decides everything (right cours, right moment, valid QR):
-- the apps only display. Records are written ONLY through the functions below
-- (no insert / update / delete policy) and keep how they were obtained.
--
-- TODO: valider avec un OPCO la valeur probante de chaque méthode
-- (qr, qr_geo, email_link, trainer_attested) selon les financeurs.

-- Beta: turn the attendance module on for the accounts that exist today
-- (same as planning in 20261202190000). propagate_enabled_modules copies it.
update public.billing_accounts
   set enabled_modules = array_append(enabled_modules, 'attendance')
 where not ('attendance' = any (enabled_modules));

create type public.attendance_method as enum ('qr', 'qr_geo', 'email_link', 'trainer_attested');

-- ---------------------------------------------------------------------------
-- attendance_records: one per learner and per cours (a full day = 2 cours).
-- ---------------------------------------------------------------------------
create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  session_id uuid not null,
  -- The learner's membership.
  membership_id uuid not null,
  method public.attendance_method not null,
  recorded_at timestamptz not null default now(),
  -- Who attested (trainer_attested), null for the learner's own scan.
  recorded_by_membership_id uuid,
  reason text check (reason is null or char_length(reason) between 3 and 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, membership_id),
  check (method <> 'trainer_attested' or (reason is not null and recorded_by_membership_id is not null)),
  -- Evidence: a cours or a member with attendance cannot be deleted silently.
  foreign key (session_id, organization_id)
    references public.sessions (id, organization_id) on delete restrict,
  foreign key (membership_id, organization_id)
    references public.memberships (id, organization_id) on delete restrict,
  foreign key (recorded_by_membership_id, organization_id)
    references public.memberships (id, organization_id) on delete restrict
);

create index attendance_records_organization_id_idx on public.attendance_records (organization_id);
create index attendance_records_membership_id_idx on public.attendance_records (membership_id);
create index attendance_records_recorded_by_idx on public.attendance_records (recorded_by_membership_id);
-- (session_id, ...) is covered by the unique constraint above.

alter table public.attendance_records enable row level security;

-- Read: the attendance team, the trainer of the cours, the learner for their own.
create policy attendance_records_select on public.attendance_records
  for select to authenticated
  using (
    organization_id in (select private.org_ids_with_permission('attendance', 'read'))
    or (
      organization_id in (select private.member_org_ids_with_module('attendance'))
      and (
        membership_id in (select private.user_active_membership_ids())
        or session_id in (
          select s.id from public.sessions s
           where s.trainer_membership_id in (select private.user_active_membership_ids())
        )
      )
    )
  );

-- Second factor (same rule as every table; see 20261203100000_mfa_optional).
create policy attendance_records_require_aal2_select on public.attendance_records
  as restrictive for select to authenticated using ((select private.is_aal2()));
create policy attendance_records_require_aal2_insert on public.attendance_records
  as restrictive for insert to authenticated with check ((select private.is_aal2()));
create policy attendance_records_require_aal2_update on public.attendance_records
  as restrictive for update to authenticated
  using ((select private.is_aal2())) with check ((select private.is_aal2()));
create policy attendance_records_require_aal2_delete on public.attendance_records
  as restrictive for delete to authenticated using ((select private.is_aal2()));

revoke insert, update, delete on public.attendance_records from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Per-cours secret used to sign the rotating QR codes. Never leaves the base.
-- ---------------------------------------------------------------------------
create table private.attendance_qr_secrets (
  session_id uuid primary key references public.sessions (id) on delete cascade,
  secret bytea not null default extensions.gen_random_bytes(32),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table private.attendance_qr_secrets enable row level security;
revoke all on private.attendance_qr_secrets from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Rules
-- ---------------------------------------------------------------------------

-- A QR code changes every 15 seconds; the previous one is still accepted
-- (time to scan and send).
create function private.attendance_qr_step(p_at timestamptz)
returns bigint
language sql
immutable
set search_path = ''
as $$
  select floor(extract(epoch from p_at) / 15)::bigint;
$$;

-- Scans are accepted during the first 15 minutes of each cours.
create function private.attendance_window(p_starts_at timestamptz)
returns tstzrange
language sql
immutable
set search_path = ''
as $$
  select tstzrange(p_starts_at, p_starts_at + interval '15 minutes', '[)');
$$;

create function private.attendance_signature(p_session_id uuid, p_step bigint, p_secret bytea)
returns text
language sql
immutable
set search_path = ''
as $$
  select left(
    translate(
      encode(extensions.hmac(convert_to(p_session_id::text || ':' || p_step::text, 'UTF8'), p_secret, 'sha256'), 'base64'),
      '+/=', '-_'
    ),
    22
  );
$$;

-- Can the current user run the attendance of this cours? The trainer of the
-- cours, or a member allowed to update attendance. Module must be on.
create function private.can_run_attendance(p_session_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.sessions s
     where s.id = p_session_id
       and s.organization_id in (select private.member_org_ids_with_module('attendance'))
       and (
         s.trainer_membership_id in (select private.user_active_membership_ids())
         or s.organization_id in (select private.org_ids_with_permission('attendance', 'update'))
       )
  );
$$;

-- ---------------------------------------------------------------------------
-- Cours whose attendance the user can run, in a range (trainer: their own).
-- ---------------------------------------------------------------------------
create function public.attendance_sessions(p_org uuid, p_from timestamptz, p_to timestamptz)
returns table (
  id uuid,
  starts_at timestamptz,
  ends_at timestamptz,
  status public.session_status,
  cohort_name text,
  module_name text,
  room_name text,
  trainer_name text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not (select private.is_aal2()) then
    raise exception 'mfa_required' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '7 days' then
    raise exception 'invalid_range' using errcode = '22023';
  end if;

  return query
  select s.id, s.starts_at, s.ends_at, s.status, c.name, tm.name, r.name,
         nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), '')
    from public.sessions s
    join public.cohorts c on c.id = s.cohort_id
    left join public.training_modules tm on tm.id = s.module_id
    left join public.rooms r on r.id = s.room_id
    left join public.memberships tr on tr.id = s.trainer_membership_id
    left join public.profiles p on p.id = tr.user_id
   where s.organization_id = p_org
     and s.starts_at < p_to
     and s.ends_at > p_from
     and private.can_run_attendance(s.id)
   order by s.starts_at
   limit 200;
end;
$$;

-- ---------------------------------------------------------------------------
-- Current QR code of a cours (trainer screen). token is null outside the
-- window; the screen then explains why with window_* and server_now.
-- ---------------------------------------------------------------------------
create function public.attendance_qr(p_session_id uuid)
returns table (
  token text,
  token_expires_at timestamptz,
  window_opens_at timestamptz,
  window_closes_at timestamptz,
  server_now timestamptz
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_session public.sessions;
  v_window tstzrange;
  v_secret bytea;
  v_step bigint;
  v_now timestamptz := clock_timestamp();
begin
  if not (select private.is_aal2()) then
    raise exception 'mfa_required' using errcode = '42501';
  end if;
  if not private.can_run_attendance(p_session_id) then
    raise exception 'attendance_forbidden' using errcode = '42501';
  end if;

  select * into v_session from public.sessions s where s.id = p_session_id;
  v_window := private.attendance_window(v_session.starts_at);

  if v_session.status <> 'planned' or not (v_window @> v_now) then
    return query select null::text, null::timestamptz, lower(v_window), upper(v_window), v_now;
    return;
  end if;

  insert into private.attendance_qr_secrets (session_id) values (p_session_id)
  on conflict (session_id) do nothing;
  select q.secret into v_secret from private.attendance_qr_secrets q where q.session_id = p_session_id;

  v_step := private.attendance_qr_step(v_now);
  return query select
    'k1.' || p_session_id::text || '.' || v_step::text || '.'
      || private.attendance_signature(p_session_id, v_step, v_secret),
    to_timestamp((v_step + 1) * 15),
    lower(v_window),
    upper(v_window),
    v_now;
end;
$$;

-- ---------------------------------------------------------------------------
-- The learner scans a QR code. Errors (message = key for the apps):
--   attendance_invalid_token, attendance_expired_token, attendance_not_enrolled,
--   attendance_window_closed, attendance_cancelled.
-- ---------------------------------------------------------------------------
create function public.attendance_scan(p_token text)
returns table (session_id uuid, recorded_at timestamptz, already_recorded boolean)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_parts text[];
  v_session public.sessions;
  v_step bigint;
  v_secret bytea;
  v_membership_id uuid;
  v_now timestamptz := clock_timestamp();
  v_current bigint := private.attendance_qr_step(clock_timestamp());
  v_record public.attendance_records;
begin
  if not (select private.is_aal2()) then
    raise exception 'mfa_required' using errcode = '42501';
  end if;

  v_parts := regexp_match(
    coalesce(p_token, ''),
    '^k1\.([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([0-9]{1,15})\.([A-Za-z0-9_-]{22})$'
  );
  if v_parts is null then
    raise exception 'attendance_invalid_token' using errcode = 'P0001';
  end if;

  select * into v_session from public.sessions s where s.id = v_parts[1]::uuid;
  select q.secret into v_secret from private.attendance_qr_secrets q where q.session_id = v_parts[1]::uuid;
  v_step := v_parts[2]::bigint;
  if v_session.id is null or v_secret is null
     or private.attendance_signature(v_session.id, v_step, v_secret) <> v_parts[3] then
    raise exception 'attendance_invalid_token' using errcode = 'P0001';
  end if;

  -- The caller must be an active learner of the cours's group, in a centre
  -- with the module on (otherwise: same answer as a foreign token).
  select cl.membership_id into v_membership_id
    from public.cohort_learners cl
   where cl.cohort_id = v_session.cohort_id
     and cl.membership_id in (select private.user_active_membership_ids())
     and v_session.organization_id in (select private.member_org_ids_with_module('attendance'))
   limit 1;
  if v_membership_id is null then
    raise exception 'attendance_not_enrolled' using errcode = 'P0001';
  end if;

  -- Already present: say so, whatever the token's age.
  select * into v_record from public.attendance_records a
   where a.session_id = v_session.id and a.membership_id = v_membership_id;
  if v_record.id is not null then
    return query select v_session.id, v_record.recorded_at, true;
    return;
  end if;

  if v_session.status <> 'planned' then
    raise exception 'attendance_cancelled' using errcode = 'P0001';
  end if;
  if not (private.attendance_window(v_session.starts_at) @> v_now) then
    raise exception 'attendance_window_closed' using errcode = 'P0001';
  end if;
  if v_step not in (v_current, v_current - 1) then
    raise exception 'attendance_expired_token' using errcode = 'P0001';
  end if;

  insert into public.attendance_records (organization_id, session_id, membership_id, method, recorded_at)
  values (v_session.organization_id, v_session.id, v_membership_id, 'qr', v_now)
  on conflict on constraint attendance_records_session_id_membership_id_key do nothing
  returning * into v_record;

  if v_record.id is null then
    select * into v_record from public.attendance_records a
     where a.session_id = v_session.id and a.membership_id = v_membership_id;
    return query select v_session.id, v_record.recorded_at, true;
    return;
  end if;
  return query select v_session.id, v_record.recorded_at, false;
end;
$$;

-- ---------------------------------------------------------------------------
-- Last resort: the trainer (or the attendance team) attests a learner, with a
-- mandatory reason. Allowed from the start of the cours.
-- ---------------------------------------------------------------------------
create function public.attendance_attest(p_session_id uuid, p_membership_id uuid, p_reason text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_session public.sessions;
  v_reason text := btrim(coalesce(p_reason, ''));
  v_by uuid;
begin
  if not (select private.is_aal2()) then
    raise exception 'mfa_required' using errcode = '42501';
  end if;
  if not private.can_run_attendance(p_session_id) then
    raise exception 'attendance_forbidden' using errcode = '42501';
  end if;
  if char_length(v_reason) not between 3 and 500 then
    raise exception 'attendance_reason_required' using errcode = '22023';
  end if;

  select * into v_session from public.sessions s where s.id = p_session_id;
  if v_session.status <> 'planned' then
    raise exception 'attendance_cancelled' using errcode = 'P0001';
  end if;
  if clock_timestamp() < v_session.starts_at then
    raise exception 'attendance_not_started' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.cohort_learners cl
      join public.memberships m on m.id = cl.membership_id
     where cl.cohort_id = v_session.cohort_id
       and cl.membership_id = p_membership_id
       and m.status = 'active'
  ) then
    raise exception 'attendance_not_enrolled' using errcode = 'P0001';
  end if;

  -- The attesting member in this centre.
  select m.id into v_by from public.memberships m
   where m.id in (select private.user_active_membership_ids())
     and m.organization_id = v_session.organization_id
   order by (m.id = v_session.trainer_membership_id) desc
   limit 1;

  insert into public.attendance_records
    (organization_id, session_id, membership_id, method, recorded_by_membership_id, reason)
  values (v_session.organization_id, p_session_id, p_membership_id, 'trainer_attested', v_by, v_reason)
  on conflict on constraint attendance_records_session_id_membership_id_key do nothing;
end;
$$;

-- ---------------------------------------------------------------------------
-- Learners of a cours and their attendance (trainer screen).
-- ---------------------------------------------------------------------------
create function public.session_attendance(p_session_id uuid)
returns table (
  membership_id uuid,
  learner_name text,
  recorded_at timestamptz,
  method public.attendance_method
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
begin
  if not (select private.is_aal2()) then
    raise exception 'mfa_required' using errcode = '42501';
  end if;
  if not private.can_run_attendance(p_session_id) then
    raise exception 'attendance_forbidden' using errcode = '42501';
  end if;

  return query
  select cl.membership_id,
         coalesce(nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''), u.email::text),
         a.recorded_at,
         a.method
    from public.sessions s
    join public.cohort_learners cl on cl.cohort_id = s.cohort_id
    join public.memberships m on m.id = cl.membership_id and m.status = 'active'
    left join public.profiles p on p.id = m.user_id
    left join auth.users u on u.id = m.user_id
    left join public.attendance_records a
      on a.session_id = s.id and a.membership_id = cl.membership_id
   where s.id = p_session_id
   order by p.last_name, p.first_name, u.email;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
revoke all on function private.attendance_qr_step(timestamptz) from public, anon, authenticated;
revoke all on function private.attendance_window(timestamptz) from public, anon, authenticated;
revoke all on function private.attendance_signature(uuid, bigint, bytea) from public, anon, authenticated;
revoke all on function private.can_run_attendance(uuid) from public, anon, authenticated;

revoke all on function public.attendance_sessions(uuid, timestamptz, timestamptz) from public, anon;
revoke all on function public.attendance_qr(uuid) from public, anon;
revoke all on function public.attendance_scan(text) from public, anon;
revoke all on function public.attendance_attest(uuid, uuid, text) from public, anon;
revoke all on function public.session_attendance(uuid) from public, anon;
grant execute on function public.attendance_sessions(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.attendance_qr(uuid) to authenticated;
grant execute on function public.attendance_scan(text) to authenticated;
grant execute on function public.attendance_attest(uuid, uuid, text) to authenticated;
grant execute on function public.session_attendance(uuid) to authenticated;
