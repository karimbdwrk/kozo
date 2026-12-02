-- Correcting a member's name: who may, and the limits.
begin;
select plan(9);

-- These checks are about mandatory two-factor authentication.
update private.platform_settings set require_mfa = true;

select tests.seed_two_centres();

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

select tests.authenticate_as('owner_a');
select lives_ok(
  $$ select public.update_member_name(tests.membership('learner_a', 'centre-a'), ' Léa ', 'Martin') $$,
  'the owner corrects the name of a learner');
select throws_ok(
  $$ select public.update_member_name(tests.membership('owner_b', 'centre-b'), 'X', 'Y') $$,
  '42501', null, 'A cannot rename a member of B');
select throws_ok(
  $$ select public.update_member_name(tests.membership('learner_a', 'centre-a'), ' ', 'Martin') $$,
  '22023', null, 'a first name is required');
select throws_ok(
  $$ select public.update_member_name(gen_random_uuid(), 'X', 'Y') $$,
  '42501', null, 'an unknown membership gets the same answer');

select tests.authenticate_as('staff_a');
select throws_ok(
  $$ select public.update_member_name(tests.membership('owner_a', 'centre-a'), 'X', 'Y') $$,
  '42501', null, 'admin_staff cannot rename an owner');

select tests.authenticate_as('learner_a');
select throws_ok(
  $$ select public.update_member_name(tests.membership('staff_a', 'centre-a'), 'X', 'Y') $$,
  '42501', null, 'a learner cannot rename anyone');

select tests.authenticate_as('owner_a', 'aal1');
select throws_ok(
  $$ select public.update_member_name(tests.membership('learner_a', 'centre-a'), 'X', 'Y') $$,
  '42501', null, 'an aal1 session cannot rename');

select tests.clear_authentication();
select is(
  (select first_name || ' ' || last_name from public.profiles where id = tests.uid('learner_a')),
  'Léa Martin', 'the name is trimmed and saved');
select is(
  (select first_name from public.profiles where id = tests.uid('owner_a')),
  'owner_a', 'the owner name is untouched');

select * from finish();
rollback;
