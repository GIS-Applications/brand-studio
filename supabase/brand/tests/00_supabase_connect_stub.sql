-- =============================================================================
-- IMITATION DE SUPABASE ET DE GIS CONNECT, POUR UNE BASE POSTGRES LOCALE ET JETABLE.
-- NE JAMAIS EXÉCUTER SUR UN PROJET SUPABASE : ces objets y existent déjà.
--
-- La partie Connect reproduit le calcul RÉEL des droits, recopié du dépôt gis-connect
-- (commit 9ac15a9) :
--   * migration 15 (connect_15_account_verification) : profile_is_usable, my_account ;
--   * migration 16 (connect_16_platform_catalog) : tables du catalogue, has_platform_access,
--     can, my_permissions, et l'inscription des plateformes (brand en `design`).
-- Calcul : fiche utilisable (active ET vérifiée) → plateforme `active` (design ou closed :
-- refus pour tous) → accès non retiré → (actions du rôle + exceptions grant) − deny.
-- Seule simplification : connect.profiles ne garde que les colonnes que ce calcul lit.
-- Si Connect change ces fonctions, recopier ici leur nouvelle version.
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

-- auth (comme dans Supabase : l'identifiant vient du jeton JWT) ------------------------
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

-- extensions (Supabase installe pgcrypto dans le schéma extensions) ---------------------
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

-- connect : fiches (colonnes lues par le calcul seulement) ------------------------------
create schema if not exists connect;
grant usage on schema connect to authenticated;

create table connect.profiles (
  id                    uuid primary key references auth.users (id) on delete cascade,
  full_name             text not null,
  is_active             boolean not null default true,
  must_change_password  boolean not null default false,
  verification          text not null default 'pending'
    constraint profiles_verification_valid check (verification in ('pending', 'verified', 'suspended')),
  suspended_reason      text,
  constraint profiles_suspension_has_reason check ((verification = 'suspended') = (suspended_reason is not null))
);
alter table connect.profiles enable row level security;
revoke all on table connect.profiles from public, anon, authenticated;

-- Migration 15 (recopie) ---------------------------------------------------------------
create or replace function connect.profile_is_usable(p_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select p.is_active and p.verification = 'verified'
    from connect.profiles as p
    where p.id = p_profile
  ), false)
$$;
revoke all on function connect.profile_is_usable(uuid) from public, anon, authenticated;

create or replace function connect.my_account()
returns table (full_name text, verification text, is_active boolean, must_change_password boolean)
language sql
stable
security definer
set search_path = ''
rows 1
as $$
  select p.full_name, p.verification, p.is_active, p.must_change_password
  from connect.profiles as p
  where p.id = (select auth.uid())
$$;
revoke all on function connect.my_account() from public, anon;
grant execute on function connect.my_account() to authenticated;

-- Migration 16 (recopie) : catalogue ------------------------------------------------------
create table connect.platforms (
  id         text primary key
    constraint platforms_id_format check (id ~ '^[a-z][a-z0-9_]{1,29}$'),
  name       text not null
    constraint platforms_name_length check (name = btrim(name) and length(name) between 1 and 80),
  url        text
    constraint platforms_url_format check (url is null or (url ~ '^https://[^[:space:]]+$' and length(url) <= 300)),
  status     text not null default 'design'
    constraint platforms_status_valid check (status in ('design', 'active', 'closed')),
  created_at timestamptz not null default now()
);

create table connect.platform_actions (
  key         text primary key
    constraint platform_actions_key_format check (key ~ '^[a-z][a-z0-9_]{1,29}\.[a-z][a-z0-9_]{0,59}$'),
  platform_id text not null references connect.platforms (id),
  label       text not null
    constraint platform_actions_label_length check (label = btrim(label) and length(label) between 1 and 120),
  sensitive   boolean not null default false,
  created_at  timestamptz not null default now(),
  constraint platform_actions_key_matches_platform check (split_part(key, '.', 1) = platform_id),
  constraint platform_actions_platform_key unique (platform_id, key)
);

create table connect.platform_roles (
  platform_id text not null references connect.platforms (id),
  role        text not null
    constraint platform_roles_role_format check (role ~ '^[a-z][a-z0-9_]{1,29}$'),
  label       text not null
    constraint platform_roles_label_length check (label = btrim(label) and length(label) between 1 and 80),
  created_at  timestamptz not null default now(),
  primary key (platform_id, role)
);

create table connect.platform_role_actions (
  platform_id text not null,
  role        text not null,
  action_key  text not null,
  created_at  timestamptz not null default now(),
  primary key (platform_id, role, action_key),
  foreign key (platform_id, role) references connect.platform_roles (platform_id, role) on delete cascade,
  foreign key (platform_id, action_key) references connect.platform_actions (platform_id, key)
);

