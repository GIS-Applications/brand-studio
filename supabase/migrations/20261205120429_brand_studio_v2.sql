-- ============================================================================
-- MIGRATION 003 : BRAND STUDIO V2 (plateforme)
-- Projet cible : GIS Projects. Les comptes viennent de GIS Connect (projet GIS Factura).
--
-- Principes :
--   * Aucune table gis_* n'est accessible par l'API publique (anon / authenticated).
--     Tout passe par les Edge Functions (service_role), qui vérifient le compte Connect.
--   * Plus de PIN : les rôles viennent de connect.profiles.app_role.
--   * Fichiers (photos, cachet, signatures) dans un bucket privé, servis par URL signée.
--   * Vérification publique : matricule exact (badge) ou référence + code HMAC (document).
-- Corrige les constats C1, C2, C3, C4 (côté données), E2, E4, E5, E6, N4, N5 de l'audit.
-- ============================================================================

-- 1. Retrait de l'ancien modèle d'autorisation (policies, helpers, vue, profils locaux)
drop policy if exists "gis_counters_service_only" on public.gis_doc_counters;
drop policy if exists "gis_documents_direction_update" on public.gis_documents;
drop policy if exists "gis_documents_operator_insert" on public.gis_documents;
drop policy if exists "gis_documents_operator_read" on public.gis_documents;
drop policy if exists "gis_interventions_operator_insert" on public.gis_interventions;
drop policy if exists "gis_interventions_operator_read" on public.gis_interventions;
drop policy if exists "gis_settings_direction_write" on public.gis_settings;
drop policy if exists "gis_settings_read" on public.gis_settings;
drop policy if exists "gis_staff_direction_delete" on public.gis_staff;
drop policy if exists "gis_staff_direction_update" on public.gis_staff;
drop policy if exists "gis_staff_operator_insert" on public.gis_staff;
drop policy if exists "gis_staff_operator_select" on public.gis_staff;
drop policy if exists "gis_verif_logs_direction_read" on public.gis_verification_logs;
drop policy if exists "gis_assets_direction_delete" on storage.objects;
drop policy if exists "gis_assets_operator_upload" on storage.objects;
drop policy if exists "gis_assets_public_read" on storage.objects;

drop view if exists public.gis_staff_public_verification;
drop table if exists public.gis_profiles;
drop function if exists public.gis_is_direction();
drop function if exists public.gis_is_staff_operator();

-- 2. Les comptes sont ceux de GIS Connect (autre projet) : plus de clé étrangère vers auth.users local
alter table public.gis_staff drop constraint if exists gis_staff_created_by_fkey;
alter table public.gis_documents drop constraint if exists gis_documents_issued_by_fkey;
alter table public.gis_interventions drop constraint if exists gis_interventions_created_by_fkey;

-- 3. Personnel
alter table public.gis_staff rename column photo_url to photo_path;
update public.gis_staff set photo_path = null where photo_path is not null and photo_path !~ '^staff/[A-Za-z0-9._-]+$';
alter table public.gis_staff
  add column if not exists created_by_name text,
  add column if not exists updated_by uuid,
  add column if not exists updated_by_name text,
  add constraint gis_staff_matricule_format check (matricule ~ '^[A-Z0-9][A-Z0-9-]{2,39}$'),
  add constraint gis_staff_nom_len check (char_length(nom_complet) between 2 and 120),
  add constraint gis_staff_poste_len check (char_length(poste) between 2 and 120),
  add constraint gis_staff_departement_len check (char_length(departement) between 2 and 80),
  add constraint gis_staff_telephone_len check (telephone is null or char_length(telephone) <= 40),
  add constraint gis_staff_email_len check (email is null or char_length(email) <= 160),
  add constraint gis_staff_photo_path check (photo_path is null or photo_path ~ '^staff/[A-Za-z0-9._-]+$');
drop index if exists public.idx_gis_staff_matricule; -- doublon de la contrainte UNIQUE

