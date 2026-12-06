-- =============================================================================
-- IMITATION MINIMALE DE SUPABASE ET DE GIS CONNECT (C1b), POUR UNE BASE
-- POSTGRES LOCALE ET JETABLE. NE JAMAIS EXÉCUTER SUR UN PROJET SUPABASE.
--
-- connect.can et connect.my_account sont des doublures : elles lisent la table
-- stub.grants remplie par le test. Les vraies fonctions viendront de la PR C1b
-- du dépôt gis-connect ; seule leur signature compte ici.
-- =============================================================================

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end
$$;

-- auth (comme dans Supabase : l'identifiant vient du jeton JWT)
create schema if not exists auth;
grant usage on schema auth to anon, authenticated, service_role;
create table if not exists auth.users (id uuid primary key, email text unique);
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- extensions (Supabase installe pgcrypto dans le schéma extensions)
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
grant usage on schema extensions to anon, authenticated, service_role;

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end
$$;

-- Doublure de GIS Connect
create schema if not exists stub;
create table stub.accounts (id uuid primary key references auth.users (id), full_name text not null);
create table stub.grants (user_id uuid not null references auth.users (id), action text not null, primary key (user_id, action));

create schema if not exists connect;
grant usage on schema connect to authenticated;

create function connect.can(p_action text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from stub.grants g where g.user_id = auth.uid() and g.action = p_action)
$$;

create function connect.my_account()
returns table (full_name text, verification text, must_change_password boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select a.full_name, 'verified'::text, false from stub.accounts a where a.id = auth.uid()
$$;

revoke all on function connect.can(text), connect.my_account() from public, anon;
grant execute on function connect.can(text), connect.my_account() to authenticated;
