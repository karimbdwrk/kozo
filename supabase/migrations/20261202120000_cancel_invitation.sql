-- Cancelling a pending invitation.
-- Allowed to whoever may invite (team:create), for a role they may hand out,
-- and only while the membership is still "invited". Removing an active member
-- stays a team:delete action (memberships_delete policy).
-- Returns the invited user's id so the server can delete an account that was
-- created for this invitation and never used (Supabase Auth, server side).

create function public.cancel_invitation(p_membership_id uuid)
returns uuid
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

  -- Same answer for "does not exist", "not yours" and "not pending": no probing.
  if not found
     or v_membership.status <> 'invited'
     or v_membership.organization_id not in (
       select private.org_ids_with_permission('team', 'create')
     )
     or not private.can_assign_role(v_membership.role_id) then
    raise exception 'invitation_forbidden' using errcode = '42501';
  end if;

  delete from public.memberships where id = p_membership_id;
  return v_membership.user_id;
end;
$$;

revoke all on function public.cancel_invitation(uuid) from public, anon;
grant execute on function public.cancel_invitation(uuid) to authenticated;
