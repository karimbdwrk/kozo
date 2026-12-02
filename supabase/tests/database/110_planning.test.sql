-- Planning: isolation, permissions, enrolments, sessions, conflicts, module gate.
begin;
select plan(28);

-- These checks are about mandatory two-factor authentication.
update private.platform_settings set require_mfa = true;

select tests.seed_two_centres();
select tests.create_user('trainer_a');
select tests.create_user('learner_a2');

-- Fixtures (as postgres).
insert into public.memberships (organization_id, user_id, role_id, status)
values
  (tests.org_id('centre-a'), tests.uid('trainer_a'), tests.role_id('centre-a', 'formateur'), 'active'),
  (tests.org_id('centre-a'), tests.uid('learner_a2'), tests.role_id('centre-a', 'apprenant'), 'active');

insert into public.campuses (organization_id, name, address_line1, postal_code, city)
values (tests.org_id('centre-a'), 'Campus A', '1 rue A', '59000', 'Lille');
insert into public.rooms (organization_id, campus_id, name)
select organization_id, id, 'Salle A' from public.campuses where name = 'Campus A';

insert into public.trainings (organization_id, name) values
  (tests.org_id('centre-a'), 'Bureautique'),
  (tests.org_id('centre-a'), 'Comptabilité'),
  (tests.org_id('centre-b'), 'Formation B');
insert into public.training_modules (organization_id, training_id, name)
select organization_id, id, 'Module de ' || name from public.trainings;
insert into public.cohorts (organization_id, training_id, name)
select organization_id, id, 'Groupe ' || name from public.trainings;

create function tests.pid(p_table text, p_name text)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  execute format('select id from public.%I where name = $1', p_table) into v_id using p_name;
  return v_id;