create table connect.platform_access (
  profile_id  uuid not null references connect.profiles (id) on delete cascade,
  platform_id text not null,
  role        text not null,
  granted_by  uuid references connect.profiles (id) on delete set null,
  granted_at  timestamptz not null default now(),
  revoked_at  timestamptz,
  revoked_by  uuid references connect.profiles (id) on delete set null,
  primary key (profile_id, platform_id),
  foreign key (platform_id, role) references connect.platform_roles (platform_id, role),
  constraint platform_access_revoked_by_needs_date check (revoked_by is null or revoked_at is not null),
  constraint platform_access_revoked_after_grant check (revoked_at is null or revoked_at >= granted_at)
);

create table connect.action_overrides (
  profile_id uuid not null references connect.profiles (id) on delete cascade,
  action_key text not null references connect.platform_actions (key),
  effect     text not null
    constraint action_overrides_effect_valid check (effect in ('grant', 'deny')),
  reason     text not null
    constraint action_overrides_reason_length check (reason = btrim(reason) and length(reason) between 1 and 500),
  created_by uuid references connect.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (profile_id, action_key)
);

alter table connect.platforms enable row level security;
alter table connect.platform_actions enable row level security;
alter table connect.platform_roles enable row level security;
alter table connect.platform_role_actions enable row level security;
alter table connect.platform_access enable row level security;
alter table connect.action_overrides enable row level security;
revoke all on table connect.platforms, connect.platform_actions, connect.platform_roles,
  connect.platform_role_actions, connect.platform_access, connect.action_overrides
  from public, anon, authenticated;

-- Migration 16 (recopie) : les trois fonctions publiées -----------------------------------
create or replace function connect.has_platform_access(p_platform text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from connect.platform_access as a
    join connect.platforms as pl on pl.id = a.platform_id
    where a.profile_id = (select auth.uid())
      and a.platform_id = p_platform
      and a.revoked_at is null
      and pl.status = 'active'
      and connect.profile_is_usable(a.profile_id)
  )
$$;
revoke all on function connect.has_platform_access(text) from public, anon;
grant execute on function connect.has_platform_access(text) to authenticated;

create or replace function connect.can(p_action text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from connect.platform_access as a
    join connect.platforms as pl on pl.id = a.platform_id
    where a.profile_id = (select auth.uid())
      and a.platform_id = split_part(p_action, '.', 1)
      and a.revoked_at is null
      and pl.status = 'active'
      and connect.profile_is_usable(a.profile_id)
      and (
        exists (select 1 from connect.platform_role_actions as ra
                where ra.platform_id = a.platform_id and ra.role = a.role and ra.action_key = p_action)
        or exists (select 1 from connect.action_overrides as o
                   where o.profile_id = a.profile_id and o.action_key = p_action and o.effect = 'grant')
      )
      and not exists (select 1 from connect.action_overrides as o
                      where o.profile_id = a.profile_id and o.action_key = p_action and o.effect = 'deny')
  )
$$;
revoke all on function connect.can(text) from public, anon;
grant execute on function connect.can(text) to authenticated;

create or replace function connect.my_permissions(p_platform text)
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  with acces as (
    select a.profile_id, a.platform_id, a.role
    from connect.platform_access as a
    join connect.platforms as pl on pl.id = a.platform_id
    where a.profile_id = (select auth.uid())
      and a.platform_id = p_platform
      and a.revoked_at is null
      and pl.status = 'active'
      and connect.profile_is_usable(a.profile_id)
  ),
  permises as (
    select ra.action_key
    from acces
    join connect.platform_role_actions as ra on ra.platform_id = acces.platform_id and ra.role = acces.role
    union
    select o.action_key
    from acces
    join connect.action_overrides as o on o.profile_id = acces.profile_id and o.effect = 'grant'
    join connect.platform_actions as pa on pa.key = o.action_key and pa.platform_id = acces.platform_id
  )
  select pe.action_key
  from permises as pe
  where not exists (select 1 from acces
                    join connect.action_overrides as o on o.profile_id = acces.profile_id
                    where o.action_key = pe.action_key and o.effect = 'deny')
  order by pe.action_key
$$;
revoke all on function connect.my_permissions(text) from public, anon;
grant execute on function connect.my_permissions(text) to authenticated;

-- Migration 16 (recopie) : plateformes inscrites -------------------------------------------
insert into connect.platforms (id, name, url, status) values
  ('connect', 'GIS Connect',  null, 'active'),
  ('mail',    'Mail Pro',     null, 'design'),
  ('brand',   'Brand Studio', null, 'design');
