-- Team managers can correct the first and last name of a member of their centre.
-- Profiles are only writable by their owner (profiles_update policy), so this
-- function applies the team rules explicitly: MFA, team:update in the centre
-- of the membership, and a role the caller may manage (never an owner unless
-- the caller is an owner). Only the two name columns are written.
-- Note: a profile is shared by every centre the person belongs to.

create function public.update_member_name(
  p_membership_id uuid,
  p_first_name text,
  p_last_name text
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
     or not private.can_assign_role(v_membership.role_id) then
    raise exception 'membership_forbidden' using errcode = '42501';
  end if;

  -- Same limits as the profiles table (check constraints), names required.
  if char_length(btrim(coalesce(p_first_name, ''))) not between 1 and 100
     or char_length(btrim(coalesce(p_last_name, ''))) not between 1 and 100 then
    raise exception 'member_name_invalid' using errcode = '22023';
  end if;

  update public.profiles
     set first_name = btrim(p_first_name),
         last_name = btrim(p_last_name)
   where id = v_membership.user_id;
end;
$$;

revoke all on function public.update_member_name(uuid, text, text) from public, anon;
grant execute on function public.update_member_name(uuid, text, text) to authenticated;
