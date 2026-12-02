-- my_sessions: a learner and a trainer see only their own cours, ready to
-- display; nothing across centres, without aal2 or with the module off.
begin;
select plan(12);

-- These checks are about mandatory two-factor authentication.
update private.platform_settings set require_mfa = true;

select tests.seed_two_centres();
select tests.create_user('trainer_a');
select tests.create_user('learner_a2');
select tests.create_user('learner_b');

insert into public.memberships (organization_id, user_id, role_id, status)
values
  (tests.org_id('centre-a'), tests.uid('trainer_a'), tests.role_id('centre-a', 'formateur'), 'active'),
  (tests.org_id('centre-a'), tests.uid('learner_a2'), tests.role_id('centre-a', 'apprenant'), 'active'),
  (tests.org_id('centre-b'), tests.uid('learner_b'), tests.role_id('centre-b', 'apprenant'), 'active');
update public.profiles set first_name = 'Tom', last_name = 'Formateur' where id = tests.uid('trainer_a');

insert into public.campuses (organization_id, name, address_line1, postal_code, city)
values (tests.org_id('centre-a'), 'Campus A', '1 rue A', '59000', 'Lille');
insert into public.rooms (organization_id, campus_id, name)
select organization_id, id, 'Salle A' from public.campuses where name = 'Campus A';
insert into public.trainings (organization_id, name) values
  (tests.org_id('centre-a'), 'Bureautique'),
  (tests.org_id('centre-b'), 'Formation B');
insert into public.training_modules (organization_id, training_id, name)
select organization_id, id, 'Module de ' || name from public.trainings;
insert into public.cohorts (organization_id, training_id, name)
select organization_id, id, 'Groupe ' || name from public.trainings;

insert into public.cohort_learners (organization_id, cohort_id, membership_id)
select c.organization_id, c.id, m.id
  from public.cohorts c
  join public.memberships m on m.organization_id = c.organization_id
 where (c.name = 'Groupe Bureautique' and m.user_id = tests.uid('learner_a'))
    or (c.name = 'Groupe Formation B' and m.user_id = tests.uid('learner_b'));

-- A: one on-site cours with the trainer, one remote without trainer.
-- B: one cours for learner_b.
insert into public.sessions (organization_id, cohort_id, module_id, trainer_membership_id, room_id, starts_at, ends_at)
select c.organization_id, c.id, tm.id,
       (select m.id from public.memberships m where m.user_id = tests.uid('trainer_a')),
       (select r.id from public.rooms r where r.name = 'Salle A'),
       '2027-03-02 09:00+01', '2027-03-02 12:30+01'
  from public.cohorts c join public.training_modules tm on tm.training_id = c.training_id
 where c.name = 'Groupe Bureautique';
insert into public.sessions (organization_id, cohort_id, modality, visio_url, starts_at, ends_at)
select organization_id, id, 'remote', 'https://visio.example/a', '2027-03-03 13:30+01', '2027-03-03 17:00+01'
  from public.cohorts where name = 'Groupe Bureautique';
insert into public.sessions (organization_id, cohort_id, starts_at, ends_at)
select organization_id, id, '2027-03-02 09:00+01', '2027-03-02 12:30+01'
  from public.cohorts where name = 'Groupe Formation B';

create function tests.my_count()
returns bigint
language sql
as $$ select count(*) from public.my_sessions('2027-03-01', '2027-03-08') $$;

-- Learner of A: both cours of their group, with names ready to display.
select tests.authenticate_as('learner_a');
select is(tests.my_count(), 2::bigint, 'a learner gets the cours of their group');
select results_eq(
  $$ select cohort_name, module_name, room_name, campus_name, campus_address, trainer_name, my_role
       from public.my_sessions('2027-03-01', '2027-03-08') where modality = 'on_site' $$,
  $$ values ('Groupe Bureautique', 'Module de Bureautique', 'Salle A', 'Campus A',
             '1 rue A, 59000 Lille', 'Tom Formateur', 'learner') $$,
  'the row carries group, module, room, campus, address and trainer name');
select is(
  (select visio_url from public.my_sessions('2027-03-01', '2027-03-08') where modality = 'remote'),
  'https://visio.example/a', 'a remote cours carries its link');
select is(
  (select count(*) from public.my_sessions('2027-03-01', '2027-03-08') where organization_id = tests.org_id('centre-b')),
  0::bigint, 'nothing from centre B');

-- Trainer: only the cours they teach, marked as such.
select tests.authenticate_as('trainer_a');
select results_eq(
  $$ select my_role, count(*) from public.my_sessions('2027-03-01', '2027-03-08') group by my_role $$,
  $$ values ('trainer', 1::bigint) $$,
  'a trainer gets the cours they teach');

-- Others: not enrolled, staff of A (not teaching), learner of B, multi-centre.
select tests.authenticate_as('learner_a2');
select is(tests.my_count(), 0::bigint, 'a learner without group gets nothing');
select tests.authenticate_as('staff_a');
select is(tests.my_count(), 0::bigint, 'staff not teaching get nothing (the calendar is on the web)');
select tests.authenticate_as('learner_b');
select results_eq(
  $$ select organization_id from public.my_sessions('2027-03-01', '2027-03-08') $$,
  $$ values (tests.org_id('centre-b')) $$,
  'a learner of B gets only the cours of B');

-- Guards.
select tests.authenticate_as('learner_a', 'aal1');
select throws_ok($$ select tests.my_count() $$, '42501', null, 'aal2 is required');
select tests.authenticate_as('learner_a');
select throws_ok(
  $$ select count(*) from public.my_sessions('2027-03-01', '2027-06-01') $$,
  '22023', null, 'the range is limited');
select tests.authenticate_as('nobody');
select is(tests.my_count(), 0::bigint, 'a user without centre gets nothing');

select tests.clear_authentication();
update public.billing_accounts set enabled_modules = array_remove(enabled_modules, 'planning')
 where id = (select billing_account_id from public.organizations where slug = 'centre-a');
select tests.authenticate_as('learner_a');
select is(tests.my_count(), 0::bigint, 'with the planning module off, nothing');

select * from finish();
rollback;
