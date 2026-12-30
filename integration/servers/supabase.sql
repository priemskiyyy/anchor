-- What Supabase's own Postgres image has before Supabase Auth creates its tables.
create schema auth;
create role anon;
create role authenticated;
create role service_role;
