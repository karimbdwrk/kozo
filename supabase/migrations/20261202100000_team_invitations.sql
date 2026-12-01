-- Team management: member e-mails, invitation activation, role changes and
-- the team list view.

-- ---------------------------------------------------------------------------
-- 1. E-mail in profiles (kept in sync with auth.users).
-- Visible like the rest of the profile: to the user, and to members holding
-- team:read in a centre the user belongs to (private.visible_profile_ids).
-- Stored lower-cased so lookups by e-mail are exact.
-- ---------------------------------------------------------------------------
alter table public.profiles add column email text check (char_length(email) <= 320);

update public.profiles p
   set email = lower(u.email)
  from auth.users u
 where u.id = p.id;

create unique index profiles_email_idx on public.profiles (email);

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, first_name, last_name, email)
  values (
    new.id,
    left(btrim(coalesce(new.raw_user_meta_data ->> 'first_name', '')), 100),
    left(btrim(coalesce(new.raw_user_meta_data ->> 'last_name', '')), 100),
    lower(new.email)
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create function private.sync_profile_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = lower(new.email) where id = new.id;
  return new;
end;
$$;

revoke all on function private.sync_profile_email() from public, anon, authenticated;

create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function private.sync_profile_email();

-- ---------------------------------------------------------------------------
-- 2. Roles readable by team managers: they pick a role when inviting and see
-- each member's role. (roles:read stays required to see the CRUD grid.)
-- ---------------------------------------------------------------------------
create policy roles_select_team on public.roles
  for select to authenticated
  using (organization_id in (select private.org_ids_with_permission('team', 'read')));

-- Roles the current user may hand out in a centre (empty without team:create).
create function public.assignable_role_ids(p_org uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.id
    from public.roles r
   where r.organization_id = p_org
     and (select private.is_aal2())
     and p_org in (select private.org_ids_with_permission('team', 'create'))
     and private.can_assign_role(r.id);
$$;

revoke all on function public.assignable_role_ids(uuid) from public, anon;
grant execute on function public.assignable_role_ids(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Invitation activation: on their first sign-in with MFA, the invited user
-- turns THEIR OWN invited memberships to active. Suspended ones stay suspended.
-- ---------------------------------------------------------------------------
create function public.activate_my_invitations()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  if (select auth.uid()) is null or not (select private.is_aal2()) then
    return 0;
  end if;

  update public.memberships
     set status = 'active'
   where user_id = (select auth.uid())
     and status = 'invited';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.activate_my_invitations() from public, anon;
grant execute on function public.activate_my_invitations() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Changing a member's role.
-- role_id is not a grantable column (memberships only let clients update
-- status): this function applies the same rules as the memberships policies,
-- plus the last-owner rule for a demotion, in one transaction.
-- ---------------------------------------------------------------------------
create function public.change_member_role(
  p_membership_id uuid,
  p_role_id uuid,
  p_company_id uuid default null,
  p_funder_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.memberships;
begin
  if not (select private.is_aal2()) then
    raise exception 'mfa_required' using errcode = '42501';
  end if;

  select * into v_membership from public.memberships m where m.id = p_membership_id;

  -- Same answer for "does not exist" and "not yours": no probing.
  if not found
     or v_membership.organization_id not in (
       select private.org_ids_with_permission('team', 'update')
     )
     or not exists (
       select 1 from public.roles r
        where r.id = p_role_id
          and r.organization_id = v_membership.organization_id
     )
     or not private.can_assign_role(v_membership.role_id)
     or not private.can_assign_role(p_role_id) then
    raise exception 'membership_forbidden' using errcode = '42501';
  end if;

  if private.is_owner_role(v_membership.role_id)
     and not private.is_owner_role(p_role_id)
     and not private.org_has_other_active_owner(v_membership.organization_id, v_membership.id) then
    raise exception 'last_owner' using errcode = 'P0001';
  end if;

  -- The composite foreign key rejects a role, company or funder of another
  -- centre; check_membership_scope validates the company/funder scope.
  update public.memberships
     set role_id = p_role_id,
         company_id = p_company_id,
         funder_id = p_funder_id
   where id = p_membership_id;
end;
$$;

revoke all on function public.change_member_role(uuid, uuid, uuid, uuid) from public, anon;
grant execute on function public.change_member_role(uuid, uuid, uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Team list: memberships with the member's name, e-mail and role.
-- security_invoker: the caller's RLS applies to every underlying table, so a
-- row is only visible to whoever could read the membership itself.
-- ---------------------------------------------------------------------------
create view public.team_members
with (security_invoker = true)
as
select
  m.id,
  m.organization_id,
  m.user_id,
  m.status,
  m.created_at,
  m.role_id,
  r.name as role_name,
  r.system_key as role_system_key,
  r.kind as role_kind,
  r.is_owner as role_is_owner,
  m.company_id,
  m.funder_id,
  p.first_name,
  p.last_name,
  p.email
from public.memberships m
join public.roles r on r.id = m.role_id
left join public.profiles p on p.id = m.user_id;

revoke all on public.team_members from anon, authenticated;
grant select on public.team_members to authenticated;
