-- =============================================================================
-- brand_01_schema : schéma « brand » de Brand Studio sur la base partagée.
--
-- PROJET, NON APPLIQUÉ. Testé uniquement sur une base locale jetable
-- (npm run test:db). Ne s'applique au distant qu'après l'audit et le feu vert
-- explicite de Kay, une migration à la fois, avec apply_migration, après
-- list_migrations. Jamais de db push ni de db reset.
--
-- Règles (docs/BRANCHEMENT.md du dépôt gis-connect) :
--   * tout est dans le schéma brand : rien n'est créé ailleurs ;
--   * aucune table de comptes, de rôles ou de droits : les comptes et les droits
--     viennent de GIS Connect (connect.can, connect.has_platform_access) ;
--   * les tables peuvent référencer auth.users(id) ;
--   * RLS activée partout, sans politique : aucune lecture ni écriture directe ;
--     tout passe par les fonctions de brand_02, qui appellent connect.can ;
--   * aucune règle d'accès fondée sur user_metadata.
-- =============================================================================

create schema if not exists brand;
comment on schema brand is 'Brand Studio (GIS Brand & Print Studio). Comptes et droits : GIS Connect, plateforme « brand ».';

-- Le schéma n'est utilisable que par les personnes connectées (fonctions) et par
-- les Edge Functions de vérification publique (service_role). anon : rien.
revoke all on schema brand from public;
grant usage on schema brand to authenticated, service_role;

