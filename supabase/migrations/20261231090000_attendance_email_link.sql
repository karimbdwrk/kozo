-- Attendance (émargement), part C: confirmation link sent by e-mail.
--
-- When a learner cannot scan, the trainer (or the attendance team) sends them
-- a one-time link by e-mail. The learner opens it and clicks "Je confirme ma
-- présence": the attendance is recorded with method email_link.
--   * the link is bound to one learner and one cours;
--   * only its SHA-256 hash is stored; the token itself only travels in the
--     e-mail;
--   * it expires 15 minutes after sending; sending a new one revokes the
--     previous one; it works once;
--   * opening the page records nothing (mail scanners open links): only the
--     button does;
--   * the learner does not need to be signed in: the token is the proof that
--     they received the e-mail.
-- Last resort stays the trainer's own attestation (trainer_attested).
--
-- TODO: valider avec un OPCO la valeur probante d'un lien par e-mail.

-- ---------------------------------------------------------------------------
-- Links
-- ---------------------------------------------------------------------------
create table public.attendance_email_links (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  session_id uuid not null,
  -- The learner's membership.
  membership_id uuid not null,
  token_hash bytea not null unique,
  sent_by_membership_id uuid,
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (used_at is null or revoked_at is null),
  foreign key (session_id, organization_id)
    references public.sessions (id, organization_id) on delete cascade,
  foreign key (membership_id, organization_id)
    references public.memberships (id, organization_id) on delete cascade,
  foreign key (sent_by_membership_id, organization_id)
    references public.memberships (id, organization_id) on delete set null (sent_by_membership_id)
);

create index attendance_email_links_organization_id_idx on public.attendance_email_links (organization_id);
create index attendance_email_links_session_member_idx on public.attendance_email_links (session_id, membership_id);
create index attendance_email_links_membership_id_idx on public.attendance_email_links (membership_id);
create index attendance_email_links_sent_by_idx on public.attendance_email_links (sent_by_membership_id);
-- At most one usable link per learner and cours.
create unique index attendance_email_links_one_pending_idx
  on public.attendance_email_links (session_id, membership_id)
  where used_at is null and revoked_at is null;

create trigger set_updated_at before update on public.attendance_email_links
  for each row execute function private.set_updated_at();

alter table public.attendance_email_links enable row level security;

-- Read: the attendance team and the trainer of the cours (never the hash
-- through the apps: they only call the functions below).
create policy attendance_email_links_select on public.attendance_email_links
  for select to authenticated
  using (
    organization_id in (select private.org_ids_with_permission('attendance', 'read'))
    or (
      organization_id in (select private.member_org_ids_with_module('attendance'))
      and session_id in (
        select s.id from public.sessions s
         where s.trainer_membership_id in (select private.user_active_membership_ids())
      )
    )
  );

create policy attendance_email_links_require_aal2_select on public.attendance_email_links
  as restrictive for select to authenticated using ((select private.is_aal2()));
create policy attendance_email_links_require_aal2_insert on public.attendance_email_links
  as restrictive for insert to authenticated with check ((select private.is_aal2()));
create policy attendance_email_links_require_aal2_update on public.attendance_email_links
  as restrictive for update to authenticated
  using ((select private.is_aal2())) with check ((select private.is_aal2()));
create policy attendance_email_links_require_aal2_delete on public.attendance_email_links
  as restrictive for delete to authenticated using ((select private.is_aal2()));

-- Written only through the functions below.
-- Supabase grants every table to anon / authenticated by default: start from
-- nothing, then give back the readable columns (never token_hash).
revoke all on public.attendance_email_links from anon, authenticated;
grant select (id, organization_id, session_id, membership_id, sent_by_membership_id,
              expires_at, used_at, revoked_at, created_at, updated_at)
  on public.attendance_email_links to authenticated;

-- ---------------------------------------------------------------------------
-- Rules
-- ---------------------------------------------------------------------------
create function private.attendance_link_hash(p_token text)
returns bytea
language sql
immutable
set search_path = ''
as $$
  select extensions.digest(convert_to(p_token, 'UTF8'), 'sha256');
$$;

-- Tokens are 43 base64url characters (32 random bytes).
create function private.is_attendance_link_token(p_token text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_token, '') ~ '^[A-Za-z0-9_-]{43}$';
$$;

-- ---------------------------------------------------------------------------
-- The trainer sends a link. Returns the token (to put in the e-mail, never
-- stored) and what the e-mail needs. Errors (message = key for the apps):
--   attendance_forbidden, attendance_cancelled, attendance_not_started,
--   attendance_ended, attendance_not_enrolled, attendance_already_recorded,
--   attendance_too_many_links.
-- ---------------------------------------------------------------------------
create function public.attendance_email_link_create(p_session_id uuid, p_membership_id uuid)
returns table (
  link_id uuid,
  token text,
  expires_at timestamptz,
  learner_email text,
  learner_first_name text,
  centre_name text,
  cohort_name text,
  module_name text,
  starts_at timestamptz,
  time_zone text
)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_session public.sessions;
  v_now timestamptz := clock_timestamp();
  v_token text;
  v_by uuid;
  v_link_id uuid;
  v_expires timestamptz := clock_timestamp() + interval '15 minutes';
