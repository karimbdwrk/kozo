-- Planning module: trainings (formations), modules, cohorts (groupes), learner
-- enrolments and sessions (cours = dated slots).
--
-- UI vocabulary: Formation -> Module -> Groupe -> Cours. In code: trainings,
-- training_modules, cohorts, cohort_learners, sessions.
--
-- Conflicts (same room, trainer or cohort at the same time) are refused by
-- exclusion constraints, not only by the UI. A cancelled session frees its slot.
-- Every table is gated by the "planning" module (CLAUDE.md: UI, API and RLS).

create extension if not exists btree_gist with schema extensions;

create type public.session_modality as enum ('on_site', 'remote');
create type public.session_status as enum ('planned', 'cancelled');

-- ---------------------------------------------------------------------------
-- Half-day defaults, per centre (a full-day course becomes two sessions).
-- Local times, interpreted in organization_settings.timezone.
-- ---------------------------------------------------------------------------
alter table public.organization_settings
  add column morning_starts_at time not null default '09:00',
  add column morning_ends_at time not null default '12:30',
  add column afternoon_starts_at time not null default '13:30',
  add column afternoon_ends_at time not null default '17:00',
  add constraint organization_settings_half_days_check check (
    morning_starts_at < morning_ends_at
    and morning_ends_at <= afternoon_starts_at
    and afternoon_starts_at < afternoon_ends_at
  );

grant update (morning_starts_at, morning_ends_at, afternoon_starts_at, afternoon_ends_at)
  on public.organization_settings to authenticated;

-- Memberships referenced by enrolments and sessions must belong to the same
-- centre: composite foreign keys need this key.
alter table public.memberships
  add constraint memberships_id_organization_id_key unique (id, organization_id);

-- ---------------------------------------------------------------------------
-- RLS helpers
-- ---------------------------------------------------------------------------

-- Centres where the current user is an active member AND the module is on.
create function private.member_org_ids_with_module(p_module public.app_module)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.organization_id
    from public.organization_settings s
   where s.organization_id in (select private.user_org_ids())
     and p_module = any (s.enabled_modules);
$$;

-- The current user's active memberships (a trainer sees their own sessions).
create function private.user_active_membership_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id
    from public.memberships m
   where m.user_id = (select auth.uid())
     and m.status = 'active';
$$;

-- ---------------------------------------------------------------------------
-- trainings (Formations)
-- ---------------------------------------------------------------------------
create table public.trainings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  code text check (char_length(code) <= 50),
  description text check (char_length(description) <= 4000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id)
);

create index trainings_organization_id_idx on public.trainings (organization_id);
create unique index trainings_active_name_idx
  on public.trainings (organization_id, lower(btrim(name)))
  where archived_at is null;

-- ---------------------------------------------------------------------------
-- training_modules (Modules of a training)
-- ---------------------------------------------------------------------------
create table public.training_modules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  training_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  planned_hours numeric(6, 2) check (planned_hours > 0),
  position integer not null default 0 check (position >= 0),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id),
  foreign key (training_id, organization_id)
    references public.trainings (id, organization_id) on delete restrict
);

create index training_modules_organization_id_idx on public.training_modules (organization_id);
create index training_modules_training_id_idx on public.training_modules (training_id);
create unique index training_modules_active_name_idx
  on public.training_modules (training_id, lower(btrim(name)))
  where archived_at is null;

-- ---------------------------------------------------------------------------
-- cohorts (Groupes)
-- ---------------------------------------------------------------------------
create table public.cohorts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  training_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  starts_on date,
  ends_on date,
  default_campus_id uuid,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id),
  check (ends_on is null or starts_on is null or ends_on >= starts_on),
  foreign key (training_id, organization_id)
    references public.trainings (id, organization_id) on delete restrict,
  foreign key (default_campus_id, organization_id)
    references public.campuses (id, organization_id) on delete restrict
);

create index cohorts_organization_id_idx on public.cohorts (organization_id);
create index cohorts_training_id_idx on public.cohorts (training_id);
create index cohorts_default_campus_id_idx on public.cohorts (default_campus_id);
create unique index cohorts_active_name_idx
  on public.cohorts (organization_id, lower(btrim(name)))
  where archived_at is null;

