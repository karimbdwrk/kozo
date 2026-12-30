-- Attendance by e-mail link (20261231090000): the trainer sends a one-time
-- link (15 minutes, a new one revokes the previous one), the learner confirms
-- without signing in, only the hash is stored, nothing across centres.
begin;
select plan(33);

select tests.seed_two_centres();
select tests.create_user('trainer_a');
select tests.create_user('mail_1');
select tests.create_user('mail_2');
select tests.create_user('mail_3');
select tests.create_user('learner_b');

insert into public.memberships (organization_id, user_id, role_id, status)
values
  (tests.org_id('centre-a'), tests.uid('trainer_a'), tests.role_id('centre-a', 'formateur'), 'active'),
  (tests.org_id('centre-a'), tests.uid('mail_1'), tests.role_id('centre-a', 'apprenant'), 'active'),
  (tests.org_id('centre-a'), tests.uid('mail_2'), tests.role_id('centre-a', 'apprenant'), 'active'),
  (tests.org_id('centre-a'), tests.uid('mail_3'), tests.role_id('centre-a', 'apprenant'), 'active'),
  (tests.org_id('centre-b'), tests.uid('learner_b'), tests.role_id('centre-b', 'apprenant'), 'active');
update public.profiles set first_name = 'Léa', last_name = 'Martin' where id = tests.uid('mail_1');

insert into public.trainings (organization_id, name) values
  (tests.org_id('centre-a'), 'Bureautique'),
  (tests.org_id('centre-b'), 'Formation B');
insert into public.cohorts (organization_id, training_id, name)
select organization_id, id, 'Groupe ' || name from public.trainings;
insert into public.cohort_learners (organization_id, cohort_id, membership_id)
select c.organization_id, c.id, m.id
  from public.cohorts c
  join public.memberships m on m.organization_id = c.organization_id
 where (c.name = 'Groupe Bureautique' and m.user_id in (tests.uid('mail_1'), tests.uid('mail_2'), tests.uid('mail_3')))
    or (c.name = 'Groupe Formation B' and m.user_id = tests.uid('learner_b'));

insert into public.sessions (organization_id, cohort_id, trainer_membership_id, modality, visio_url, starts_at, ends_at)
select c.organization_id, c.id,
       (select m.id from public.memberships m where m.user_id = tests.uid('trainer_a')),
       'remote', v.url, now() + v.offset_start, now() + v.offset_start + interval '2 hours'
  from public.cohorts c,
       (values ('https://visio.example/now', interval '-5 minutes'),
               ('https://visio.example/tomorrow', interval '1 day')) as v(url, offset_start)
 where c.name = 'Groupe Bureautique';
insert into public.sessions (organization_id, cohort_id, modality, visio_url, starts_at, ends_at)
select organization_id, id, 'remote', 'https://visio.example/b', now() - interval '5 minutes', now() + interval '2 hours'
  from public.cohorts where name = 'Groupe Formation B';

create function tests.mail_session(p_visio text)
returns uuid language sql security definer set search_path = '' as $$
  select id from public.sessions where visio_url = p_visio
$$;
create function tests.member(p_key text)
returns uuid language sql security definer set search_path = '' as $$
  select id from public.memberships where user_id = tests.uid(p_key)
$$;
grant execute on all functions in schema tests to authenticated, anon;

create temporary table links (learner text, token text, link_id uuid);
grant select, insert, delete on links to authenticated, anon;

-- Trainer sends links ------------------------------------------------------------
select tests.authenticate_as('trainer_a');
insert into links
select 'mail_1', token, link_id
  from public.attendance_email_link_create(tests.mail_session('https://visio.example/now'), tests.member('mail_1'));
select is((select char_length(token) from links where learner = 'mail_1'), 43,
  'the trainer gets a 43-character token');
select is(
  (select learner_first_name || '/' || cohort_name || '/' || centre_name
     from public.attendance_email_link_create(tests.mail_session('https://visio.example/now'), tests.member('mail_1'))),
  'Léa/Groupe Bureautique/' || (select name from public.organizations where id = tests.org_id('centre-a')),
  'the e-mail gets the first name, the group and the centre');
-- That second link for mail_1 revoked the first one.
delete from links where learner = 'mail_1';
insert into links
select 'mail_1', token, link_id
  from public.attendance_email_link_create(tests.mail_session('https://visio.example/now'), tests.member('mail_1'));
insert into links
select 'mail_2_old', token, link_id
  from public.attendance_email_link_create(tests.mail_session('https://visio.example/now'), tests.member('mail_2'));
insert into links
select 'mail_2', token, link_id
  from public.attendance_email_link_create(tests.mail_session('https://visio.example/now'), tests.member('mail_2'));
insert into links
select 'mail_3', token, link_id
  from public.attendance_email_link_create(tests.mail_session('https://visio.example/now'), tests.member('mail_3'));

select isnt(
  (select link_expires_at from public.session_attendance(tests.mail_session('https://visio.example/now'))
    where membership_id = tests.member('mail_1')),
  null, 'the trainer sees until when the link works');
select ok(
  (select link_expires_at between now() + interval '14 minutes' and now() + interval '16 minutes'
     from public.session_attendance(tests.mail_session('https://visio.example/now'))
    where membership_id = tests.member('mail_1')),
  'a link works 15 minutes');
select is((select count(*) from public.attendance_email_links), 6::bigint,
  'the trainer sees the links of their cours');
select throws_ok($$ select token_hash from public.attendance_email_links $$, '42501', null,
  'the hash is never readable');