begin
  if not (select private.is_aal2()) then
    raise exception 'mfa_required' using errcode = '42501';
  end if;
  if not private.can_run_attendance(p_session_id) then
    raise exception 'attendance_forbidden' using errcode = '42501';
  end if;

  select * into v_session from public.sessions s where s.id = p_session_id;
  if v_session.status <> 'planned' then
    raise exception 'attendance_cancelled' using errcode = 'P0001';
  end if;
  if v_now < v_session.starts_at then
    raise exception 'attendance_not_started' using errcode = 'P0001';
  end if;
  if v_now >= v_session.ends_at then
    raise exception 'attendance_ended' using errcode = 'P0001';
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
  if exists (
    select 1 from public.attendance_records a
     where a.session_id = p_session_id and a.membership_id = p_membership_id
  ) then
    raise exception 'attendance_already_recorded' using errcode = 'P0001';
  end if;
  -- No e-mail flood: 5 links per learner and cours.
  if (select count(*) from public.attendance_email_links l
       where l.session_id = p_session_id and l.membership_id = p_membership_id) >= 5 then
    raise exception 'attendance_too_many_links' using errcode = 'P0001';
  end if;

  select m.id into v_by from public.memberships m
   where m.id in (select private.user_active_membership_ids())
     and m.organization_id = v_session.organization_id
   order by (m.id = v_session.trainer_membership_id) desc
   limit 1;

  -- A new link revokes the previous one.
  update public.attendance_email_links l
     set revoked_at = v_now
   where l.session_id = p_session_id
     and l.membership_id = p_membership_id
     and l.used_at is null
     and l.revoked_at is null;

  v_token := translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
  insert into public.attendance_email_links
    (organization_id, session_id, membership_id, token_hash, sent_by_membership_id, expires_at)
  values
    (v_session.organization_id, p_session_id, p_membership_id,
     private.attendance_link_hash(v_token), v_by, v_expires)
  returning id into v_link_id;

  return query
  select v_link_id, v_token, v_expires,
         u.email::text,
         nullif(btrim(p.first_name), ''),
         o.name,
         c.name,
         tm.name,
         v_session.starts_at,
         coalesce(st.timezone, 'Europe/Paris')
    from public.memberships m
    join auth.users u on u.id = m.user_id
    left join public.profiles p on p.id = m.user_id
    join public.organizations o on o.id = v_session.organization_id
    left join public.organization_settings st on st.organization_id = v_session.organization_id
    join public.cohorts c on c.id = v_session.cohort_id
    left join public.training_modules tm on tm.id = v_session.module_id
   where m.id = p_membership_id;
end;
$$;