end;
$$;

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
grant execute on function tests.pid(text, text), tests.membership(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Settings and catalogue
-- ---------------------------------------------------------------------------
select is(
  (select morning_starts_at::text || '-' || afternoon_ends_at::text
     from public.organization_settings where organization_id = tests.org_id('centre-a')),
  '09:00:00-17:00:00', 'half-day defaults are 9:00 and 17:00');
select throws_ok(
  $$ update public.organization_settings set morning_ends_at = '14:00'
      where organization_id = tests.org_id('centre-a') $$,
  '23514', null, 'the morning ends before the afternoon starts');

select tests.authenticate_as('staff_a');
select lives_ok(
  $$ insert into public.trainings (organization_id, name) values (tests.org_id('centre-a'), 'Langues') $$,
  'admin_staff creates a training');
select throws_ok(
  $$ insert into public.trainings (organization_id, name) values (tests.org_id('centre-b'), 'x') $$,
  '42501', null, 'A cannot create a training in B');
select is((select count(*) from public.trainings where organization_id = tests.org_id('centre-b')), 0::bigint,
  'A cannot read the trainings of B');

select tests.authenticate_as('learner_a');
select is((select count(*) from public.trainings), 3::bigint, 'a learner reads the catalogue of their centre');
select throws_ok(
  $$ insert into public.trainings (organization_id, name) values (tests.org_id('centre-a'), 'x') $$,
  '42501', null, 'a learner cannot create a training');

-- ---------------------------------------------------------------------------
-- Enrolments
-- ---------------------------------------------------------------------------
select tests.authenticate_as('staff_a');
select lives_ok(
  $$ insert into public.cohort_learners (organization_id, cohort_id, membership_id)
     values (tests.org_id('centre-a'), tests.pid('cohorts', 'Groupe Bureautique'), tests.membership('learner_a', 'centre-a')) $$,
  'admin_staff enrols a learner');
select throws_ok(
  $$ insert into public.cohort_learners (organization_id, cohort_id, membership_id)
     values (tests.org_id('centre-a'), tests.pid('cohorts', 'Groupe Bureautique'), tests.membership('trainer_a', 'centre-a')) $$,
  '23514', null, 'only learners are enrolled');
select throws_ok(
  $$ insert into public.cohort_learners (organization_id, cohort_id, membership_id)
     values (tests.org_id('centre-a'), tests.pid('cohorts', 'Groupe Formation B'), tests.membership('learner_a', 'centre-a')) $$,
  '23503', null, 'a learner of A cannot be enrolled in a cohort of B');

-- ---------------------------------------------------------------------------
-- Sessions and conflicts
-- ---------------------------------------------------------------------------
select lives_ok(
  $$ insert into public.sessions (organization_id, cohort_id, module_id, trainer_membership_id, room_id, starts_at, ends_at)
     values (tests.org_id('centre-a'), tests.pid('cohorts', 'Groupe Bureautique'), tests.pid('training_modules', 'Module de Bureautique'),
             tests.membership('trainer_a', 'centre-a'), tests.pid('rooms', 'Salle A'),
             '2027-03-02 09:00+01', '2027-03-02 12:30+01') $$,
  'admin_staff plans a session');
select is((select campus_id from public.sessions limit 1), tests.pid('campuses', 'Campus A'),
  'the campus follows the room');
select throws_ok(
  $$ insert into public.sessions (organization_id, cohort_id, room_id, starts_at, ends_at)
     values (tests.org_id('centre-a'), tests.pid('cohorts', 'Groupe Comptabilité'), tests.pid('rooms', 'Salle A'),
             '2027-03-02 11:00+01', '2027-03-02 13:00+01') $$,
  '23P01', null, 'a room cannot host two sessions at once');
select throws_ok(
  $$ insert into public.sessions (organization_id, cohort_id, trainer_membership_id, starts_at, ends_at)
     values (tests.org_id('centre-a'), tests.pid('cohorts', 'Groupe Comptabilité'), tests.membership('trainer_a', 'centre-a'),
             '2027-03-02 10:00+01', '2027-03-02 11:00+01') $$,
  '23P01', null, 'a trainer cannot teach two sessions at once');
select throws_ok(
  $$ insert into public.sessions (organization_id, cohort_id, modality, visio_url, starts_at, ends_at)
     values (tests.org_id('centre-a'), tests.pid('cohorts', 'Groupe Bureautique'), 'remote', 'https://visio.example',
             '2027-03-02 12:00+01', '2027-03-02 14:00+01') $$,
  '23P01', null, 'a cohort cannot attend two sessions at once');
select lives_ok(
  $$ insert into public.sessions (organization_id, cohort_id, room_id, starts_at, ends_at)
     values (tests.org_id('centre-a'), tests.pid('cohorts', 'Groupe Comptabilité'), tests.pid('rooms', 'Salle A'),
             '2027-03-02 12:30+01', '2027-03-02 17:00+01') $$,
  'back-to-back sessions in the same room are fine');
select lives_ok(
  $$ update public.sessions set status = 'cancelled'
      where cohort_id = tests.pid('cohorts', 'Groupe Comptabilité') $$,
  'a session can be cancelled');
select lives_ok(
  $$ insert into public.sessions (organization_id, cohort_id, room_id, starts_at, ends_at)
     values (tests.org_id('centre-a'), tests.pid('cohorts', 'Groupe Comptabilité'), tests.pid('rooms', 'Salle A'),
             '2027-03-02 13:00+01', '2027-03-02 16:00+01') $$,
  'a cancelled session frees its slot');
select throws_ok(
  $$ insert into public.sessions (organization_id, cohort_id, module_id, starts_at, ends_at)
     values (tests.org_id('centre-a'), tests.pid('cohorts', 'Groupe Bureautique'), tests.pid('training_modules', 'Module de Comptabilité'),
             '2027-03-03 09:00+01', '2027-03-03 10:00+01') $$,
  '23514', null, 'the module must belong to the cohort training');
select throws_ok(
  $$ insert into public.sessions (organization_id, cohort_id, trainer_membership_id, starts_at, ends_at)
     values (tests.org_id('centre-a'), tests.pid('cohorts', 'Groupe Bureautique'), tests.membership('learner_a2', 'centre-a'),
             '2027-03-03 09:00+01', '2027-03-03 10:00+01') $$,
  '23514', null, 'a learner cannot be the trainer');
select throws_ok(
  $$ insert into public.sessions (organization_id, cohort_id, modality, room_id, starts_at, ends_at)
     values (tests.org_id('centre-a'), tests.pid('cohorts', 'Groupe Bureautique'), 'remote', tests.pid('rooms', 'Salle A'),
             '2027-03-03 09:00+01', '2027-03-03 10:00+01') $$,
  '23514', null, 'a remote session has no room');
select throws_ok(
  $$ insert into public.sessions (organization_id, cohort_id, starts_at, ends_at)
     values (tests.org_id('centre-a'), tests.pid('cohorts', 'Groupe Bureautique'), '2027-03-03 10:00+01', '2027-03-03 09:00+01') $$,
  '23514', null, 'a session ends after it starts');

-- ---------------------------------------------------------------------------
-- Who sees which sessions
-- ---------------------------------------------------------------------------
select tests.authenticate_as('learner_a');
select is((select count(*) from public.sessions), 1::bigint, 'a learner sees the sessions of their cohort only');
select tests.authenticate_as('learner_a2');
select is((select count(*) from public.sessions), 0::bigint, 'a learner without cohort sees no session');
select tests.authenticate_as('trainer_a');
select is((select count(*) from public.sessions), 1::bigint, 'a trainer sees their own sessions');
select tests.authenticate_as('owner_b');
select is((select count(*) from public.sessions where organization_id = tests.org_id('centre-a')), 0::bigint,
  'B sees nothing of the sessions of A');
select tests.authenticate_as('staff_a', 'aal1');
select is((select count(*) from public.sessions), 0::bigint, 'an aal1 session sees no session');

-- ---------------------------------------------------------------------------
-- Module gate: planning off -> nothing visible, even to the planning team.
-- ---------------------------------------------------------------------------
select tests.clear_authentication();
update public.organization_settings
   set enabled_modules = array_remove(enabled_modules, 'planning')
 where organization_id = tests.org_id('centre-a');
select tests.authenticate_as('staff_a');
select is(
  (select count(*) from public.sessions) + (select count(*) from public.trainings),
  0::bigint, 'with the planning module off, nothing is visible');

select * from finish();
rollback;