-- 1. Personnel badgé ----------------------------------------------------------
create table brand.staff (
  id               uuid primary key default gen_random_uuid(),
  matricule        text not null unique check (matricule ~ '^[A-Z0-9][A-Z0-9-]{2,39}$'),
  nom_complet      text not null check (char_length(nom_complet) between 2 and 120),
  poste            text not null check (char_length(poste) between 2 and 120),
  departement      text not null check (char_length(departement) between 2 and 80),
  telephone        text check (telephone is null or char_length(telephone) <= 40),
  email            text check (email is null or char_length(email) <= 160),
  photo_path       text check (photo_path is null or photo_path ~ '^staff/[A-Za-z0-9._-]+$'),
  statut           text not null default 'ACTIF' check (statut in ('ACTIF', 'SUSPENDU', 'EXPIRE')),
  date_expiration  date not null,
  -- Compte GIS Connect de l'agent (même base) : NULL = agent sans compte, saisi à la main.
  connect_user_id  uuid unique references auth.users (id) on delete set null,
  created_by       uuid references auth.users (id) on delete set null,
  created_by_name  text,
  updated_by       uuid references auth.users (id) on delete set null,
  updated_by_name  text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index staff_statut_idx on brand.staff (statut);

-- 2. Compteurs de numérotation (GIS-3D-2026-001…) -----------------------------
create table brand.doc_counters (
  doc_prefix text not null,
  doc_year   int  not null,
  last_seq   int  not null default 0,
  primary key (doc_prefix, doc_year)
);

-- 3. Registre des documents officiels -----------------------------------------
create table brand.documents (
  id                 uuid primary key default gen_random_uuid(),
  reference          text not null unique,
  type_doc           text not null check (type_doc in ('CERTIFICAT_3D', 'MACARON', 'ORDRE_MISSION')),
  client_nom         text not null check (char_length(client_nom) between 2 and 160),
  site_adresse       text,
  service_concerne   text,
  agents_ids         jsonb not null default '[]'::jsonb check (jsonb_typeof(agents_ids) = 'array'),
  date_intervention  date not null,
  date_fin           date,
  prochain_controle  date,
  observations       text,
  details            jsonb not null default '{}'::jsonb check (pg_column_size(details) <= 16384),
  -- HMAC-SHA256 du contenu, calculé par l'Edge Function avec son secret de signature.
  verification_hash  text not null check (verification_hash ~ '^[0-9a-f]{64}$'),
  statut             text not null default 'VALIDE' check (statut in ('VALIDE', 'ANNULE', 'EXPIRE')),
  issued_by          uuid references auth.users (id) on delete set null,
  issued_by_name     text,
  annule_at          timestamptz,
  annule_by          uuid references auth.users (id) on delete set null,
  annule_motif       text,
  created_at         timestamptz not null default now(),
  check (date_fin is null or date_fin >= date_intervention)
);
create index documents_type_idx on brand.documents (type_doc, created_at desc);

-- 4. Fiches d'intervention ----------------------------------------------------
create table brand.interventions (
  id                          uuid primary key default gen_random_uuid(),
  reference                   text not null unique,
  client_nom                  text not null check (char_length(client_nom) between 2 and 160),
  site_adresse                text,
  superviseur_nom             text,
  date_intervention           date not null,
  produits_appliques          jsonb not null default '[]'::jsonb check (jsonb_typeof(produits_appliques) = 'array'),
  observations                text,
  recommandations             text,
  signature_client_path       text check (signature_client_path is null or signature_client_path ~ '^signatures/[A-Za-z0-9._-]+$'),
  signature_superviseur_path  text check (signature_superviseur_path is null or signature_superviseur_path ~ '^signatures/[A-Za-z0-9._-]+$'),
  verification_hash           text not null check (verification_hash ~ '^[0-9a-f]{64}$'),
  created_by                  uuid references auth.users (id) on delete set null,
  created_by_name             text,
  created_at                  timestamptz not null default now()
);

-- 5. Paramètres officiels (une seule ligne) -----------------------------------
-- Valeurs réelles de l'entreprise (reprises de la V1), pas des données fictives.
create table brand.settings (
  id                 int primary key default 1 check (id = 1),
  adresse_siege      text not null default 'Kinshasa, République Démocratique du Congo',
  telephones         text not null default '+243 991 599 600 / +243 830 240 073',
  email_officiel     text not null default 'contact@gis-rdc.com',
  site_web           text not null default 'www.gis-rdc.com',
  rccm               text not null default 'CD/KIN/RCCM/14-A-05630',
  id_nat             text not null default '01-G4701-N54518E',
  nif                text not null default 'A0902274H',
  logo_path          text check (logo_path is null or logo_path ~ '^settings/[A-Za-z0-9._-]+$'),
  cachet_path        text check (cachet_path is null or cachet_path ~ '^settings/[A-Za-z0-9._-]+$'),
  signature_dg_path  text check (signature_dg_path is null or signature_dg_path ~ '^settings/[A-Za-z0-9._-]+$'),
  updated_by         uuid references auth.users (id) on delete set null,
  updated_by_name    text,
  updated_at         timestamptz not null default now()
);
insert into brand.settings (id) values (1);

-- 6. Journal des vérifications publiques (IP pseudonymisée, 90 jours) ---------
create table brand.verification_logs (
  id           bigint generated always as identity primary key,
  kind         text not null check (kind in ('BADGE', 'DOCUMENT')),
  subject      text not null check (char_length(subject) <= 60),
  staff_id     uuid references brand.staff (id) on delete set null,
  document_id  uuid references brand.documents (id) on delete set null,
  resultat     text not null check (resultat in ('VALIDE', 'SUSPENDU', 'EXPIRE', 'ANNULE', 'INTROUVABLE', 'CODE_INVALIDE')),
  ip_hash      text,
  checked_at   timestamptz not null default now()
);
create index verification_logs_subject_idx on brand.verification_logs (kind, subject, checked_at desc);
create index verification_logs_checked_idx on brand.verification_logs (checked_at);

-- 7. Journal des actions du studio --------------------------------------------
-- Journal métier (qui a émis, annulé, suspendu…). Les changements de DROITS sont
-- journalisés par Connect, pas ici.
create table brand.audit_log (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  actor_name  text,
  action      text not null,
  target      text,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index audit_log_created_idx on brand.audit_log (created_at desc);

-- 8. Limitation de débit des vérifications publiques --------------------------
create table brand.rate_limits (
  bucket        text not null,
  key           text not null,
  window_start  timestamptz not null,
  hits          int not null default 0,
  primary key (bucket, key, window_start)
);

-- 9. Clé de signature des documents (HMAC-SHA256 des codes de vérification) --
-- Générée dans la base à l'application : elle ne passe ni par Git ni par une
-- Edge Function. Lue seulement par les fonctions de brand_02 (security definer).
create table brand.signing_key (
  id          int primary key default 1 check (id = 1),
  secret      text not null,
  created_at  timestamptz not null default now()
);
insert into brand.signing_key (secret) values (encode(extensions.gen_random_bytes(32), 'hex'));

-- 10. Verrouillage : RLS partout, sans politique ; aucun droit direct sur les tables.
alter table brand.staff             enable row level security;
alter table brand.doc_counters      enable row level security;
alter table brand.documents         enable row level security;
alter table brand.interventions     enable row level security;
alter table brand.settings          enable row level security;
alter table brand.verification_logs enable row level security;
alter table brand.audit_log         enable row level security;
alter table brand.rate_limits       enable row level security;
alter table brand.signing_key       enable row level security;

revoke all on all tables in schema brand from public, anon, authenticated, service_role;
revoke all on all sequences in schema brand from public, anon, authenticated, service_role;