-- ---------------------------------------------------------------------------
-- cohort_learners (enrolment of a learner in a cohort)
-- Points to the membership: removing someone from the centre removes their
-- enrolments too.
-- ---------------------------------------------------------------------------
create table public.cohort_learners (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  cohort_id uuid not null,
  membership_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (cohort_id, membership_id),
  foreign key (cohort_id, organization_id)
    references public.cohorts (id, organization_id) on delete cascade,
  foreign key (membership_id, organization_id)
    references public.memberships (id, organization_id) on delete cascade
);

create index cohort_learners_organization_id_idx on public.cohort_learners (organization_id);
create index cohort_learners_membership_id_idx on public.cohort_learners (membership_id);
-- (cohort_id, ...) is covered by the unique constraint above.

-- Cohorts the current user is enrolled in (a learner sees their sessions).
create function private.user_cohort_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select cl.cohort_id
    from public.cohort_learners cl
   where cl.membership_id in (select private.user_active_membership_ids());
$$;

-- ---------------------------------------------------------------------------
-- sessions (Cours: one dated slot)
-- ---------------------------------------------------------------------------
create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  cohort_id uuid not null,
  module_id uuid,
  trainer_membership_id uuid,
  modality public.session_modality not null default 'on_site',
  campus_id uuid,
  room_id uuid,
  visio_url text check (visio_url ~ '^https://' and char_length(visio_url) <= 2000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status public.session_status not null default 'planned',
  -- Sessions created together by a recurrence share this id.
  series_id uuid,
  notes text check (char_length(notes) <= 4000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id),
  check (ends_at > starts_at and ends_at - starts_at <= interval '24 hours'),
  -- Remote sessions have no room; on-site sessions have no visio link.
  check (modality = 'on_site' or (room_id is null and campus_id is null)),
  check (modality = 'remote' or visio_url is null),
  foreign key (cohort_id, organization_id)
    references public.cohorts (id, organization_id) on delete restrict,
  foreign key (module_id, organization_id)
    references public.training_modules (id, organization_id) on delete restrict,
  -- Removing a trainer from the centre keeps the session, without trainer.
  foreign key (trainer_membership_id, organization_id)
    references public.memberships (id, organization_id) on delete set null (trainer_membership_id),
  foreign key (campus_id, organization_id)
    references public.campuses (id, organization_id) on delete restrict,
  foreign key (room_id, organization_id)
    references public.rooms (id, organization_id) on delete restrict,
  -- No double booking (cancelled sessions free the slot).
  constraint sessions_no_room_overlap exclude using gist (
    room_id with =, tstzrange(starts_at, ends_at) with &&
  ) where (status = 'planned' and room_id is not null),
  constraint sessions_no_trainer_overlap exclude using gist (
    trainer_membership_id with =, tstzrange(starts_at, ends_at) with &&
  ) where (status = 'planned' and trainer_membership_id is not null),
  constraint sessions_no_cohort_overlap exclude using gist (
    cohort_id with =, tstzrange(starts_at, ends_at) with &&
  ) where (status = 'planned')
);

create index sessions_organization_id_starts_at_idx on public.sessions (organization_id, starts_at);
create index sessions_cohort_id_idx on public.sessions (cohort_id);
create index sessions_module_id_idx on public.sessions (module_id);
create index sessions_trainer_membership_id_idx on public.sessions (trainer_membership_id);
create index sessions_campus_id_idx on public.sessions (campus_id);
create index sessions_room_id_idx on public.sessions (room_id);
create index sessions_series_id_idx on public.sessions (series_id);

-- ---------------------------------------------------------------------------
-- Consistency rules the foreign keys cannot express.
-- ---------------------------------------------------------------------------

-- A module belongs to its training; organization_id never changes.
create function private.check_training_module()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (
    new.organization_id is distinct from old.organization_id
    or new.training_id is distinct from old.training_id
  ) then
    raise exception 'training_module_immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger check_training_module before update on public.training_modules
  for each row execute function private.check_training_module();

