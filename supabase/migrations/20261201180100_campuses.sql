-- Campuses: the addresses of a centre ("campus" in the UI).
-- Hierarchy: organization (centre) -> campus -> room.
--
-- A campus carries its SIRET (establishment number) and the position used to
-- check attendance scans (latitude/longitude + radius). The campus position is
-- a business address, not personal data. Learners' positions are never stored.
--
-- Campuses are archived, not deleted, so past sessions and attendance keep
-- their campus. The UI only archives; delete stays possible for a campus that
-- nothing references yet (future foreign keys will restrict it).

-- ---------------------------------------------------------------------------
-- SIRET check: 14 digits + Luhn key.
-- La Poste establishments (SIREN 356000000) use another rule: the sum of the
-- digits is a multiple of 5 (except the head office, which follows Luhn).
-- ---------------------------------------------------------------------------
create function private.is_valid_siret(p_siret text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_siret ~ '^[0-9]{14}$'
     and case
       when left(p_siret, 9) = '356000000' and p_siret <> '35600000000048' then
         (select sum(substr(p_siret, i, 1)::integer) from generate_series(1, 14) as i) % 5 = 0
       else
         (
           select sum(
             case
               -- From the right, every second digit is doubled: with 14 digits,
               -- that is every odd position from the left.
               when i % 2 = 1 then
                 case when substr(p_siret, i, 1)::integer * 2 > 9
                   then substr(p_siret, i, 1)::integer * 2 - 9
                   else substr(p_siret, i, 1)::integer * 2
                 end
               else substr(p_siret, i, 1)::integer
             end
           )
             from generate_series(1, 14) as i
         ) % 10 = 0
     end;
$$;

-- ---------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------
create table public.campuses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  -- French addresses only in V1 (5-digit postal code, mainland and overseas).
  address_line1 text not null check (char_length(btrim(address_line1)) between 1 and 200),
  address_line2 text check (char_length(address_line2) <= 200),
  postal_code text not null check (postal_code ~ '^[0-9]{5}$'),
  city text not null check (char_length(btrim(city)) between 1 and 120),
  siret text check (private.is_valid_siret(siret)),
  latitude double precision check (latitude between -90 and 90),
  longitude double precision check (longitude between -180 and 180),
  attendance_radius_m integer not null default 200 check (attendance_radius_m between 50 and 5000),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id),
  -- Unique within the centre only: a global constraint would tell a centre
  -- that another Kozo customer uses this SIRET.
  unique (organization_id, siret),
  check ((latitude is null) = (longitude is null))
);

create index campuses_organization_id_idx on public.campuses (organization_id);

-- Two active campuses of a centre cannot share a name.
create unique index campuses_active_name_idx
  on public.campuses (organization_id, lower(btrim(name)))
  where archived_at is null;

create trigger set_updated_at before update on public.campuses
  for each row execute function private.set_updated_at();

-- A campus SIRET starts with its centre's SIREN (when the SIREN is known).
create function private.check_campus_siret()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_siren text;
begin
  if new.siret is null then
    return new;
  end if;

  select o.siren into v_siren from public.organizations o where o.id = new.organization_id;

  if v_siren is not null and left(new.siret, 9) <> v_siren then
    raise exception 'campus_siret_mismatch: the SIRET must start with the centre SIREN'
      using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger check_campus_siret before insert or update of siret, organization_id
  on public.campuses
  for each row execute function private.check_campus_siret();

-- A campus never moves to another centre.
create function private.protect_campus_organization()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.organization_id is distinct from old.organization_id then
    raise exception 'campus_organization_immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger protect_campus_organization before update on public.campuses
  for each row execute function private.protect_campus_organization();

-- ---------------------------------------------------------------------------
-- RLS
-- Read: every active member of the centre (learners and trainers need the
-- address of their sessions). Write: the "campuses" permission (owner, or a
-- staff role granted it).
-- ---------------------------------------------------------------------------
alter table public.campuses enable row level security;

-- Start from nothing (Supabase grants everything on new tables by default).
revoke all on public.campuses from anon, authenticated;

grant select on public.campuses to authenticated;
grant insert (
  organization_id, name, address_line1, address_line2, postal_code, city, siret,
  latitude, longitude, attendance_radius_m
) on public.campuses to authenticated;
grant update (
  name, address_line1, address_line2, postal_code, city, siret,
  latitude, longitude, attendance_radius_m, archived_at
) on public.campuses to authenticated;
grant delete on public.campuses to authenticated;

create policy campuses_select on public.campuses
  for select to authenticated
  using (organization_id in (select private.user_org_ids()));

create policy campuses_insert on public.campuses
  for insert to authenticated
  with check (organization_id in (select private.org_ids_with_permission('campuses', 'create')));

