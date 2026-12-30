-- Attendance (émargement), part B: geolocation at scan time.
--
-- Each centre chooses whether the position is checked (off by default). When it
-- is on and the cours is on site, the learner's app reads the position ONCE, at
-- scan time, and sends it with the QR code. The database computes the distance
-- to the campus of the cours and keeps ONLY the result: in zone or not, the
-- distance rounded to 10 m and the GPS accuracy. Raw coordinates are never
-- stored nor returned.
--
-- The position is a signal, not a proof: a scan out of the zone, or without
-- position (refused, unavailable), is still recorded; the trainer sees it.
--   method = qr_geo  when the learner was in the zone,
--   method = qr      otherwise (geo_status says why).
--
-- TODO: valider avec un juriste (RGPD) : base légale, information des
-- apprenants, durée de conservation de geo_status / distance / précision.
-- TODO: valider avec un OPCO la valeur probante de qr_geo par rapport à qr.

-- ---------------------------------------------------------------------------
-- Setting per centre
-- ---------------------------------------------------------------------------
alter table public.organization_settings
  add column attendance_geolocation boolean not null default false;

grant update (attendance_geolocation) on public.organization_settings to authenticated;

-- ---------------------------------------------------------------------------
-- Result of the check, on each attendance record
-- ---------------------------------------------------------------------------
create type public.attendance_geo_status as enum (
  'in_zone',          -- within the campus radius (GPS accuracy taken into account)
  'out_of_zone',      -- farther than the radius
  'unavailable',      -- no usable position (refused, no fix, too imprecise)
  'campus_unlocated'  -- the campus of the cours has no position
);

-- null geo_status: not checked (setting off, cours in visio, other methods).
alter table public.attendance_records
  add column geo_status public.attendance_geo_status,
  add column geo_distance_m integer check (geo_distance_m >= 0),
  add column geo_accuracy_m integer check (geo_accuracy_m >= 0),
  add constraint attendance_records_geo_check check (
    (geo_status in ('in_zone', 'out_of_zone'))
      = (geo_distance_m is not null and geo_accuracy_m is not null)
  ),
  add constraint attendance_records_geo_method_check check (
    (method = 'qr_geo') = (geo_status is not distinct from 'in_zone')
  );

-- ---------------------------------------------------------------------------
-- Rules
-- ---------------------------------------------------------------------------

-- Great-circle distance in metres (haversine; precise enough at campus scale).
create function private.distance_m(
  p_lat1 double precision, p_lon1 double precision,
  p_lat2 double precision, p_lon2 double precision
)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select 2 * 6371008.8 * asin(sqrt(
    power(sin(radians(p_lat2 - p_lat1) / 2), 2)
    + cos(radians(p_lat1)) * cos(radians(p_lat2)) * power(sin(radians(p_lon2 - p_lon1) / 2), 2)
  ));
$$;

-- Beyond this accuracy, a position says nothing useful about the campus.
create function private.attendance_max_accuracy_m()
returns double precision
language sql
immutable
set search_path = ''
as $$
  select 1000::double precision;
$$;

-- ---------------------------------------------------------------------------
-- The learner scans a QR code, with their position when the centre asks for
-- it. Same errors as before, plus attendance_invalid_location (malformed
-- position: never sent by the app).
-- Replaces attendance_scan(text): the position parameters are optional, so
-- an app that does not send them keeps working (geo_status = unavailable when
-- the check is on).
-- ---------------------------------------------------------------------------
drop function public.attendance_scan(text);

create function public.attendance_scan(
  p_token text,
  p_latitude double precision default null,
  p_longitude double precision default null,
  p_accuracy_m double precision default null
)
returns table (
  session_id uuid,
  recorded_at timestamptz,
  already_recorded boolean,
  geo_status public.attendance_geo_status
)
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
  v_check boolean;
  v_campus public.campuses;
  v_distance double precision;
  v_geo_status public.attendance_geo_status;
  v_geo_distance integer;
  v_geo_accuracy integer;
