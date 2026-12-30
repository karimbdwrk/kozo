-- Attendance with geolocation (20261230090000): the centre turns the check on;
-- for an on-site cours the database computes in / out of zone from the
-- position sent with the scan and keeps only the result, never the raw
-- coordinates. The scan is accepted in every case. Nothing across centres.
begin;
select plan(28);

select tests.seed_two_centres();
select tests.create_user('trainer_a');
select tests.create_user('geo_near');
select tests.create_user('geo_far');
select tests.create_user('geo_none');
select tests.create_user('geo_vague');
select tests.create_user('geo_edge');
select tests.create_user('geo_bad');
select tests.create_user('geo_unlocated');
select tests.create_user('geo_remote');
select tests.create_user('geo_off');
select tests.create_user('learner_b');

insert into public.memberships (organization_id, user_id, role_id, status)
select tests.org_id('centre-a'), tests.uid(k), tests.role_id('centre-a', 'apprenant'), 'active'
  from unnest(array['geo_near', 'geo_far', 'geo_none', 'geo_vague', 'geo_edge', 'geo_bad',
                    'geo_unlocated', 'geo_remote', 'geo_off']) as k;
insert into public.memberships (organization_id, user_id, role_id, status)
values
  (tests.org_id('centre-a'), tests.uid('trainer_a'), tests.role_id('centre-a', 'formateur'), 'active'),
  (tests.org_id('centre-b'), tests.uid('learner_b'), tests.role_id('centre-b', 'apprenant'), 'active');

-- Campus Paris (Hôtel de Ville), radius 200 m; a campus without position.
insert into public.campuses (organization_id, name, address_line1, postal_code, city, latitude, longitude, attendance_radius_m)
values (tests.org_id('centre-a'), 'Campus Paris', '1 place de l''Hôtel de Ville', '75004', 'Paris', 48.8566, 2.3522, 200);
insert into public.campuses (organization_id, name, address_line1, postal_code, city)
values (tests.org_id('centre-a'), 'Campus sans position', '1 rue A', '59000', 'Lille');

insert into public.trainings (organization_id, name) values (tests.org_id('centre-a'), 'Bureautique');
insert into public.cohorts (organization_id, training_id, name)
select organization_id, id, g
  from public.trainings, unnest(array['Paris', 'Lille', 'Visio', 'Off']) as g;

insert into public.cohort_learners (organization_id, cohort_id, membership_id)
select c.organization_id, c.id, m.id
  from public.cohorts c
  join public.memberships m on m.organization_id = c.organization_id
 where (c.name = 'Paris' and m.user_id in (select tests.uid(k) from unnest(array[
          'geo_near', 'geo_far', 'geo_none', 'geo_vague', 'geo_edge', 'geo_bad']) as k))
    or (c.name = 'Lille' and m.user_id = tests.uid('geo_unlocated'))
    or (c.name = 'Visio' and m.user_id = tests.uid('geo_remote'))
    or (c.name = 'Off' and m.user_id = tests.uid('geo_off'));

-- Four cours that started 5 minutes ago (window open).
insert into public.sessions (organization_id, cohort_id, trainer_membership_id, modality, campus_id, visio_url, starts_at, ends_at, notes)
select c.organization_id, c.id,
       -- A trainer cannot teach two cours at once: only Paris has one.
       case when c.name = 'Paris'
         then (select m.id from public.memberships m where m.user_id = tests.uid('trainer_a')) end,
       case when c.name = 'Visio' then 'remote' else 'on_site' end::public.session_modality,
       case c.name
         when 'Visio' then null
         when 'Lille' then (select id from public.campuses where name = 'Campus sans position')
         else (select id from public.campuses where name = 'Campus Paris')
       end,
       case when c.name = 'Visio' then 'https://visio.example/geo' end,
       now() - interval '5 minutes', now() + interval '2 hours', c.name
  from public.cohorts c where c.organization_id = tests.org_id('centre-a');

create function tests.geo_session(p_cohort text)
returns uuid language sql security definer set search_path = '' as $$
  select id from public.sessions where notes = p_cohort
$$;
create function tests.geo_token(p_cohort text)
returns text language sql security definer set search_path = '' as $$
  select 'k1.' || s.id::text || '.' || private.attendance_qr_step(clock_timestamp())::text || '.'
         || private.attendance_signature(s.id, private.attendance_qr_step(clock_timestamp()), q.secret)
    from public.sessions s
    join private.attendance_qr_secrets q on q.session_id = s.id
   where s.notes = p_cohort
$$;
grant execute on all functions in schema tests to authenticated;

insert into private.attendance_qr_secrets (session_id)
select id from public.sessions where organization_id = tests.org_id('centre-a');

-- Nothing stores raw coordinates ----------------------------------------------
select hasnt_column('public', 'attendance_records', 'latitude', 'no latitude column on attendance');
select hasnt_column('public', 'attendance_records', 'longitude', 'no longitude column on attendance');

-- Setting off (default): position ignored ----------------------------------------
select tests.authenticate_as('geo_off');
select is(public.attendance_location_wanted(), false, 'setting off: the app is told no position is needed');
select is(
  (select geo_status from public.attendance_scan(tests.geo_token('Off'), 48.8566, 2.3522, 10)),
  null, 'setting off: the position is not checked');
