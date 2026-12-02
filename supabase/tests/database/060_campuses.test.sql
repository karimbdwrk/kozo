-- Campuses: tenant isolation, permissions, MFA and data rules.
begin;
select plan(27);

-- These checks are about mandatory two-factor authentication.
update private.platform_settings set require_mfa = true;

select tests.seed_two_centres();

-- A campus in B, created as postgres (bypasses RLS).
insert into public.campuses (organization_id, name, address_line1, postal_code, city)
values (tests.org_id('centre-b'), 'Campus B', '1 rue B', '75002', 'Paris');

-- ---------------------------------------------------------------------------
-- Writes inside A
-- ---------------------------------------------------------------------------
select tests.authenticate_as('owner_a');
select lives_ok(
  $$ insert into public.campuses (organization_id, name, address_line1, postal_code, city)
     values (tests.org_id('centre-a'), 'Campus Nord', '1 rue A', '59000', 'Lille') $$,
  'the owner of A creates a campus');

select tests.authenticate_as('staff_a');
select lives_ok(
  $$ insert into public.campuses (organization_id, name, address_line1, postal_code, city)
     values (tests.org_id('centre-a'), 'Campus Sud', '2 rue A', '13001', 'Marseille') $$,
  'admin_staff of A creates a campus (default permission)');

select tests.authenticate_as('learner_a');
select is((select count(*) from public.campuses where organization_id = tests.org_id('centre-a')), 2::bigint,
  'a learner of A reads the campuses of A');
select throws_ok(
  $$ insert into public.campuses (organization_id, name, address_line1, postal_code, city)
     values (tests.org_id('centre-a'), 'x', 'x', '75001', 'Paris') $$,
  '42501', null, 'a learner cannot create a campus');
update public.campuses set name = 'piraté' where organization_id = tests.org_id('centre-a');

select tests.authenticate_as('role_mgr');
select throws_ok(
  $$ insert into public.campuses (organization_id, name, address_line1, postal_code, city)
     values (tests.org_id('centre-a'), 'x', 'x', '75001', 'Paris') $$,
  '42501', null, 'a staff role without the campuses permission cannot create a campus');

select tests.clear_authentication();
select is((select count(*) from public.campuses where name = 'piraté'), 0::bigint,
  'a learner cannot rename a campus');

-- ---------------------------------------------------------------------------
-- Isolation between A and B
-- ---------------------------------------------------------------------------
select tests.authenticate_as('owner_a');
select is((select count(*) from public.campuses where organization_id = tests.org_id('centre-b')), 0::bigint,
  'A cannot read the campuses of B');
select throws_ok(
  $$ insert into public.campuses (organization_id, name, address_line1, postal_code, city)
     values (tests.org_id('centre-b'), 'x', 'x', '75001', 'Paris') $$,
  '42501', null, 'A cannot create a campus in B');
update public.campuses set name = 'piraté' where organization_id = tests.org_id('centre-b');
delete from public.campuses where organization_id = tests.org_id('centre-b');
select throws_ok(
  $$ update public.campuses set organization_id = tests.org_id('centre-b')
      where organization_id = tests.org_id('centre-a') $$,
  '42501', null, 'a campus cannot be moved to another centre');

select tests.clear_authentication();
select is((select name from public.campuses where organization_id = tests.org_id('centre-b')), 'Campus B',
  'A cannot update or delete the campus of B');

-- multi: learner in A, admin_staff in B. Permissions are per centre.
select tests.authenticate_as('multi');
select lives_ok(
  $$ insert into public.campuses (organization_id, name, address_line1, postal_code, city)
     values (tests.org_id('centre-b'), 'Campus B2', '3 rue B', '69001', 'Lyon') $$,
  'multi creates a campus in B, where they are admin_staff');
select throws_ok(
  $$ insert into public.campuses (organization_id, name, address_line1, postal_code, city)
     values (tests.org_id('centre-a'), 'x', 'x', '75001', 'Paris') $$,
  '42501', null, 'multi cannot create a campus in A, where they are a learner');