begin
  if not (select private.is_aal2()) then
    raise exception 'mfa_required' using errcode = '42501';
  end if;

  if (p_latitude is null) <> (p_longitude is null)
     or (p_latitude is null and p_accuracy_m is not null)
     or p_latitude not between -90 and 90
     or p_longitude not between -180 and 180
     or p_accuracy_m < 0
     or p_latitude = 'NaN' or p_longitude = 'NaN' or p_accuracy_m = 'NaN' then
    raise exception 'attendance_invalid_location' using errcode = '22023';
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

  -- Already present: say so, whatever the token's age (no new position kept).
  select * into v_record from public.attendance_records a
   where a.session_id = v_session.id and a.membership_id = v_membership_id;
  if v_record.id is not null then
    return query select v_session.id, v_record.recorded_at, true, v_record.geo_status;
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

  -- Position check: centre setting on, and cours on site (never in visio).
  select coalesce(st.attendance_geolocation, false) into v_check
    from public.organization_settings st
   where st.organization_id = v_session.organization_id;
  v_check := coalesce(v_check, false) and v_session.modality = 'on_site';

  if v_check then
    select c.* into v_campus
      from public.campuses c
     where c.id = coalesce(
       v_session.campus_id,
       (select r.campus_id from public.rooms r where r.id = v_session.room_id)
     );
    if v_campus.latitude is null then
      v_geo_status := 'campus_unlocated';
    elsif p_latitude is null or p_accuracy_m is null
          or p_accuracy_m > private.attendance_max_accuracy_m() then
      v_geo_status := 'unavailable';
    else
      v_distance := private.distance_m(v_campus.latitude, v_campus.longitude, p_latitude, p_longitude);
      -- The GPS circle may overlap the zone: tolerate the accuracy, at most
      -- one radius (so a very imprecise fix cannot double the zone).
      v_geo_status := case
        when v_distance <= v_campus.attendance_radius_m
                          + least(p_accuracy_m, v_campus.attendance_radius_m)
        then 'in_zone'::public.attendance_geo_status
        else 'out_of_zone'::public.attendance_geo_status
      end;
      v_geo_distance := (round(v_distance / 10) * 10)::integer;
      v_geo_accuracy := ceil(p_accuracy_m)::integer;
    end if;
  end if;

  insert into public.attendance_records
    (organization_id, session_id, membership_id, method, recorded_at,
     geo_status, geo_distance_m, geo_accuracy_m)
  values
    (v_session.organization_id, v_session.id, v_membership_id,
     case when v_geo_status = 'in_zone' then 'qr_geo' else 'qr' end::public.attendance_method,
     v_now, v_geo_status, v_geo_distance, v_geo_accuracy)
  on conflict on constraint attendance_records_session_id_membership_id_key do nothing
  returning * into v_record;

  if v_record.id is null then
    select * into v_record from public.attendance_records a
     where a.session_id = v_session.id and a.membership_id = v_membership_id;
    return query select v_session.id, v_record.recorded_at, true, v_record.geo_status;
    return;
  end if;
  return query select v_session.id, v_record.recorded_at, false, v_record.geo_status;
end;
$$;

-- ---------------------------------------------------------------------------
-- Does the user's app need the position at scan time? True when one of the
-- user's centres (attendance module on) checks it. Lets the app ask the
-- permission before scanning, not while the QR code expires.
-- ---------------------------------------------------------------------------
create function public.attendance_location_wanted()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select private.is_aal2()) and exists (
    select 1
      from public.organization_settings st
     where st.attendance_geolocation
       and st.organization_id in (select private.member_org_ids_with_module('attendance'))
  );
$$;

-- ---------------------------------------------------------------------------
-- Learners of a cours and their attendance (trainer screen), now with the
-- result of the position check.
-- ---------------------------------------------------------------------------
drop function public.session_attendance(uuid);

create function public.session_attendance(p_session_id uuid)
returns table (
  membership_id uuid,
  learner_name text,
  recorded_at timestamptz,
  method public.attendance_method,
  geo_status public.attendance_geo_status,
  geo_distance_m integer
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
         a.geo_distance_m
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
revoke all on function private.distance_m(double precision, double precision, double precision, double precision)
  from public, anon, authenticated;
revoke all on function private.attendance_max_accuracy_m() from public, anon, authenticated;

revoke all on function public.attendance_scan(text, double precision, double precision, double precision) from public, anon;
revoke all on function public.attendance_location_wanted() from public, anon;
revoke all on function public.session_attendance(uuid) from public, anon;
grant execute on function public.attendance_scan(text, double precision, double precision, double precision) to authenticated;
grant execute on function public.attendance_location_wanted() to authenticated;
grant execute on function public.session_attendance(uuid) to authenticated;
