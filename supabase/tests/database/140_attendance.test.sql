-- Attendance by rotating QR code: only the trainer (or the attendance team)
-- gets the QR, only an enrolled learner can scan it, only during the first
-- 15 minutes of the cours, nothing across centres, no direct writes.
begin;
select plan(24);

select tests.seed_two_centres();
select tests.create_user('trainer_a');
select tests.create_user('learner_a2');
select tests.create_user('learner_b');

insert into public.memberships (organization_id, user_id, role_id, status)
values
  (tests.org_id('centre-a'), tests.uid('trainer_a'), tests.role_id('centre-a', 'formateur'), 'active'),
  (tests.org_id('centre-a'), tests.uid('learner_a2'), tests.role_id('centre-a', 'apprenant'), 'active'),
  (tests.org_id('centre-b'), tests.uid('learner_b'), tests.role_id('centre-b', 'apprenant'), 'active');
update public.profiles set first_name = 'Léa', last_name = 'Apprenante' where id = tests.uid('learner_a');

insert into public.trainings (organization_id, name) values
  (tests.org_id('centre-a'), 'Bureautique'),
  (tests.org_id('centre-b'), 'Formation B');
insert into public.cohorts (organization_id, training_id, name)
select organization_id, id, 'Groupe ' || name from public.trainings;

insert into public.cohort_learners (organization_id, cohort_id, membership_id)
select c.organization_id, c.id, m.id
  from public.cohorts c
  join public.memberships m on m.organization_id = c.organization_id
 where (c.name = 'Groupe Bureautique' and m.user_id in (tests.uid('learner_a'), tests.uid('learner_a2')))
    or (c.name = 'Groupe Formation B' and m.user_id = tests.uid('learner_b'));

-- A: a cours that started 5 minutes ago (window open) and one tomorrow.
-- B: a cours now.
insert into public.sessions (organization_id, cohort_id, trainer_membership_id, modality, visio_url, starts_at, ends_at)
select c.organization_id, c.id,
       (select m.id from public.memberships m where m.user_id = tests.uid('trainer_a')),
       'remote', 'https://visio.example/now', now() - interval '5 minutes', now() + interval '2 hours'
  from public.cohorts c where c.name = 'Groupe Bureautique';
insert into public.sessions (organization_id, cohort_id, trainer_membership_id, modality, visio_url, starts_at, ends_at)
select c.organization_id, c.id,
       (select m.id from public.memberships m where m.user_id = tests.uid('trainer_a')),
       'remote', 'https://visio.example/tomorrow', now() + interval '1 day', now() + interval '1 day 2 hours'
  from public.cohorts c where c.name = 'Groupe Bureautique';
insert into public.sessions (organization_id, cohort_id, modality, visio_url, starts_at, ends_at)
select organization_id, id, 'remote', 'https://visio.example/b', now() - interval '5 minutes', now() + interval '2 hours'
  from public.cohorts where name = 'Groupe Formation B';

create function tests.session_id(p_visio text)
returns uuid language sql security definer set search_path = '' as $$
  select id from public.sessions where visio_url = p_visio
$$;
-- A valid signature for any step (built as the database would).
create function tests.forge(p_session uuid, p_step bigint)
returns text language sql security definer set search_path = '' as $$
  select 'k1.' || p_session::text || '.' || p_step::text || '.'
         || private.attendance_signature(p_session, p_step,
              (select secret from private.attendance_qr_secrets where session_id = p_session))
$$;
create function tests.current_step()
returns bigint language sql security definer set search_path = '' as $$
  select private.attendance_qr_step(clock_timestamp())
$$;
grant execute on all functions in schema tests to authenticated;

-- Trainer side ---------------------------------------------------------------
select tests.authenticate_as('trainer_a');
select is(
  (select count(*) from public.attendance_sessions(tests.org_id('centre-a'), now() - interval '1 hour', now() + interval '1 hour')),
  1::bigint, 'the trainer lists their cours of the moment');
select isnt((select token from public.attendance_qr(tests.session_id('https://visio.example/now'))), null,
  'the trainer gets a QR code while the window is open');
select is((select token from public.attendance_qr(tests.session_id('https://visio.example/tomorrow'))), null,
  'no QR code outside the window');
select throws_ok(
  $$ select * from public.attendance_qr(tests.session_id('https://visio.example/b')) $$,
  '42501', 'attendance_forbidden', 'no QR code for a cours of another centre');

create temporary table qr as
select token from public.attendance_qr(tests.session_id('https://visio.example/now'));
grant select on qr to authenticated;

-- Learner side ---------------------------------------------------------------
select tests.authenticate_as('learner_a');
select throws_ok(
  $$ select * from public.attendance_qr(tests.session_id('https://visio.example/now')) $$,
  '42501', 'attendance_forbidden', 'a learner cannot display the QR code');
