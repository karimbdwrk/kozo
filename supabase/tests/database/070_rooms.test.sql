-- Rooms: tenant isolation, permissions, MFA and data rules.
begin;
select plan(22);

-- These checks are about mandatory two-factor authentication.
update private.platform_settings set require_mfa = true;

select tests.seed_two_centres();

-- Campuses and one room in B, created as postgres (bypasses RLS).
insert into public.campuses (organization_id, name, address_line1, postal_code, city)
values
  (tests.org_id('centre-a'), 'Campus A1', '1 rue A', '59000', 'Lille'),
  (tests.org_id('centre-a'), 'Campus A2', '2 rue A', '59000', 'Lille'),
  (tests.org_id('centre-a'), 'Campus A archivé', '3 rue A', '59000', 'Lille'),
  (tests.org_id('centre-b'), 'Campus B', '1 rue B', '75002', 'Paris');
update public.campuses set archived_at = now() where name = 'Campus A archivé';

insert into public.rooms (organization_id, campus_id, name)
select c.organization_id, c.id, 'Salle B' from public.campuses c where c.name = 'Campus B';

-- Campus id by name, bypassing RLS (to target another centre on purpose).
create function tests.campus(p_name text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.id from public.campuses c where c.name = p_name;
$$;
grant execute on function tests.campus(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Writes inside A
-- ---------------------------------------------------------------------------
select tests.authenticate_as('owner_a');
select lives_ok(
  $$ insert into public.rooms (organization_id, campus_id, name, capacity, is_accessible)
     values (tests.org_id('centre-a'), tests.campus('Campus A1'), 'Salle 1', 20, true) $$,
  'the owner of A creates a room');

select tests.authenticate_as('staff_a');
select lives_ok(
  $$ insert into public.rooms (organization_id, campus_id, name)
     values (tests.org_id('centre-a'), tests.campus('Campus A1'), 'Salle 2') $$,
  'admin_staff of A creates a room (default permission)');

select tests.authenticate_as('learner_a');
select is((select count(*) from public.rooms where organization_id = tests.org_id('centre-a')), 2::bigint,
  'a learner of A reads the rooms of A');
select throws_ok(
  $$ insert into public.rooms (organization_id, campus_id, name)
     values (tests.org_id('centre-a'), tests.campus('Campus A1'), 'x') $$,
  '42501', null, 'a learner cannot create a room');
update public.rooms set name = 'piratée' where organization_id = tests.org_id('centre-a');

select tests.authenticate_as('role_mgr');
select throws_ok(
  $$ insert into public.rooms (organization_id, campus_id, name)
     values (tests.org_id('centre-a'), tests.campus('Campus A1'), 'x') $$,
  '42501', null, 'a staff role without the rooms permission cannot create a room');

select tests.clear_authentication();
select is((select count(*) from public.rooms where name = 'piratée'), 0::bigint,
  'a learner cannot rename a room');

-- ---------------------------------------------------------------------------
-- Isolation between A and B
-- ---------------------------------------------------------------------------
select tests.authenticate_as('owner_a');
select is((select count(*) from public.rooms where organization_id = tests.org_id('centre-b')), 0::bigint,
  'A cannot read the rooms of B');
select throws_ok(
  $$ insert into public.rooms (organization_id, campus_id, name)
     values (tests.org_id('centre-b'), tests.campus('Campus B'), 'x') $$,
  '42501', null, 'A cannot create a room in B');
select throws_ok(
  $$ insert into public.rooms (organization_id, campus_id, name)
     values (tests.org_id('centre-a'), tests.campus('Campus B'), 'x') $$,
  '23503', null, 'A cannot attach its room to a campus of B');
select throws_ok(
  $$ update public.rooms set campus_id = tests.campus('Campus B') where name = 'Salle 1' $$,
  '23503', null, 'A cannot move its room to a campus of B');
update public.rooms set name = 'piratée' where organization_id = tests.org_id('centre-b');
delete from public.rooms where organization_id = tests.org_id('centre-b');
select throws_ok(
  $$ update public.rooms set organization_id = tests.org_id('centre-b') where name = 'Salle 1' $$,
  '42501', null, 'a room cannot be moved to another centre');

select tests.clear_authentication();
select is((select name from public.rooms where organization_id = tests.org_id('centre-b')), 'Salle B',
  'A cannot update or delete the room of B');

select tests.authenticate_as('multi');
select throws_ok(
  $$ insert into public.rooms (organization_id, campus_id, name)
     values (tests.org_id('centre-a'), tests.campus('Campus A1'), 'x') $$,
  '42501', null, 'multi cannot create a room in A, where they are a learner');

select tests.authenticate_as('nobody');
select is((select count(*) from public.rooms), 0::bigint, 'a user without membership reads no room');

select tests.authenticate_as('susp_a');
select is((select count(*) from public.rooms), 0::bigint, 'a suspended member reads no room');

select tests.authenticate_as('owner_a', 'aal1');
select is((select count(*) from public.rooms), 0::bigint, 'an aal1 session reads no room');

select tests.authenticate_as_anon();
select throws_ok($$ select count(*) from public.rooms $$, '42501', null, 'anon cannot read rooms');

-- ---------------------------------------------------------------------------
-- Data rules (as the owner of A)
-- ---------------------------------------------------------------------------
select tests.authenticate_as('owner_a');
select throws_ok(
  $$ insert into public.rooms (organization_id, campus_id, name)
     values (tests.org_id('centre-a'), tests.campus('Campus A1'), ' salle 1 ') $$,
  '23505', null, 'two active rooms of a campus cannot share a name');
select lives_ok(
  $$ insert into public.rooms (organization_id, campus_id, name)
     values (tests.org_id('centre-a'), tests.campus('Campus A2'), 'Salle 1') $$,
  'two campuses can each have a room with the same name');
select throws_ok(
  $$ insert into public.rooms (organization_id, campus_id, name)
     values (tests.org_id('centre-a'), tests.campus('Campus A archivé'), 'x') $$,
  '23514', null, 'no room can be added to an archived campus');
select throws_ok(
  $$ insert into public.rooms (organization_id, campus_id, name, capacity)
     values (tests.org_id('centre-a'), tests.campus('Campus A1'), 'x', 0) $$,
  '23514', null, 'the capacity is at least 1');

select tests.clear_authentication();
select throws_ok(
  $$ delete from public.campuses where name = 'Campus A1' $$,
  '23503', null, 'a campus with rooms cannot be deleted (it is archived instead)');

select * from finish();
rollback;
