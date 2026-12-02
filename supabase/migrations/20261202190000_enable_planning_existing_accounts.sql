-- Beta: turn the planning module on for the accounts that exist today.
-- Paid plans will manage modules later (billing). New accounts still start
-- with no module. propagate_enabled_modules copies the list to each centre.
update public.billing_accounts
   set enabled_modules = array_append(enabled_modules, 'planning')
 where not ('planning' = any (enabled_modules));