-- A cohort keeps its training and centre (its sessions use its modules).
create function private.check_cohort()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (
    new.organization_id is distinct from old.organization_id
    or new.training_id is distinct from old.training_id
  ) then
    raise exception 'cohort_immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger check_cohort before update on public.cohorts
  for each row execute function private.check_cohort();

-- Only learners are enrolled in a cohort.
create function private.check_cohort_learner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
      from public.memberships m
      join public.roles r on r.id = m.role_id
     where m.id = new.membership_id
       and r.kind = 'learner'
  ) then
    raise exception 'cohort_learner_not_learner' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and new.organization_id is distinct from old.organization_id then
    raise exception 'cohort_learner_immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger check_cohort_learner before insert or update on public.cohort_learners
  for each row execute function private.check_cohort_learner();

-- Session rules: the module belongs to the cohort's training, the trainer is a
-- trainer or staff member, the campus follows the room, and the centre of a
-- session never changes.
create function private.check_session()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_room_campus uuid;
begin
  if tg_op = 'UPDATE' and new.organization_id is distinct from old.organization_id then
    raise exception 'session_organization_immutable' using errcode = '23514';
  end if;

  if new.module_id is not null and not exists (
    select 1
      from public.training_modules tm
      join public.cohorts c on c.training_id = tm.training_id
     where tm.id = new.module_id
       and c.id = new.cohort_id
  ) then
    raise exception 'session_module_not_in_training' using errcode = '23514';
  end if;

  if new.trainer_membership_id is not null and not exists (
    select 1
      from public.memberships m
      join public.roles r on r.id = m.role_id
     where m.id = new.trainer_membership_id
       and r.kind in ('trainer', 'staff')
  ) then
    raise exception 'session_trainer_invalid' using errcode = '23514';
  end if;

  if new.room_id is not null then
    select r.campus_id into v_room_campus from public.rooms r where r.id = new.room_id;
    new.campus_id := v_room_campus;
  end if;

  return new;
end;
$$;

create trigger check_session before insert or update on public.sessions
  for each row execute function private.check_session();

create trigger set_updated_at before update on public.trainings
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.training_modules
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.cohorts
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.cohort_learners
  for each row execute function private.set_updated_at();
create trigger set_updated_at before update on public.sessions
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- Read: the planning team (planning:read) sees everything of its centre;
-- every active member sees the catalogue (trainings, modules, cohorts);
-- a trainer sees their sessions; a learner sees their cohorts' sessions and
-- their own enrolments. Write: planning:create / update / delete.
-- All gated by the planning module (org_ids_with_permission checks it too).
-- ---------------------------------------------------------------------------
alter table public.trainings enable row level security;
alter table public.training_modules enable row level security;
alter table public.cohorts enable row level security;
alter table public.cohort_learners enable row level security;
alter table public.sessions enable row level security;

revoke all on
  public.trainings, public.training_modules, public.cohorts, public.cohort_learners, public.sessions
from anon, authenticated;

grant select, delete on
  public.trainings, public.training_modules, public.cohorts, public.cohort_learners, public.sessions
to authenticated;

grant insert (organization_id, name, code, description) on public.trainings to authenticated;
grant update (name, code, description, archived_at) on public.trainings to authenticated;

grant insert (organization_id, training_id, name, planned_hours, position)
  on public.training_modules to authenticated;
grant update (name, planned_hours, position, archived_at)
  on public.training_modules to authenticated;

grant insert (organization_id, training_id, name, starts_on, ends_on, default_campus_id)
  on public.cohorts to authenticated;
grant update (name, starts_on, ends_on, default_campus_id, archived_at)
  on public.cohorts to authenticated;

grant insert (organization_id, cohort_id, membership_id) on public.cohort_learners to authenticated;

grant insert (
  organization_id, cohort_id, module_id, trainer_membership_id, modality, campus_id, room_id,
  visio_url, starts_at, ends_at, status, series_id, notes
) on public.sessions to authenticated;
grant update (
  module_id, trainer_membership_id, modality, campus_id, room_id, visio_url, starts_at, ends_at,
  status, notes
) on public.sessions to authenticated;

-- Catalogue tables: same policies, generated.
do $$
declare
  v_table text;