-- The e-mail could not be sent: the link must not stay usable nor be shown
-- as sent.
create function public.attendance_email_link_revoke(p_link_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_session_id uuid;
begin
  if not (select private.is_aal2()) then
    raise exception 'mfa_required' using errcode = '42501';
  end if;
  select l.session_id into v_session_id from public.attendance_email_links l where l.id = p_link_id;
  if v_session_id is null or not private.can_run_attendance(v_session_id) then
    raise exception 'attendance_forbidden' using errcode = '42501';
  end if;
  update public.attendance_email_links l
     set revoked_at = clock_timestamp()
   where l.id = p_link_id and l.used_at is null and l.revoked_at is null;
end;
$$;

-- ---------------------------------------------------------------------------
-- What the confirmation page shows (no sign-in: the token is the proof).
-- status: valid, used, expired, revoked, already_recorded, invalid.
-- Only the first name and the cours: nothing else about the learner.
-- ---------------------------------------------------------------------------
create function public.attendance_email_link_info(p_token text)
returns table (
  status text,
  learner_first_name text,
  centre_name text,
  cohort_name text,
  module_name text,
  starts_at timestamptz,
  expires_at timestamptz,
  time_zone text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_link public.attendance_email_links;
  v_session public.sessions;
  v_status text;
begin
  if not private.is_attendance_link_token(p_token) then
    return query select 'invalid'::text, null::text, null::text, null::text, null::text,
                        null::timestamptz, null::timestamptz, null::text;
    return;
  end if;
  select * into v_link from public.attendance_email_links l
   where l.token_hash = private.attendance_link_hash(p_token);
  if v_link.id is null then
    return query select 'invalid'::text, null::text, null::text, null::text, null::text,
                        null::timestamptz, null::timestamptz, null::text;
    return;
  end if;
  select * into v_session from public.sessions s where s.id = v_link.session_id;

  v_status := case
    when v_link.used_at is not null then 'used'
    when exists (select 1 from public.attendance_records a
                  where a.session_id = v_link.session_id
                    and a.membership_id = v_link.membership_id) then 'already_recorded'
    when v_link.revoked_at is not null then 'revoked'
    when clock_timestamp() >= v_link.expires_at or v_session.status <> 'planned' then 'expired'
    else 'valid'
  end;

  return query
  select v_status,
         nullif(btrim(p.first_name), ''),
         o.name,
         c.name,
         tm.name,
         v_session.starts_at,
         v_link.expires_at,
         coalesce(st.timezone, 'Europe/Paris')
    from public.memberships m
    left join public.profiles p on p.id = m.user_id
    join public.organizations o on o.id = v_link.organization_id
    left join public.organization_settings st on st.organization_id = v_link.organization_id
    join public.cohorts c on c.id = v_session.cohort_id
    left join public.training_modules tm on tm.id = v_session.module_id
   where m.id = v_link.membership_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- The learner clicks "Je confirme ma présence". Errors:
--   attendance_link_invalid, attendance_link_used, attendance_link_expired,
--   attendance_link_revoked, attendance_not_enrolled.
-- Already present (scan meanwhile): no error, already_recorded = true.
-- ---------------------------------------------------------------------------
create function public.attendance_email_link_confirm(p_token text)
returns table (recorded_at timestamptz, already_recorded boolean)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_link public.attendance_email_links;
  v_session public.sessions;
  v_record public.attendance_records;
  v_now timestamptz := clock_timestamp();
begin
  if not private.is_attendance_link_token(p_token) then
    raise exception 'attendance_link_invalid' using errcode = 'P0001';
  end if;
  -- Locked: two clicks at once record once.
  select * into v_link from public.attendance_email_links l
   where l.token_hash = private.attendance_link_hash(p_token)
   for update;
  if v_link.id is null then
    raise exception 'attendance_link_invalid' using errcode = 'P0001';
  end if;

  select * into v_record from public.attendance_records a
   where a.session_id = v_link.session_id and a.membership_id = v_link.membership_id;
  if v_record.id is not null then
    return query select v_record.recorded_at, true;
    return;
  end if;

  if v_link.used_at is not null then
    raise exception 'attendance_link_used' using errcode = 'P0001';
  end if;
  if v_link.revoked_at is not null then
    raise exception 'attendance_link_revoked' using errcode = 'P0001';
  end if;
  select * into v_session from public.sessions s where s.id = v_link.session_id;
  if v_now >= v_link.expires_at or v_session.status <> 'planned' then
    raise exception 'attendance_link_expired' using errcode = 'P0001';
  end if;
  -- Still a learner of the group, in a centre with the module on.
  if not exists (
    select 1 from public.cohort_learners cl
      join public.memberships m on m.id = cl.membership_id
      join public.organization_settings st on st.organization_id = m.organization_id
     where cl.cohort_id = v_session.cohort_id
       and cl.membership_id = v_link.membership_id
       and m.status = 'active'
       and 'attendance' = any (st.enabled_modules)
  ) then
    raise exception 'attendance_not_enrolled' using errcode = 'P0001';
  end if;

  update public.attendance_email_links l set used_at = v_now where l.id = v_link.id;

  insert into public.attendance_records
    (organization_id, session_id, membership_id, method, recorded_at)
  values
    (v_link.organization_id, v_link.session_id, v_link.membership_id, 'email_link', v_now)
  on conflict on constraint attendance_records_session_id_membership_id_key do nothing
  returning * into v_record;

  if v_record.id is null then
    select * into v_record from public.attendance_records a
     where a.session_id = v_link.session_id and a.membership_id = v_link.membership_id;
    return query select v_record.recorded_at, true;
    return;
  end if;
  return query select v_record.recorded_at, false;
end;
$$;

-- ---------------------------------------------------------------------------
-- Trainer screen: now also says until when a sent link is usable.
-- ---------------------------------------------------------------------------
drop function public.session_attendance(uuid);

create function public.session_attendance(p_session_id uuid)
returns table (
  membership_id uuid,
  learner_name text,
  recorded_at timestamptz,
  method public.attendance_method,
  geo_status public.attendance_geo_status,
  geo_distance_m integer,
  link_expires_at timestamptz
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
         a.method,
         a.geo_status,
         a.geo_distance_m,
         (select l.expires_at from public.attendance_email_links l
           where l.session_id = s.id
             and l.membership_id = cl.membership_id
             and l.used_at is null
             and l.revoked_at is null
             and l.expires_at > clock_timestamp())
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
revoke all on function private.attendance_link_hash(text) from public, anon, authenticated;
revoke all on function private.is_attendance_link_token(text) from public, anon, authenticated;

revoke all on function public.attendance_email_link_create(uuid, uuid) from public, anon;
revoke all on function public.attendance_email_link_revoke(uuid) from public, anon;
revoke all on function public.attendance_email_link_info(text) from public;
revoke all on function public.attendance_email_link_confirm(text) from public;
revoke all on function public.session_attendance(uuid) from public, anon;
grant execute on function public.attendance_email_link_create(uuid, uuid) to authenticated;
grant execute on function public.attendance_email_link_revoke(uuid) to authenticated;
-- The learner may open the link on any device, signed in or not.
grant execute on function public.attendance_email_link_info(text) to anon, authenticated;
grant execute on function public.attendance_email_link_confirm(text) to anon, authenticated;
grant execute on function public.session_attendance(uuid) to authenticated;