create policy campuses_update on public.campuses
  for update to authenticated
  using (organization_id in (select private.org_ids_with_permission('campuses', 'update')))
  with check (organization_id in (select private.org_ids_with_permission('campuses', 'update')));

create policy campuses_delete on public.campuses
  for delete to authenticated
  using (organization_id in (select private.org_ids_with_permission('campuses', 'delete')));

-- MFA is mandatory (same rule as 20261120230000_require_mfa).
create policy campuses_require_aal2_select on public.campuses
  as restrictive for select to authenticated using ((select private.is_aal2()));
create policy campuses_require_aal2_insert on public.campuses
  as restrictive for insert to authenticated with check ((select private.is_aal2()));
create policy campuses_require_aal2_update on public.campuses
  as restrictive for update to authenticated
  using ((select private.is_aal2())) with check ((select private.is_aal2()));
create policy campuses_require_aal2_delete on public.campuses
  as restrictive for delete to authenticated using ((select private.is_aal2()));

-- ---------------------------------------------------------------------------
-- Default permissions: admin_staff manages campuses and rooms
-- (the owner role "direction" has every permission implicitly).
-- TODO: valider avec toi les droits par défaut de chaque rôle (modifiables ensuite par le centre).
-- ---------------------------------------------------------------------------

-- Existing centres.
insert into public.role_permissions (organization_id, role_id, resource, action)
select r.organization_id, r.id, res.resource, act.action
  from public.roles r
 cross join (values ('campuses'::public.permission_resource), ('rooms')) as res (resource)
 cross join (values ('create'::public.permission_action), ('read'), ('update'), ('delete')) as act (action)
 where r.system_key = 'admin_staff'
on conflict (role_id, resource, action) do nothing;

-- New centres: same grid as before, plus campuses/rooms for admin_staff.
create or replace function private.seed_default_roles(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role record;
  v_role_id uuid;
begin
  for v_role in
    select *
      from (
        values
          ('direction', 'staff'::public.role_kind, true),
          ('pedagogique', 'staff', false),
          ('admin_staff', 'staff', false),
          ('commercial', 'staff', false),
          ('comptabilite', 'staff', false),
          ('qualite', 'staff', false),
          ('referent_handicap', 'staff', false),
          ('formateur', 'trainer', false),
          ('apprenant', 'learner', false),
          ('entreprise_admin', 'company', false),
          ('entreprise_rh', 'company', false),
          ('entreprise_tuteur', 'company', false),
          ('entreprise_comptabilite', 'company', false),
          ('financeur', 'funder', false)
      ) as t (key, kind, is_owner)
  loop
    insert into public.roles (organization_id, name, kind, system_key, is_owner)
    values (p_org, v_role.key, v_role.kind, v_role.key, v_role.is_owner)
    returning id into v_role_id;

    -- CRUD grid for staff roles (owner = everything, implicitly).
    -- Trainer / learner / company / funder access comes from scoped policies
    -- added with each module (e.g. a trainer only sees their own sessions).
    insert into public.role_permissions (organization_id, role_id, resource, action)
    select p_org, v_role_id, g.resource, g.action
      from (
        select r::public.permission_resource as resource, a::public.permission_action as action
          from (
            values
              ('pedagogique', array['planning', 'attendance', 'documents', 'evaluations', 'quality'], array['create', 'read', 'update', 'delete']),
              ('pedagogique', array['team', 'companies', 'funders', 'news'], array['read']),
              ('admin_staff', array['planning', 'attendance', 'documents', 'companies', 'funders', 'news', 'campuses', 'rooms'], array['create', 'read', 'update', 'delete']),
              ('admin_staff', array['team'], array['create', 'read', 'update']),
              ('commercial', array['crm', 'companies'], array['create', 'read', 'update', 'delete']),
              ('commercial', array['planning', 'funders'], array['read']),
              ('comptabilite', array['billing'], array['create', 'read', 'update', 'delete']),
              ('comptabilite', array['companies', 'funders', 'crm', 'planning', 'attendance', 'subscription'], array['read']),
              ('qualite', array['quality'], array['create', 'read', 'update', 'delete']),
              ('qualite', array['planning', 'attendance', 'documents', 'evaluations', 'team'], array['read']),
              ('referent_handicap', array['planning', 'attendance'], array['read'])
          ) as d (key, resources, actions)
          cross join lateral unnest(d.resources) as r
          cross join lateral unnest(d.actions) as a
         where d.key = v_role.key
      ) as g;
  end loop;
end;
$$;

revoke all on function private.seed_default_roles(uuid) from public, anon, authenticated;
-- Used by the campuses CHECK constraint, evaluated with the caller's privileges.
revoke all on function private.is_valid_siret(text) from public, anon;
grant execute on function private.is_valid_siret(text) to authenticated, service_role;
revoke all on function private.check_campus_siret() from public, anon, authenticated;
