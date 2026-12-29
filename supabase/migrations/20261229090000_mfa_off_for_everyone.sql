-- Two-factor authentication fully off while the switch is off (test phase).
--
-- Before (20261203100000): with require_mfa = false, a user WITHOUT a factor got
-- in at aal1, but a user who had set one up still had to type the code.
-- Now: with require_mfa = false, nobody is asked for a code. Factors already set
-- up are kept untouched, so turning the switch back on needs nothing else.
--
-- TODO(before the first real centre): turn it back on with a new migration
--   (update private.platform_settings set require_mfa = true;)
-- or add a per-account opt-in (account settings), checked here as well.
-- While it is off, a password alone opens any account. Acceptable only while
-- the database holds test data.

create or replace function private.is_aal2()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
    or (
      (select auth.uid()) is not null
      and not coalesce((select s.require_mfa from private.platform_settings s), true)
    );
$$;