select throws_ok(
  $$ select * from public.attendance_scan('k1.not-a-token') $$,
  'P0001', 'attendance_invalid_token', 'a malformed token is refused');
select throws_ok(
  $$ select * from public.attendance_scan((select left(token, -1) || case when right(token, 1) = 'A' then 'B' else 'A' end from qr)) $$,
  'P0001', 'attendance_invalid_token', 'a tampered token is refused');
select is((select already_recorded from public.attendance_scan((select token from qr))), false,
  'an enrolled learner scans: present');
select is((select already_recorded from public.attendance_scan((select token from qr))), true,
  'scanning again says "already recorded"');
select is((select method::text from public.attendance_records), 'qr',
  'the learner sees their own record, method qr');
select throws_ok(
  $$ insert into public.attendance_records (organization_id, session_id, membership_id, method)
     values (tests.org_id('centre-a'), tests.session_id('https://visio.example/now'),
             (select id from public.memberships where user_id = tests.uid('learner_a')), 'qr') $$,
  '42501', null, 'no direct insert: only through the scan');

select tests.authenticate_as('learner_a2');
select throws_ok(
  $$ select * from public.attendance_scan(tests.forge(tests.session_id('https://visio.example/now'), tests.current_step() + 1)) $$,
  'P0001', 'attendance_expired_token', 'a token from the future is refused');
select throws_ok(
  $$ select * from public.attendance_scan(tests.forge(tests.session_id('https://visio.example/now'), tests.current_step() - 3)) $$,
  'P0001', 'attendance_expired_token', 'a QR code older than 30 seconds is refused');
select is((select count(*) from public.attendance_records), 0::bigint,
  'another learner does not see the first one''s record');

select tests.authenticate_as('learner_b');
select throws_ok(
  $$ select * from public.attendance_scan((select token from qr)) $$,
  'P0001', 'attendance_not_enrolled', 'a learner of another centre cannot use the QR code');

-- A forged token for tomorrow: the window decides.
select tests.clear_authentication();
insert into private.attendance_qr_secrets (session_id) values (tests.session_id('https://visio.example/tomorrow'));
select tests.authenticate_as('learner_a');
select throws_ok(
  $$ select * from public.attendance_scan(tests.forge(tests.session_id('https://visio.example/tomorrow'), tests.current_step())) $$,
  'P0001', 'attendance_window_closed', 'outside the first 15 minutes, a scan is refused');

-- Trainer attests (last resort) ----------------------------------------------
select tests.authenticate_as('trainer_a');
select throws_ok(
  $$ select public.attendance_attest(tests.session_id('https://visio.example/now'),
       (select membership_id from public.session_attendance(tests.session_id('https://visio.example/now')) where recorded_at is null), ' ') $$,
  '22023', 'attendance_reason_required', 'attesting requires a reason');
select lives_ok(
  $$ select public.attendance_attest(tests.session_id('https://visio.example/now'),
       (select membership_id from public.session_attendance(tests.session_id('https://visio.example/now')) where recorded_at is null),
       'Téléphone déchargé') $$,
  'the trainer attests a learner with a reason');
select results_eq(
  $$ select method::text from public.session_attendance(tests.session_id('https://visio.example/now')) order by method $$,
  $$ values ('qr'), ('trainer_attested') $$,
  'the trainer sees both learners present, with the method');
select is(
  (select learner_name from public.session_attendance(tests.session_id('https://visio.example/now')) where method = 'qr'),
  'Léa Apprenante', 'learners are shown by name');

-- Other centre, module, second factor ----------------------------------------
select tests.authenticate_as('owner_b');
select is((select count(*) from public.attendance_records), 0::bigint,
  'centre B sees no attendance of centre A');
select throws_ok(
  $$ select * from public.session_attendance(tests.session_id('https://visio.example/now')) $$,
  '42501', 'attendance_forbidden', 'centre B cannot list the learners of A');

select tests.clear_authentication();
update public.billing_accounts set enabled_modules = array_remove(enabled_modules, 'attendance');
select tests.authenticate_as('trainer_a');
select throws_ok(
  $$ select * from public.attendance_qr(tests.session_id('https://visio.example/now')) $$,
  '42501', 'attendance_forbidden', 'module off: no QR code');

select tests.clear_authentication();
update public.billing_accounts set enabled_modules = enum_range(null::public.app_module);
update private.platform_settings set require_mfa = true;
select tests.authenticate_as('learner_a2', 'aal1');
select throws_ok(
  $$ select * from public.attendance_scan((select token from qr)) $$,
  '42501', 'mfa_required', 'without the second factor when required: refused');

select * from finish();
rollback;