begin
  foreach v_table in array array['trainings', 'training_modules', 'cohorts']
  loop
    execute format(
      'create policy %I on public.%I for select to authenticated using (organization_id in (select private.member_org_ids_with_module(%L)))',
      v_table || '_select', v_table, 'planning'
    );
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (organization_id in (select private.org_ids_with_permission(%L, %L)))',
      v_table || '_insert', v_table, 'planning', 'create'
    );
    execute format(
      'create policy %I on public.%I for update to authenticated using (organization_id in (select private.org_ids_with_permission(%L, %L))) with check (organization_id in (select private.org_ids_with_permission(%L, %L)))',
      v_table || '_update', v_table, 'planning', 'update', 'planning', 'update'
    );
    execute format(
      'create policy %I on public.%I for delete to authenticated using (organization_id in (select private.org_ids_with_permission(%L, %L)))',
      v_table || '_delete', v_table, 'planning', 'delete'
    );
  end loop;
end;
$$;

-- Enrolments: the planning team, or the learner for their own.
create policy cohort_learners_select on public.cohort_learners
  for select to authenticated
  using (
    organization_id in (select private.org_ids_with_permission('planning', 'read'))
    or (
      membership_id in (select private.user_active_membership_ids())
      and organization_id in (select private.member_org_ids_with_module('planning'))
    )
  );

create policy cohort_learners_insert on public.cohort_learners
  for insert to authenticated
  with check (organization_id in (select private.org_ids_with_permission('planning', 'create')));

create policy cohort_learners_delete on public.cohort_learners
  for delete to authenticated
  using (organization_id in (select private.org_ids_with_permission('planning', 'delete')));

-- Sessions: the planning team; a trainer for their own; a learner for their cohorts.
create policy sessions_select on public.sessions
  for select to authenticated
  using (
    organization_id in (select private.org_ids_with_permission('planning', 'read'))
    or (
      organization_id in (select private.member_org_ids_with_module('planning'))
      and (
        trainer_membership_id in (select private.user_active_membership_ids())
        or cohort_id in (select private.user_cohort_ids())
      )
    )
  );

create policy sessions_insert on public.sessions
  for insert to authenticated
  with check (organization_id in (select private.org_ids_with_permission('planning', 'create')));

create policy sessions_update on public.sessions
  for update to authenticated
  using (organization_id in (select private.org_ids_with_permission('planning', 'update')))
  with check (organization_id in (select private.org_ids_with_permission('planning', 'update')));

create policy sessions_delete on public.sessions
  for delete to authenticated
  using (organization_id in (select private.org_ids_with_permission('planning', 'delete')));

-- MFA is mandatory (same rule as 20261120230000_require_mfa).
do $$
declare
  v_table text;
begin
  foreach v_table in array array[
    'trainings', 'training_modules', 'cohorts', 'cohort_learners', 'sessions'
  ]
  loop
    execute format(
      'create policy %I on public.%I as restrictive for select to authenticated using ((select private.is_aal2()))',
      v_table || '_require_aal2_select', v_table
    );
    execute format(
      'create policy %I on public.%I as restrictive for insert to authenticated with check ((select private.is_aal2()))',
      v_table || '_require_aal2_insert', v_table
    );
    execute format(
      'create policy %I on public.%I as restrictive for update to authenticated using ((select private.is_aal2())) with check ((select private.is_aal2()))',
      v_table || '_require_aal2_update', v_table
    );
    execute format(
      'create policy %I on public.%I as restrictive for delete to authenticated using ((select private.is_aal2()))',
      v_table || '_require_aal2_delete', v_table
    );
  end loop;
end;
$$;

revoke all on function private.member_org_ids_with_module(public.app_module) from public, anon;
revoke all on function private.user_active_membership_ids() from public, anon;
revoke all on function private.user_cohort_ids() from public, anon;
grant execute on function private.member_org_ids_with_module(public.app_module) to authenticated;
grant execute on function private.user_active_membership_ids() to authenticated;
grant execute on function private.user_cohort_ids() to authenticated;
revoke all on function private.check_cohort_learner() from public, anon, authenticated;
revoke all on function private.check_session() from public, anon, authenticated;