select tests.authenticate_as('nobody');
select is((select count(*) from public.campuses), 0::bigint, 'a user without membership reads no campus');

select tests.authenticate_as('susp_a');
select is((select count(*) from public.campuses), 0::bigint, 'a suspended member reads no campus');

select tests.authenticate_as('owner_a', 'aal1');
select is((select count(*) from public.campuses), 0::bigint, 'an aal1 session reads no campus');

select tests.authenticate_as_anon();
select throws_ok($$ select count(*) from public.campuses $$, '42501', null, 'anon cannot read campuses');

-- ---------------------------------------------------------------------------
-- Data rules (as the owner of A)
-- ---------------------------------------------------------------------------
select tests.clear_authentication();
update public.organizations set siren = '123456789' where slug = 'centre-a';

select tests.authenticate_as('owner_a');
select throws_ok(
  $$ insert into public.campuses (organization_id, name, address_line1, postal_code, city, siret)
     values (tests.org_id('centre-a'), 'x', 'x', '75001', 'Paris', '12345678900000') $$,
  '23514', null, 'a SIRET with a wrong key is rejected');
select throws_ok(
  $$ insert into public.campuses (organization_id, name, address_line1, postal_code, city, siret)
     values (tests.org_id('centre-a'), 'x', 'x', '75001', 'Paris', '98765432100007') $$,
  '23514', null, 'a SIRET that does not start with the centre SIREN is rejected');
select lives_ok(
  $$ insert into public.campuses (organization_id, name, address_line1, postal_code, city, siret)
     values (tests.org_id('centre-a'), 'Campus Paris', '4 rue A', '75001', 'Paris', '12345678900007') $$,
  'a valid SIRET of the centre SIREN is accepted');
select throws_ok(
  $$ insert into public.campuses (organization_id, name, address_line1, postal_code, city)
     values (tests.org_id('centre-a'), ' campus nord ', 'x', '59000', 'Lille') $$,
  '23505', null, 'two active campuses of a centre cannot share a name');
update public.campuses set archived_at = now() where name = 'Campus Nord';
select lives_ok(
  $$ insert into public.campuses (organization_id, name, address_line1, postal_code, city)
     values (tests.org_id('centre-a'), 'Campus Nord', '5 rue A', '59000', 'Lille') $$,
  'the name of an archived campus can be reused');
select throws_ok(
  $$ insert into public.campuses (organization_id, name, address_line1, postal_code, city, attendance_radius_m)
     values (tests.org_id('centre-a'), 'x', 'x', '75001', 'Paris', 10) $$,
  '23514', null, 'the attendance radius has a minimum');
select throws_ok(
  $$ insert into public.campuses (organization_id, name, address_line1, postal_code, city, latitude)
     values (tests.org_id('centre-a'), 'x', 'x', '75001', 'Paris', 48.85) $$,
  '23514', null, 'latitude and longitude go together');
select throws_ok(
  $$ insert into public.campuses (organization_id, name, address_line1, postal_code, city)
     values (tests.org_id('centre-a'), 'x', 'x', '7500', 'Paris') $$,
  '23514', null, 'the postal code has 5 digits');

select tests.clear_authentication();
select ok(private.is_valid_siret('35600000000048'), 'La Poste head office follows the Luhn rule');
select ok(private.is_valid_siret('35600000000010'), 'La Poste establishments use the sum-of-digits rule');

-- New centres get the campuses/rooms permissions for admin_staff.
select tests.create_user('new_owner');
select public.create_organization(tests.uid('new_owner'), 'Centre C', 'centre-c');
select is(
  (select count(*) from public.role_permissions
    where role_id = tests.role_id('centre-c', 'admin_staff')
      and resource in ('campuses', 'rooms')),
  8::bigint,
  'a new centre grants campuses and rooms to admin_staff');

select * from finish();
rollback;