-- 4. Registre des documents
alter table public.gis_documents
  add column if not exists date_fin date,
  add column if not exists details jsonb not null default '{}'::jsonb,
  add column if not exists issued_by_name text,
  add column if not exists annule_at timestamptz,
  add column if not exists annule_by uuid,
  add column if not exists annule_motif text;
update public.gis_documents set verification_hash = encode(gen_random_bytes(32), 'hex')
  where verification_hash is null or verification_hash !~ '^[0-9a-f]{64}$';
alter table public.gis_documents
  alter column verification_hash set not null,
  add constraint gis_documents_hash_format check (verification_hash ~ '^[0-9a-f]{64}$'),
  add constraint gis_documents_client_len check (char_length(client_nom) between 2 and 160),
  add constraint gis_documents_details_size check (pg_column_size(details) <= 16384),
  add constraint gis_documents_dates check (date_fin is null or date_fin >= date_intervention);
drop index if exists public.idx_gis_documents_ref; -- doublon de la contrainte UNIQUE

-- 5. Fiches d'intervention : signatures dans le stockage privé, plus de base64 en base
alter table public.gis_interventions
  drop column if exists signature_client_data,
  drop column if exists signature_superviseur_data,
  add column if not exists signature_client_path text,
  add column if not exists signature_superviseur_path text,
  add column if not exists created_by_name text;
update public.gis_interventions set verification_hash = encode(gen_random_bytes(32), 'hex')
  where verification_hash is null or verification_hash !~ '^[0-9a-f]{64}$';
alter table public.gis_interventions
  alter column verification_hash set not null,
  add constraint gis_interventions_hash_format check (verification_hash ~ '^[0-9a-f]{64}$'),
  add constraint gis_interventions_client_len check (char_length(client_nom) between 2 and 160),
  add constraint gis_interventions_sig_paths check (
    (signature_client_path is null or signature_client_path ~ '^signatures/[A-Za-z0-9._-]+$') and
    (signature_superviseur_path is null or signature_superviseur_path ~ '^signatures/[A-Za-z0-9._-]+$'));
drop index if exists public.idx_gis_interventions_ref;

-- 6. Paramètres : plus de PIN, visuels officiels dans le stockage privé
alter table public.gis_settings
  drop column if exists pin_direction,
  drop column if exists cachet_png,
  drop column if exists signature_dg_png,
  drop column if exists logo_custom_png,
  add column if not exists cachet_path text,
  add column if not exists signature_dg_path text,
  add column if not exists logo_path text,
  add column if not exists updated_by uuid,
  add column if not exists updated_by_name text,
  add constraint gis_settings_asset_paths check (
    (cachet_path is null or cachet_path ~ '^settings/[A-Za-z0-9._-]+$') and
    (signature_dg_path is null or signature_dg_path ~ '^settings/[A-Za-z0-9._-]+$') and
    (logo_path is null or logo_path ~ '^settings/[A-Za-z0-9._-]+$'));

-- 7. Journal des vérifications publiques (badges et documents), IP hachée, durée de conservation 90 jours
drop table if exists public.gis_verification_logs;
create table public.gis_verification_logs (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('BADGE', 'DOCUMENT')),
  subject text not null check (char_length(subject) <= 60),
  staff_id uuid references public.gis_staff(id) on delete set null,
  document_id uuid references public.gis_documents(id) on delete set null,
  resultat text not null check (resultat in ('VALIDE', 'SUSPENDU', 'EXPIRE', 'ANNULE', 'INTROUVABLE', 'CODE_INVALIDE')),
  ip_hash text,
  checked_at timestamptz not null default now()
);
create index idx_gis_verif_logs_subject on public.gis_verification_logs (kind, subject, checked_at desc);
create index idx_gis_verif_logs_checked on public.gis_verification_logs (checked_at);

-- 8. Journal d'audit des actions sensibles (statuts, réglages, annulations)
create table if not exists public.gis_audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  actor_name text,
  action text not null,
  target text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_gis_audit_created on public.gis_audit_log (created_at desc);

-- 9. Limitation de débit (fenêtre fixe) pour les endpoints publics
create table if not exists public.gis_rate_limits (
  bucket text not null,
  key text not null,
  window_start timestamptz not null,
  hits int not null default 0,
  primary key (bucket, key, window_start)
);

