-- Test only: the parts of a Supabase project that the migration relies on.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;

create schema auth;
create table auth.users (id uuid primary key);

create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
  )::uuid
$$;

grant usage on schema auth, public to anon, authenticated, service_role;

-- Supabase hands new public tables to these roles by default; without this the revoke would be untested.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