select throws_ok(
  $$ insert into public.attendance_email_links (organization_id, session_id, membership_id, token_hash, expires_at)
     values (tests.org_id('centre-a'), tests.mail_session('https://visio.example/now'), tests.member('mail_1'), '\x00', now()) $$,
  '42501', null, 'no direct insert');

select throws_ok(
  $$ select * from public.attendance_email_link_create(tests.mail_session('https://visio.example/tomorrow'), tests.member('mail_1')) $$,
  'P0001', 'attendance_not_started', 'no link before the cours starts');
select throws_ok(
  $$ select * from public.attendance_email_link_create(tests.mail_session('https://visio.example/now'), tests.member('learner_b')) $$,
  'P0001', 'attendance_not_enrolled', 'no link for someone outside the group');
select throws_ok(
  $$ select * from public.attendance_email_link_create(tests.mail_session('https://visio.example/b'), tests.member('learner_b')) $$,
  '42501', 'attendance_forbidden', 'no link for a cours of another centre');

-- Learner opens and confirms (not signed in) ---------------------------------------
select tests.authenticate_as_anon();
select is((select status || '/' || learner_first_name from public.attendance_email_link_info((select token from links where learner = 'mail_1'))),
  'valid/Léa', 'the page shows the link as valid, with the first name');
select is((select status from public.attendance_email_link_info('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA')),
  'invalid', 'an unknown token is invalid');
select is((select status from public.attendance_email_link_info('nope')),
  'invalid', 'a malformed token is invalid');
select is((select status from public.attendance_email_link_info((select token from links where learner = 'mail_2_old'))),
  'revoked', 'a link replaced by a new one is revoked');
select throws_ok(
  $$ select * from public.attendance_email_link_confirm((select token from links where learner = 'mail_2_old')) $$,
  'P0001', 'attendance_link_revoked', 'a revoked link cannot confirm');
select throws_ok(
  $$ select * from public.attendance_email_link_confirm('AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA') $$,
  'P0001', 'attendance_link_invalid', 'an unknown token cannot confirm');
select throws_ok($$ select count(*) from public.attendance_email_links $$, '42501', null,
  'anonymous visitors cannot read the links');

select is((select already_recorded from public.attendance_email_link_confirm((select token from links where learner = 'mail_1'))),
  false, 'the learner confirms: present');
select is((select already_recorded from public.attendance_email_link_confirm((select token from links where learner = 'mail_1'))),
  true, 'clicking again says "already recorded"');
select is((select status from public.attendance_email_link_info((select token from links where learner = 'mail_1'))),
  'used', 'the link is then used');

-- Expired link
select tests.clear_authentication();
update public.attendance_email_links set expires_at = now() - interval '1 second'
 where id = (select link_id from links where learner = 'mail_3');
select tests.authenticate_as_anon();
select is((select status from public.attendance_email_link_info((select token from links where learner = 'mail_3'))),
  'expired', 'after 15 minutes the link is expired');
select throws_ok(
  $$ select * from public.attendance_email_link_confirm((select token from links where learner = 'mail_3')) $$,
  'P0001', 'attendance_link_expired', 'an expired link cannot confirm');

-- Trainer view after confirmation ------------------------------------------------
select tests.authenticate_as('trainer_a');
select is(
  (select method::text from public.session_attendance(tests.mail_session('https://visio.example/now'))
    where membership_id = tests.member('mail_1')),
  'email_link', 'the trainer sees the presence confirmed by e-mail');
select is(
  (select link_expires_at from public.session_attendance(tests.mail_session('https://visio.example/now'))
    where membership_id = tests.member('mail_3')),
  null, 'an expired link is no longer shown as pending');
select throws_ok(
  $$ select * from public.attendance_email_link_create(tests.mail_session('https://visio.example/now'), tests.member('mail_1')) $$,
  'P0001', 'attendance_already_recorded', 'no link for a learner already present');

-- Revoke (e-mail could not be sent)
select lives_ok(
  $$ select public.attendance_email_link_revoke((select link_id from links where learner = 'mail_2')) $$,
  'the trainer revokes a link');
select tests.authenticate_as_anon();
select is((select status from public.attendance_email_link_info((select token from links where learner = 'mail_2'))),
  'revoked', 'a revoked link no longer works');

-- Flood limit: 5 links per learner and cours (mail_3 already has 1)
select tests.authenticate_as('trainer_a');
select lives_ok(
  $$ select count(*) from generate_series(1, 4) g,
       lateral public.attendance_email_link_create(tests.mail_session('https://visio.example/now'),
                                                   case when g > 0 then tests.member('mail_3') end) $$,
  'up to 5 links per learner and cours');
select throws_ok(
  $$ select * from public.attendance_email_link_create(tests.mail_session('https://visio.example/now'), tests.member('mail_3')) $$,
  'P0001', 'attendance_too_many_links', 'a 6th link is refused');

-- Other people ------------------------------------------------------------------
select tests.authenticate_as('mail_2');
select throws_ok(
  $$ select * from public.attendance_email_link_create(tests.mail_session('https://visio.example/now'), tests.member('mail_2')) $$,
  '42501', 'attendance_forbidden', 'a learner cannot send links');
select is((select count(*) from public.attendance_email_links), 0::bigint,
  'a learner does not see the links');

select tests.authenticate_as('owner_b');
select is((select count(*) from public.attendance_email_links), 0::bigint,
  'centre B sees no link of centre A');
select throws_ok(
  $$ select public.attendance_email_link_revoke((select link_id from links where learner = 'mail_3')) $$,
  '42501', 'attendance_forbidden', 'centre B cannot revoke a link of A');

select * from finish();
rollback;
