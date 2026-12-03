-- Trainers and campuses:
--   * campus_trainers: the campuses where a trainer teaches (one or more);
--   * only members with a trainer role can be the trainer of a cours (was:
--     trainer or staff). Checked when the trainer is set or changed, so cours
--     planned before keep working (cancel, edit other fields).

-- ---------------------------------------------------------------------------
-- campus_trainers
-- ---------------------------------------------------------------------------
create table public.campus_trainers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  campus_id uuid not null,
  membership_id uuid not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (campus_id, membership_id),
  foreign key (campus_id, organization_id)
    references public.campuses (id, organization_id) on delete cascade,
  foreign key (membership_id, organization_id)
    references public.memberships (id, organization_id) on delete cascade
);

create index campus_trainers_organization_id_idx on public.campus_trainers (organization_id);
create index campus_trainers_membership_id_idx on public.campus_trainers (membership_id);
-- (campus_id, ...) is covered by the unique constraint above.

create trigger set_updated_at before update on public.campus_trainers
  for each row execute function private.set_updated_at();

-- Only trainers can be attached to a campus.
create function private.check_campus_trainer()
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
       and r.kind = 'trainer'
  ) then
    raise exception 'campus_trainer_not_trainer' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger check_campus_trainer before insert or update on public.campus_trainers
  for each row execute function private.check_campus_trainer();

alter table public.campus_trainers enable row level security;

-- Read: any active member of the centre (like campuses), so the cours form,
-- the campus page and a trainer's own dashboard can show them.
create policy campus_trainers_select on public.campus_trainers
  for select to authenticated
  using (organization_id in (select private.user_org_ids()));

-- Write: whoever can update campuses.
create policy campus_trainers_insert on public.campus_trainers
  for insert to authenticated
  with check (organization_id in (select private.org_ids_with_permission('campuses', 'update')));

create policy campus_trainers_delete on public.campus_trainers
  for delete to authenticated
  using (organization_id in (select private.org_ids_with_permission('campuses', 'update')));

-- No update: a link is added or removed.
create policy campus_trainers_update on public.campus_trainers
  for update to authenticated
  using (false) with check (false);

create policy campus_trainers_require_aal2_select on public.campus_trainers
  as restrictive for select to authenticated using ((select private.is_aal2()));
create policy campus_trainers_require_aal2_insert on public.campus_trainers
  as restrictive for insert to authenticated with check ((select private.is_aal2()));
create policy campus_trainers_require_aal2_update on public.campus_trainers
  as restrictive for update to authenticated
  using ((select private.is_aal2())) with check ((select private.is_aal2()));
create policy campus_trainers_require_aal2_delete on public.campus_trainers
  as restrictive for delete to authenticated using ((select private.is_aal2()));

grant select, insert, delete on public.campus_trainers to authenticated;

revoke all on function private.check_campus_trainer() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Cours: only a trainer can be set as the trainer.
-- Same function as 20261202160000_planning, except the trainer rule.
-- ---------------------------------------------------------------------------
create or replace function private.check_session()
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

  -- Checked when the trainer is set or changed: cours planned before this
  -- rule (with a staff member) can still be cancelled or edited.
  if new.trainer_membership_id is not null
     and (tg_op = 'INSERT' or new.trainer_membership_id is distinct from old.trainer_membership_id)
     and not exists (
       select 1
         from public.memberships m
         join public.roles r on r.id = m.role_id
        where m.id = new.trainer_membership_id
          and r.kind = 'trainer'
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
