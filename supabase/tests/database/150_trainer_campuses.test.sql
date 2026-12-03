-- Trainers attached to campuses, and only trainers as the trainer of a cours.
begin;
select plan(13);

select tests.seed_two_centres();
select tests.create_user('trainer_a');
select tests.create_user('trainer_b');

insert into public.memberships (organization_id, user_id, role_id, status)
values
  (tests.org_id('centre-a'), tests.uid('trainer_a'), tests.role_id('centre-a', 'formateur'), 'active'),
  (tests.org_id('centre-b'), tests.uid('trainer_b'), tests.role_id('centre-b', 'formateur'), 'active');

insert into public.campuses (organization_id, name, address_line1, postal_code, city) values
  (tests.org_id('centre-a'), 'Campus A', '1 rue A', '59000', 'Lille'),
  (tests.org_id('centre-b'), 'Campus B', '1 rue B', '75001', 'Paris');
insert into public.trainings (organization_id, name) values (tests.org_id('centre-a'), 'Bureautique');
insert into public.cohorts (organization_id, training_id, name)
select organization_id, id, 'Groupe A' from public.trainings;

create function tests.membership(p_key text)
returns uuid language sql security definer set search_path = '' as $$
  select id from public.memberships where user_id = tests.uid(p_key) limit 1
$$;
create function tests.campus(p_name text)
returns uuid language sql security definer set search_path = '' as $$
  select id from public.campuses where name = p_name
$$;
-- Rows removed by the current user (RLS decides).
create function tests.delete_links()
returns bigint language sql as $$
  with d as (delete from public.campus_trainers returning 1) select count(*) from d
$$;
grant execute on all functions in schema tests to authenticated;

-- campus_trainers ------------------------------------------------------------
select tests.authenticate_as('owner_a');
select lives_ok(
  $$ insert into public.campus_trainers (organization_id, campus_id, membership_id)
     values (tests.org_id('centre-a'), tests.campus('Campus A'), tests.membership('trainer_a')) $$,
  'a campus manager attaches a trainer to a campus');
select throws_ok(
  $$ insert into public.campus_trainers (organization_id, campus_id, membership_id)
     values (tests.org_id('centre-a'), tests.campus('Campus A'), tests.membership('staff_a')) $$,
  '23514', 'campus_trainer_not_trainer', 'only a trainer can be attached to a campus');
select throws_ok(
  $$ insert into public.campus_trainers (organization_id, campus_id, membership_id)
     values (tests.org_id('centre-b'), tests.campus('Campus B'), tests.membership('trainer_b')) $$,
  '42501', null, 'nothing can be attached in another centre');
select throws_ok(
  $$ insert into public.campus_trainers (organization_id, campus_id, membership_id)
     values (tests.org_id('centre-a'), tests.campus('Campus B'), tests.membership('trainer_a')) $$,
  '23503', null, 'a campus of another centre cannot be used');

select tests.authenticate_as('trainer_a');
select is((select count(*) from public.campus_trainers), 1::bigint, 'the trainer sees their campus');
select throws_ok(
  $$ insert into public.campus_trainers (organization_id, campus_id, membership_id)
     values (tests.org_id('centre-a'), tests.campus('Campus A'), tests.membership('trainer_a')) $$,
  '42501', null, 'a trainer cannot attach themselves');
select is(
  tests.delete_links(),
  0::bigint, 'a trainer cannot remove a link');

select tests.authenticate_as('owner_b');
select is((select count(*) from public.campus_trainers), 0::bigint, 'centre B sees no link of A');
select is(
  tests.delete_links(),
  0::bigint, 'centre B cannot remove links of A');

select tests.authenticate_as('owner_a');
select is(
  tests.delete_links(),
  1::bigint, 'the campus manager removes the link');

-- Trainer of a cours ---------------------------------------------------------
select throws_ok(
  $$ insert into public.sessions (organization_id, cohort_id, trainer_membership_id, modality, visio_url, starts_at, ends_at)
     select organization_id, id, tests.membership('staff_a'), 'remote', 'https://visio.example/x',
            '2027-03-02 09:00+01', '2027-03-02 12:30+01'
       from public.cohorts $$,
  '23514', 'session_trainer_invalid', 'a staff member can no longer be the trainer of a cours');
select lives_ok(
  $$ insert into public.sessions (organization_id, cohort_id, trainer_membership_id, modality, visio_url, starts_at, ends_at)
     select organization_id, id, tests.membership('trainer_a'), 'remote', 'https://visio.example/y',
            '2027-03-03 09:00+01', '2027-03-03 12:30+01'
       from public.cohorts $$,
  'a trainer can be the trainer of a cours');

-- A cours planned before the rule, with a staff member, can still be cancelled.
select tests.clear_authentication();
alter table public.sessions disable trigger check_session;
update public.sessions set trainer_membership_id = tests.membership('staff_a');
alter table public.sessions enable trigger check_session;
select tests.authenticate_as('owner_a');
select lives_ok(
  $$ update public.sessions set status = 'cancelled' $$,
  'an older cours with a staff trainer can still be cancelled');

select * from finish();
rollback;