create or replace function public.gis_rate_hit(p_bucket text, p_key text, p_limit int, p_window_seconds int)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits int;
begin
  insert into public.gis_rate_limits as r (bucket, key, window_start, hits)
  values (p_bucket, p_key, v_window, 1)
  on conflict (bucket, key, window_start) do update set hits = r.hits + 1
  returning hits into v_hits;
  return v_hits <= p_limit;
end;
$$;

-- 10. Purge : journaux de vérification > 90 jours, compteurs de débit > 1 jour
create or replace function public.gis_purge_old_rows()
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.gis_verification_logs where checked_at < now() - interval '90 days';
  delete from public.gis_rate_limits where window_start < now() - interval '1 day';
$$;

-- 11. Numérotation officielle : année de Kinshasa (UTC+1), fonction réservée au service_role
create or replace function public.gis_next_reference(p_type text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_prefix text;
  v_year int := extract(year from (now() at time zone 'Africa/Kinshasa'))::int;
  v_seq int;
begin
  v_prefix := case upper(p_type)
    when 'CERTIFICAT_3D' then 'GIS-3D'
    when 'MACARON' then 'GIS-MAC'
    when 'ORDRE_MISSION' then 'GIS-OM'
    when 'INTERVENTION' then 'GIS-INT'
    else null
  end;
  if v_prefix is null then
    raise exception 'Type de document inconnu : %', p_type;
  end if;

  insert into public.gis_doc_counters (doc_prefix, doc_year, last_seq)
  values (v_prefix, v_year, 1)
  on conflict (doc_prefix, doc_year)
  do update set last_seq = public.gis_doc_counters.last_seq + 1
  returning last_seq into v_seq;

  return format('%s-%s-%s', v_prefix, v_year, lpad(v_seq::text, 3, '0'));
end;
$$;

alter function public.gis_touch_updated_at() set search_path = public, pg_temp;

-- 12. Statut EXPIRE calculé (constat faible « EXPIRE jamais calculé »)
create or replace view public.gis_staff_effective
with (security_invoker = true) as
select s.*,
  case
    when s.statut = 'SUSPENDU' then 'SUSPENDU'
    when s.statut = 'EXPIRE' or s.date_expiration < (now() at time zone 'Africa/Kinshasa')::date then 'EXPIRE'
    else 'ACTIF'
  end as statut_effectif
from public.gis_staff s;

-- 13. Verrouillage : RLS partout, aucun droit pour anon / authenticated, service_role seul
alter table public.gis_staff enable row level security;
alter table public.gis_documents enable row level security;
alter table public.gis_interventions enable row level security;
alter table public.gis_settings enable row level security;
alter table public.gis_doc_counters enable row level security;
alter table public.gis_verification_logs enable row level security;
alter table public.gis_audit_log enable row level security;
alter table public.gis_rate_limits enable row level security;

revoke all on table
  public.gis_staff, public.gis_documents, public.gis_interventions, public.gis_settings,
  public.gis_doc_counters, public.gis_verification_logs, public.gis_audit_log, public.gis_rate_limits,
  public.gis_staff_effective
from anon, authenticated;

grant select, insert, update, delete on table
  public.gis_staff, public.gis_documents, public.gis_interventions, public.gis_settings,
  public.gis_doc_counters, public.gis_verification_logs, public.gis_audit_log, public.gis_rate_limits
to service_role;
grant select on public.gis_staff_effective to service_role;

revoke execute on function
  public.gis_next_reference(text),
  public.gis_rate_hit(text, text, int, int),
  public.gis_purge_old_rows(),
  public.gis_touch_updated_at()
from public, anon, authenticated;
grant execute on function
  public.gis_next_reference(text),
  public.gis_rate_hit(text, text, int, int),
  public.gis_purge_old_rows()
to service_role;

-- 14. Stockage privé (plus de SVG, plus d'accès public ; lecture par URL signée uniquement)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('gis-assets', 'gis-assets', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set
  public = false,
  file_size_limit = 2097152,
  allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp'];
