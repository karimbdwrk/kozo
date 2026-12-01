-- New permission resources for campuses and rooms.
-- Kept in their own migration: a new enum value cannot be used in the
-- transaction that adds it.

alter type public.permission_resource add value if not exists 'campuses';
alter type public.permission_resource add value if not exists 'rooms';
