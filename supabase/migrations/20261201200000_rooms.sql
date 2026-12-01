-- Rooms ("salles"): the rooms of a campus.
-- Hierarchy: organization (centre) -> campus -> room.
--
-- Like campuses, rooms are archived, not deleted, so past sessions keep their
-- room. The no-overlap rule (one session per room at a time) comes with the
-- planning module, as an exclusion constraint on sessions.

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  campus_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  capacity integer check (capacity between 1 and 1000),
  -- Accessible to people with reduced mobility (useful to the disability officer).
  is_accessible boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id),
  -- The campus belongs to the same centre. "restrict": a campus with rooms is
  -- archived, never deleted.
  foreign key (campus_id, organization_id)
    references public.campuses (id, organization_id) on delete restrict
);

create index rooms_organization_id_idx on public.rooms (organization_id);
create index rooms_campus_id_idx on public.rooms (campus_id);

-- Two active rooms of a campus cannot share a name.
create unique index rooms_active_name_idx
  on public.rooms (campus_id, lower(btrim(name)))
  where archived_at is null;

create trigger set_updated_at before update on public.rooms
  for each row execute function private.set_updated_at();

-- A room never moves to another centre, and is only added to (or moved to) an
-- active campus.
create function private.check_room()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.organization_id is distinct from old.organization_id then
    raise exception 'room_organization_immutable' using errcode = '23514';
  end if;

  if (tg_op = 'INSERT' or new.campus_id is distinct from old.campus_id)
     and exists (
       select 1 from public.campuses c
        where c.id = new.campus_id
          and c.archived_at is not null
     ) then
    raise exception 'room_campus_archived: the campus is archived' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger check_room before insert or update on public.rooms
  for each row execute function private.check_room();

revoke all on function private.check_room() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- Read: every active member of the centre (trainers and learners see where
-- their sessions take place). Write: the "rooms" permission.
-- ---------------------------------------------------------------------------
alter table public.rooms enable row level security;

revoke all on public.rooms from anon, authenticated;

grant select on public.rooms to authenticated;
grant insert (organization_id, campus_id, name, capacity, is_accessible)
  on public.rooms to authenticated;
grant update (campus_id, name, capacity, is_accessible, archived_at)
  on public.rooms to authenticated;
grant delete on public.rooms to authenticated;

create policy rooms_select on public.rooms
  for select to authenticated
  using (organization_id in (select private.user_org_ids()));

create policy rooms_insert on public.rooms
  for insert to authenticated
  with check (organization_id in (select private.org_ids_with_permission('rooms', 'create')));

create policy rooms_update on public.rooms
  for update to authenticated
  using (organization_id in (select private.org_ids_with_permission('rooms', 'update')))
  with check (organization_id in (select private.org_ids_with_permission('rooms', 'update')));

create policy rooms_delete on public.rooms
  for delete to authenticated
  using (organization_id in (select private.org_ids_with_permission('rooms', 'delete')));

-- MFA is mandatory (same rule as 20261120230000_require_mfa).
create policy rooms_require_aal2_select on public.rooms
  as restrictive for select to authenticated using ((select private.is_aal2()));
create policy rooms_require_aal2_insert on public.rooms
  as restrictive for insert to authenticated with check ((select private.is_aal2()));
create policy rooms_require_aal2_update on public.rooms
  as restrictive for update to authenticated
  using ((select private.is_aal2())) with check ((select private.is_aal2()));
create policy rooms_require_aal2_delete on public.rooms
  as restrictive for delete to authenticated using ((select private.is_aal2()));
