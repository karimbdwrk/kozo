-- Two-factor authentication becomes a platform switch, off for now (test phase).
--
-- TODO(before the first real centre): turn it back on with a new migration:
--   update private.platform_settings set require_mfa = true;
-- While it is off, a stolen password is enough to open an account that has no
-- second factor. Acceptable only while the database holds test data.
--
-- Rules, enforced here (RLS) and mirrored by the apps:
--   * session verified with TOTP (aal2): always accepted;
--   * user WITH a verified factor: must still verify it (aal2), switch or not;
--   * user WITHOUT a factor: accepted at aal1 only when require_mfa is false.
--
-- private.is_aal2() keeps its name so the restrictive policies and the functions
-- already using it follow the switch without being rewritten. Read it as
-- "second factor satisfied".
-- TODO: sensitive tables (handicap, finances, exports) must require a real aal2
-- session whatever the switch: give them their own strict check when they come.

create table private.platform_settings (
  id boolean primary key default true check (id),
  require_mfa boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into private.platform_settings (id, require_mfa) values (true, false);

-- RLS on, no policy: only migrations / service_role change the switch.
alter table private.platform_settings enable row level security;
revoke all on private.platform_settings from public, anon, authenticated;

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
      and not exists (
        select 1
        from auth.mfa_factors f
        where f.user_id = (select auth.uid())
          and f.status = 'verified'
      )
    );
$$;

-- Lets the apps know whether to send a user without factor to the TOTP setup.
-- Fails closed: no settings row means "required".
create function public.mfa_required()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select s.require_mfa from private.platform_settings s), true);
$$;

revoke all on function public.mfa_required() from public, anon;
grant execute on function public.mfa_required() to authenticated;