select is((select method::text || '/' || coalesce(geo_status::text, '-') || '/' || coalesce(geo_distance_m::text, '-')
             from public.attendance_records),
  'qr/-/-', 'setting off: plain qr, nothing about the position kept');

-- Who can turn it on ---------------------------------------------------------------
select tests.authenticate_as('geo_near');
update public.organization_settings set attendance_geolocation = true where organization_id = tests.org_id('centre-a');
select tests.authenticate_as('owner_b');
update public.organization_settings set attendance_geolocation = true where organization_id = tests.org_id('centre-a');
select tests.clear_authentication();
select is((select attendance_geolocation from public.organization_settings where organization_id = tests.org_id('centre-a')),
  false, 'a learner, or another centre, cannot turn the check on');

select tests.authenticate_as('owner_a');
select lives_ok(
  $$ update public.organization_settings set attendance_geolocation = true where organization_id = tests.org_id('centre-a') $$,
  'the owner turns the check on');
select is((select attendance_geolocation from public.organization_settings where organization_id = tests.org_id('centre-a')),
  true, 'the setting is saved');

-- Setting on -----------------------------------------------------------------------
select tests.authenticate_as('geo_near');
select is(public.attendance_location_wanted(), true, 'setting on: the app asks for the position');
select is(
  (select geo_status::text from public.attendance_scan(tests.geo_token('Paris'), 48.8567, 2.3523, 15)),
  'in_zone', 'a few metres away: in zone');
select is((select method::text || '/' || geo_distance_m::text || '/' || geo_accuracy_m::text from public.attendance_records),
  'qr_geo/10/15', 'in zone: method qr_geo, distance rounded to 10 m, accuracy kept');
select is(
  (select geo_status::text from public.attendance_scan(tests.geo_token('Paris'), 45.764, 4.8357, 10)),
  'in_zone', 'already present: the first result stays, a new position changes nothing');

select tests.authenticate_as('geo_far');
select is(
  (select already_recorded::text || '/' || geo_status::text
     from public.attendance_scan(tests.geo_token('Paris'), 45.764, 4.8357, 10)),
  'false/out_of_zone', 'from Lyon: still recorded, out of zone');
select is((select method::text from public.attendance_records), 'qr', 'out of zone: method qr');
select ok((select geo_distance_m between 390000 and 393000 from public.attendance_records),
  'out of zone: the distance (about 391 km) is kept, rounded');

select tests.authenticate_as('geo_edge');
-- About 300 m north, accuracy 150 m: the GPS circle overlaps the 200 m zone.
select is(
  (select geo_status::text from public.attendance_scan(tests.geo_token('Paris'), 48.8593, 2.3522, 150)),
  'in_zone', 'the GPS accuracy is tolerated');

select tests.authenticate_as('geo_none');
select is(
  (select geo_status::text from public.attendance_scan(tests.geo_token('Paris'))),
  'unavailable', 'no position sent (refused): recorded, position unavailable');

select tests.authenticate_as('geo_vague');
select is(
  (select geo_status::text from public.attendance_scan(tests.geo_token('Paris'), 48.8566, 2.3522, 5000)),
  'unavailable', 'a 5 km accuracy is not a position');

select tests.authenticate_as('geo_bad');
select throws_ok(
  $$ select * from public.attendance_scan(tests.geo_token('Paris'), 48.8566, null, 10) $$,
  '22023', 'attendance_invalid_location', 'a latitude without longitude is refused');
select throws_ok(
  $$ select * from public.attendance_scan(tests.geo_token('Paris'), 95, 2.35, 10) $$,
  '22023', 'attendance_invalid_location', 'an impossible latitude is refused');
select is((select count(*) from public.attendance_records), 0::bigint, 'a refused scan records nothing');

select tests.authenticate_as('geo_unlocated');
select is(
  (select geo_status::text from public.attendance_scan(tests.geo_token('Lille'), 50.63, 3.06, 10)),
  'campus_unlocated', 'campus without position: recorded, campus unlocated');

select tests.authenticate_as('geo_remote');
select is(
  (select geo_status from public.attendance_scan(tests.geo_token('Visio'), 48.8566, 2.3522, 10)),
  null, 'cours in visio: never checked');

-- Trainer view -----------------------------------------------------------------------
select tests.authenticate_as('trainer_a');
select results_eq(
  $$ select geo_status::text, geo_distance_m
       from public.session_attendance(tests.geo_session('Paris'))
      where recorded_at is not null
      order by geo_status::text, geo_distance_m $$,
  $$ values ('in_zone', 10), ('in_zone', 300), ('out_of_zone', (select geo_distance_m from public.attendance_records where geo_status = 'out_of_zone')),
            ('unavailable', null::integer), ('unavailable', null) $$,
  'the trainer sees the result of each check, never a position');

-- Other centre ---------------------------------------------------------------------
select tests.authenticate_as('learner_b');
select is(public.attendance_location_wanted(), false, 'centre B (check off) is not affected by A');
select is((select count(*) from public.attendance_records), 0::bigint, 'centre B sees no result of A');
select tests.authenticate_as('owner_b');
select throws_ok(
  $$ select * from public.session_attendance(tests.geo_session('Paris')) $$,
  '42501', 'attendance_forbidden', 'centre B cannot list the checks of A');

select tests.authenticate_as_anon();
select throws_ok($$ select public.attendance_location_wanted() $$, '42501', null,
  'anonymous visitors cannot call attendance_location_wanted');

select * from finish();
rollback;
