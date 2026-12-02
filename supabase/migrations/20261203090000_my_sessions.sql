-- "Mon emploi du temps" (mobile): the cours of the current user, as a learner
-- (cohorts they are enrolled in) or as the trainer, across their centres.
--
-- One call returns ready-to-display rows, including the trainer's name, which
-- learners cannot read from profiles (team:read). Only the cours the caller
-- attends or teaches are returned, and only in centres where the planning
-- module is on. Staff members get their own teaching only, not the whole
-- centre (the back-office calendar is on the web).

create function public.my_sessions(p_from timestamptz, p_to timestamptz)
returns table (
  id uuid,
  organization_id uuid,
  organization_name text,
  starts_at timestamptz,
  ends_at timestamptz,
  status public.session_status,
  modality public.session_modality,
  cohort_name text,
  module_name text,
  room_name text,
  campus_name text,
  campus_address text,
  visio_url text,
  trainer_name text,
  my_role text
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
  -- A week or a month at a time.
  if p_from is null or p_to is null or p_to <= p_from or p_to - p_from > interval '62 days' then
    raise exception 'invalid_range' using errcode = '22023';
  end if;

  return query
  with mine as (
    select m.id, m.organization_id
      from public.memberships m
     where m.id in (select private.user_active_membership_ids())
       and m.organization_id in (select private.member_org_ids_with_module('planning'))
  )
  select
    s.id,
    s.organization_id,
    o.name,
    s.starts_at,
    s.ends_at,
    s.status,
    s.modality,
    c.name,
    tm.name,
    r.name,
    ca.name,
    concat_ws(', ', ca.address_line1, nullif(btrim(concat_ws(' ', ca.postal_code, ca.city)), '')),
    s.visio_url,
    nullif(btrim(concat_ws(' ', p.first_name, p.last_name)), ''),
    case when s.trainer_membership_id in (select mine.id from mine) then 'trainer' else 'learner' end
  from public.sessions s
  join public.organizations o on o.id = s.organization_id
  join public.cohorts c on c.id = s.cohort_id
  left join public.training_modules tm on tm.id = s.module_id
  left join public.rooms r on r.id = s.room_id
  left join public.campuses ca on ca.id = s.campus_id
  left join public.memberships tr on tr.id = s.trainer_membership_id
  left join public.profiles p on p.id = tr.user_id
  where s.starts_at < p_to
    and s.ends_at > p_from
    and s.organization_id in (select mine.organization_id from mine)
    and (
      s.trainer_membership_id in (select mine.id from mine)
      or exists (
        select 1
          from public.cohort_learners cl
         where cl.cohort_id = s.cohort_id
           and cl.membership_id in (select mine.id from mine)
      )
    )
  order by s.starts_at
  limit 1000;
end;
$$;

revoke all on function public.my_sessions(timestamptz, timestamptz) from public, anon;
grant execute on function public.my_sessions(timestamptz, timestamptz) to authenticated;
