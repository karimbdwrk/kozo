-- Two-factor switch (private.platform_settings.require_mfa):
--   off: everyone gets in at aal1, with or without a verified factor
--        (20261229090000); isolation between centres is unchanged;
--   on : aal1 gets nothing, with or without a factor.
begin;
select plan(13);

select tests.seed_two_centres();

-- staff_a has a verified TOTP factor; owner_a has none.
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at, secret)
values (gen_random_uuid(), tests.uid('staff_a'), 'test', 'totp', 'verified', now(), now(), 'JBSWY3DPEHPK3PXP');

-- Switch off (default of the migration).
select tests.authenticate_as('owner_a', 'aal1');
select is(public.mfa_required(), false, 'off: the apps are told MFA is optional');
select is((select count(*) from public.organizations), 1::bigint,
  'off: a user without factor sees their centre at aal1');
select is((select count(*) from public.organizations where id = tests.org_id('centre-b')), 0::bigint,
  'off: still nothing from another centre');
select lives_ok(
  $$ insert into public.companies (organization_id, name) values (tests.org_id('centre-a'), 'Entreprise test') $$,
  'off: a user without factor can write in their centre at aal1');
select throws_ok(
  $$ insert into public.companies (organization_id, name) values (tests.org_id('centre-b'), 'x') $$,
  '42501', null, 'off: cannot write into another centre');

select tests.authenticate_as('staff_a', 'aal1');
select is((select count(*) from public.organizations), 1::bigint,
  'off: a user with a verified factor sees their centre without typing the code');
select is((select count(*) from public.organizations where id = tests.org_id('centre-b')), 0::bigint,
  'off: that user still sees nothing from another centre');
select throws_ok(
  $$ insert into public.companies (organization_id, name) values (tests.org_id('centre-b'), 'x') $$,
  '42501', null, 'off: that user cannot write into another centre');
select tests.authenticate_as('staff_a', 'aal2');
select is((select count(*) from public.organizations), 1::bigint,
  'off: a verified session works too');

select tests.authenticate_as_anon();
select throws_ok($$ select public.mfa_required() $$, '42501', null,
  'anonymous visitors cannot call mfa_required');

-- Switch on.
select tests.clear_authentication();
update private.platform_settings set require_mfa = true;

select tests.authenticate_as('owner_a', 'aal1');
select is(public.mfa_required(), true, 'on: the apps are told MFA is required');
select is((select count(*) from public.organizations), 0::bigint,
  'on: a user without factor gets nothing at aal1');
select tests.authenticate_as('staff_a', 'aal1');
select is((select count(*) from public.organizations), 0::bigint,
  'on: a user with a factor gets nothing until they verify it');

select * from finish();
rollback;
