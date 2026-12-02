-- Cancelling a pending invitation: who may, and what can never be cancelled.
begin;
select plan(9);

-- These checks are about mandatory two-factor authentication.
update private.platform_settings set require_mfa = true;

select tests.seed_two_centres();
select tests.create_user('invitee_a');
select tests.create_user('invitee_b');

insert into public.memberships (organization_id, user_id, role_id, status)
values
  (tests.org_id('centre-a'), tests.uid('invitee_a'), tests.role_id('centre-a', 'apprenant'), 'invited'),
  (tests.org_id('centre-b'), tests.uid('invitee_b'), tests.role_id('centre-b', 'apprenant'), 'invited');

create function tests.membership(p_key text, p_slug text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id from public.memberships m
   where m.user_id = tests.uid(p_key) and m.organization_id = tests.org_id(p_slug);
$$;
grant execute on function tests.membership(text, text) to authenticated;

select tests.authenticate_as('learner_a');
select throws_ok(
  $$ select public.cancel_invitation(tests.membership('invitee_a', 'centre-a')) $$,
  '42501', null, 'a learner cannot cancel an invitation');

select tests.authenticate_as('staff_a', 'aal1');
select throws_ok(
  $$ select public.cancel_invitation(tests.membership('invitee_a', 'centre-a')) $$,
  '42501', null, 'an aal1 session cannot cancel an invitation');

select tests.authenticate_as('staff_a');
select throws_ok(
  $$ select public.cancel_invitation(tests.membership('invitee_b', 'centre-b')) $$,
  '42501', null, 'A cannot cancel an invitation of B');
select throws_ok(
  $$ select public.cancel_invitation(tests.membership('learner_a', 'centre-a')) $$,
  '42501', null, 'an active membership is not an invitation');
select throws_ok(
  $$ select public.cancel_invitation(gen_random_uuid()) $$,
  '42501', null, 'an unknown id gets the same answer');
select is(
  public.cancel_invitation(tests.membership('invitee_a', 'centre-a')),
  tests.uid('invitee_a'),
  'admin_staff (team:create) cancels a pending invitation and gets the user id');

select tests.clear_authentication();
select is((select count(*) from public.memberships where user_id = tests.uid('invitee_a')), 0::bigint,
  'the invitation is gone');
select is((select count(*) from public.memberships where user_id = tests.uid('invitee_b')), 1::bigint,
  'the invitation of B is untouched');
select ok(exists (select 1 from auth.users where id = tests.uid('invitee_a')),
  'the account itself is kept by the database (the server decides)');

select * from finish();
rollback;
