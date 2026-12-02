-- Team management: e-mails, team list, assignable roles, invitation activation,
-- role changes. Isolation between centres A and B on each.
begin;
select plan(30);

-- These checks are about mandatory two-factor authentication.
update private.platform_settings set require_mfa = true;

select tests.seed_two_centres();

-- Membership id of a user in a centre.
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

-- ---------------------------------------------------------------------------
-- E-mail in profiles
-- ---------------------------------------------------------------------------
select is((select email from public.profiles where id = tests.uid('staff_a')), 'staff_a@test.local',
  'the profile carries the e-mail of the account');
-- (tests.uid() finds users by e-mail: target the account by its address here.)
update auth.users set email = 'New.Address@Test.local' where email = 'staff_a@test.local';
select is(
  (select p.email from public.profiles p join auth.users u on u.id = p.id
    where u.email = 'New.Address@Test.local'),
  'new.address@test.local',
  'a changed e-mail is copied to the profile, lower-cased');
update auth.users set email = 'staff_a@test.local' where email = 'New.Address@Test.local';

-- ---------------------------------------------------------------------------
-- Team list
-- ---------------------------------------------------------------------------
select tests.authenticate_as('staff_a');
select is(
  (select count(*) from public.team_members where organization_id = tests.org_id('centre-a')),
  (select count(*) from public.memberships where organization_id = tests.org_id('centre-a')),
  'a team manager of A sees every membership of A');
select is(
  (select role_system_key from public.team_members where user_id = tests.uid('learner_a')),
  'apprenant', 'a team manager sees the role of each member');
select is(
  (select email from public.team_members where user_id = tests.uid('learner_a')),
  'learner_a@test.local', 'a team manager sees the e-mail of each member');
select is((select count(*) from public.team_members where organization_id = tests.org_id('centre-b')), 0::bigint,
  'a team manager of A sees nothing of the team of B');
select is((select count(*) from public.profiles where email = 'owner_b@test.local'), 0::bigint,
  'a team manager of A cannot find the e-mail of a member of B');

select tests.authenticate_as('learner_a');
select is((select count(*) from public.team_members), 1::bigint,
  'a learner only sees their own membership');

select tests.authenticate_as('staff_a', 'aal1');
select is((select count(*) from public.team_members), 0::bigint, 'an aal1 session sees no team member');

-- ---------------------------------------------------------------------------
-- Assignable roles
-- ---------------------------------------------------------------------------
select tests.authenticate_as('owner_a');
select is(
  (select count(*) from public.assignable_role_ids(tests.org_id('centre-a'))),
  (select count(*) from public.roles where organization_id = tests.org_id('centre-a')),
  'the owner can hand out every role of the centre');
select is((select count(*) from public.assignable_role_ids(tests.org_id('centre-b'))), 0::bigint,
  'nobody gets assignable roles in another centre');

select tests.authenticate_as('staff_a');
select ok(
  tests.role_id('centre-a', 'apprenant') in (select public.assignable_role_ids(tests.org_id('centre-a'))),
  'admin_staff can hand out the learner role');
select ok(
  tests.role_id('centre-a', 'direction') not in (select public.assignable_role_ids(tests.org_id('centre-a'))),
  'admin_staff cannot hand out the owner role');

select tests.authenticate_as('learner_a');
select is((select count(*) from public.assignable_role_ids(tests.org_id('centre-a'))), 0::bigint,
  'a learner cannot hand out any role');

-- ---------------------------------------------------------------------------
-- Inviting (membership insert, status invited)
-- ---------------------------------------------------------------------------
select tests.clear_authentication();
select tests.create_user('invitee');

select tests.authenticate_as('staff_a');
select lives_ok(
  $$ insert into public.memberships (organization_id, user_id, role_id, status)
     values (tests.org_id('centre-a'), tests.uid('invitee'), tests.role_id('centre-a', 'apprenant'), 'invited') $$,
  'admin_staff invites a learner');
select throws_ok(
  $$ insert into public.memberships (organization_id, user_id, role_id, status)
     values (tests.org_id('centre-a'), tests.uid('invitee'), tests.role_id('centre-a', 'direction'), 'invited') $$,
  '42501', null, 'admin_staff cannot invite someone as owner');
select throws_ok(
  $$ insert into public.memberships (organization_id, user_id, role_id, status)
     values (tests.org_id('centre-b'), tests.uid('invitee'), tests.role_id('centre-b', 'apprenant'), 'invited') $$,
  '42501', null, 'A cannot invite someone into B');

-- ---------------------------------------------------------------------------
-- Activation on first sign-in with MFA
-- ---------------------------------------------------------------------------
select tests.authenticate_as('invitee', 'aal1');
select is(public.activate_my_invitations(), 0, 'an aal1 session activates nothing');

select tests.authenticate_as('invitee');
select is(public.activate_my_invitations(), 1, 'the invited user activates their invitation');

select tests.authenticate_as('susp_a');
select is(public.activate_my_invitations(), 0, 'a suspended membership is not reactivated');

select tests.clear_authentication();
select is((select status::text from public.memberships where id = tests.membership('invitee', 'centre-a')), 'active',
  'the invitation is now active');
select is((select status::text from public.memberships where id = tests.membership('susp_a', 'centre-a')), 'suspended',
  'the suspended membership stays suspended');

-- ---------------------------------------------------------------------------
-- Changing a member's role
-- ---------------------------------------------------------------------------
select tests.authenticate_as('owner_a');
select lives_ok(
  $$ select public.change_member_role(tests.membership('learner_a', 'centre-a'), tests.role_id('centre-a', 'formateur')) $$,
  'the owner turns a learner into a trainer');
select throws_ok(
  $$ select public.change_member_role(tests.membership('owner_a', 'centre-a'), tests.role_id('centre-a', 'admin_staff')) $$,
  'P0001', null, 'the last owner cannot demote themselves');
select throws_ok(
  $$ select public.change_member_role(tests.membership('owner_b', 'centre-b'), tests.role_id('centre-b', 'apprenant')) $$,
  '42501', null, 'A cannot change a role in B');
select throws_ok(
  $$ select public.change_member_role(tests.membership('staff_a', 'centre-a'), tests.role_id('centre-b', 'apprenant')) $$,
  '42501', null, 'a role of B cannot be given in A');
select throws_ok(
  $$ select public.change_member_role(tests.membership('staff_a', 'centre-a'), tests.role_id('centre-a', 'entreprise_tuteur')) $$,
  '23514', null, 'a company role requires a company');

select tests.authenticate_as('staff_a');
select throws_ok(
  $$ select public.change_member_role(tests.membership('owner_a', 'centre-a'), tests.role_id('centre-a', 'apprenant')) $$,
  '42501', null, 'admin_staff cannot change the role of an owner');
select throws_ok(
  $$ select public.change_member_role(tests.membership('learner_a', 'centre-a'), tests.role_id('centre-a', 'direction')) $$,
  '42501', null, 'admin_staff cannot make someone owner');

select tests.authenticate_as('owner_a', 'aal1');
select throws_ok(
  $$ select public.change_member_role(tests.membership('learner_a', 'centre-a'), tests.role_id('centre-a', 'apprenant')) $$,
  '42501', null, 'an aal1 session cannot change a role');

select * from finish();
rollback;
