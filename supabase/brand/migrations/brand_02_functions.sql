-- =============================================================================
-- brand_02_functions : fonctions de Brand Studio (schéma brand).
--
-- PROJET, NON APPLIQUÉ. Même procédure que brand_01 (audit et feu vert de Kay,
-- une migration à la fois, apply_migration après list_migrations).
--
-- Trois familles :
--   1. fonctions internes (brand._*) : exécutables par personne, utilisées par
--      les autres fonctions ;
--   2. fonctions du studio : appelées AVEC LE JETON de la personne connectée ;
--      chacune appelle brand._require('brand.<action>') EN PREMIER, qui
--      interroge connect.can ;
--   3. fonctions de vérification publique (QR) : service_role seulement,
--      appelées par les Edge Functions de vérification. Elles ne décident
--      d'aucun droit : elles disent si un badge ou un document est valide.
--
-- Toutes : security definer, search_path vide, noms qualifiés. Les droits
-- d'exécution sont posés à la fin (revoke public, anon puis grant ciblé).
--
-- Dépend de GIS Connect, signatures RÉELLES (migrations connect_15 et connect_16,
-- appliquées sur la base partagée) :
--   connect.can(p_action text) returns boolean            (C1b-2a)
--   connect.my_account() returns table (full_name text, verification text,
--                                       is_active boolean, must_change_password boolean)  (C1b-1)
-- connect.can répond false (jamais d'erreur) si la fiche n'est pas utilisable, si la
-- plateforme brand n'est pas `active` (design ou closed : refus pour tous), si l'accès
-- est retiré, ou si une exception deny existe (le deny gagne).
-- Seules brand._require et brand._actor_name appellent Connect (avec connect.can dans
-- brand.dashboard et brand._settings_json).
-- =============================================================================

-- 1. Fonctions internes ---------------------------------------------------------

-- Refus par défaut : sans compte connecté ou sans droit, l'action est refusée.
-- connect.can fait tout le calcul (fiche, plateforme active, accès, rôle, exceptions) ;
-- un false (ou un NULL, par prudence) devient l'erreur 42501.
create function brand._require(p_action text)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- Même format que connect.platform_actions.key, limité à la plateforme brand.
  if p_action is null or p_action !~ '^brand\.[a-z][a-z0-9_]{0,59}$' then
    raise exception using errcode = '22023', message = 'Action inconnue';
  end if;
  if auth.uid() is null or not coalesce(connect.can(p_action), false) then
    raise exception using errcode = '42501', message = 'Action non autorisée', detail = p_action;
  end if;
end;
$$;

-- Nom affiché de la personne connectée : colonne full_name de connect.my_account().
-- Appelée seulement après brand._require, donc pour une fiche utilisable.
create function brand._actor_name()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select a.full_name from connect.my_account() as a limit 1
$$;

create function brand._audit(p_action text, p_target text, p_details jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into brand.audit_log (actor_id, actor_name, action, target, details)
  values (auth.uid(), brand._actor_name(), p_action, p_target, coalesce(p_details, '{}'::jsonb));
$$;

-- Numérotation officielle, à l'année de Kinshasa (UTC+1).
create function brand._next_reference(p_type text)
returns text
language plpgsql
security definer
set search_path = ''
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
  end;
  if v_prefix is null then
    raise exception using errcode = '22023', message = 'Type de document inconnu';
  end if;
  insert into brand.doc_counters as c (doc_prefix, doc_year, last_seq)
  values (v_prefix, v_year, 1)
  on conflict (doc_prefix, doc_year) do update set last_seq = c.last_seq + 1
  returning last_seq into v_seq;
  return format('%s-%s-%s', v_prefix, v_year, lpad(v_seq::text, 3, '0'));
end;
$$;

-- Code de vérification : HMAC-SHA256 de « v2|référence|type|client|date ».
create function brand._sign(p_reference text, p_type text, p_client text, p_date date)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select encode(
    extensions.hmac(
      convert_to(concat_ws('|', 'v2', p_reference, p_type, p_client, to_char(p_date, 'YYYY-MM-DD')), 'UTF8'),
      convert_to(k.secret, 'UTF8'),
      'sha256'),
    'hex')
  from brand.signing_key as k
  where k.id = 1
$$;

create function brand._short_code(p_hash text)
returns text
language sql
immutable
set search_path = ''
as $$
  select upper(substr(p_hash, 1, 4) || '-' || substr(p_hash, 5, 4) || '-' || substr(p_hash, 9, 4))
$$;

create function brand._statut_effectif(p_statut text, p_expiration date)
returns text
language sql
stable
set search_path = ''
as $$
  select case
    when p_statut = 'SUSPENDU' then 'SUSPENDU'
    when p_statut = 'EXPIRE' or p_expiration < (now() at time zone 'Africa/Kinshasa')::date then 'EXPIRE'
    else 'ACTIF'
  end
$$;

create function brand._clean(p_value text, p_label text, p_min int, p_max int)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := nullif(btrim(coalesce(p_value, '')), '');
begin
  if v is null then
    if p_min > 0 then
      raise exception using errcode = '22023', message = format('%s est obligatoire.', p_label);
    end if;
    return null;
  end if;
  if char_length(v) < p_min or char_length(v) > p_max then
    raise exception using errcode = '22023', message = format('%s : entre %s et %s caractères.', p_label, p_min, p_max);
  end if;
  return v;
end;
$$;

create function brand._staff_json(s brand.staff)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select to_jsonb(s) || jsonb_build_object('statut_effectif', brand._statut_effectif(s.statut, s.date_expiration))
$$;

create function brand._document_json(d brand.documents)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select to_jsonb(d) || jsonb_build_object('verification_code', brand._short_code(d.verification_hash))
$$;

-- Cachet et signature du DG : réservés à qui peut émettre un document officiel
-- (brand.emettre_document). Sans ce droit, les paramètres sont renvoyés SANS ces
-- deux chemins : l'appelant n'obtient que les coordonnées et le logo.
create function brand._settings_json(s brand.settings)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when coalesce(connect.can('brand.emettre_document'), false)
              then to_jsonb(s)
              else to_jsonb(s) - 'cachet_path' - 'signature_dg_path' end
$$;

-- 2. Fonctions du studio (jeton de la personne connectée) ------------------------

create function brand.dashboard()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform brand._require('brand.voir_tableau_de_bord');
  return jsonb_build_object(
    'agents_actifs', (select count(*) from brand.staff s where brand._statut_effectif(s.statut, s.date_expiration) = 'ACTIF'),
    'certificats', (select count(*) from brand.documents d where d.type_doc in ('CERTIFICAT_3D', 'MACARON') and d.statut <> 'ANNULE'),
    'ordres_mission', (select count(*) from brand.documents d where d.type_doc = 'ORDRE_MISSION' and d.statut <> 'ANNULE'),
    'interventions', (select count(*) from brand.interventions),
    'derniers_documents', coalesce((
      select jsonb_agg(x order by x.created_at desc) from (
        select d.reference, d.type_doc, d.client_nom, d.issued_by_name, d.created_at
        from brand.documents d order by d.created_at desc limit 8) x), '[]'::jsonb),
    'dernieres_interventions', coalesce((
      select jsonb_agg(x order by x.created_at desc) from (
        select i.reference, i.client_nom, i.created_by_name, i.created_at
        from brand.interventions i order by i.created_at desc limit 8) x), '[]'::jsonb),
    -- Le journal n'est montré qu'à qui a le droit de le voir.
    'dernieres_actions', case when coalesce(connect.can('brand.voir_journal'), false) then coalesce((
      select jsonb_agg(x order by x.created_at desc) from (
        select a.action, a.target, a.actor_name, a.created_at
        from brand.audit_log a order by a.created_at desc limit 8) x), '[]'::jsonb) end
  );
end;
$$;

create function brand.staff_list()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform brand._require('brand.voir_agents');
  return coalesce((select jsonb_agg(brand._staff_json(s) order by s.nom_complet) from brand.staff s), '[]'::jsonb);
end;
$$;

create function brand.staff_create(
  p_matricule text,
  p_nom_complet text,
  p_poste text,
  p_departement text,
  p_date_expiration date,
  p_telephone text default null,
  p_email text default null,
  p_photo_path text default null,
  p_connect_user_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row brand.staff;
  v_email text;
begin
  perform brand._require('brand.creer_agent');
  v_email := brand._clean(p_email, 'L''e-mail', 0, 160);
  if v_email is not null and v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception using errcode = '22023', message = 'L''e-mail n''est pas valide.';
  end if;
  if p_date_expiration is null then
    raise exception using errcode = '22023', message = 'La date d''expiration est obligatoire.';
  end if;
  begin
    insert into brand.staff (matricule, nom_complet, poste, departement, telephone, email, photo_path,
                             date_expiration, connect_user_id, created_by, created_by_name, updated_by, updated_by_name)
    values (upper(btrim(coalesce(p_matricule, ''))),
            brand._clean(p_nom_complet, 'Le nom complet', 2, 120),
            brand._clean(p_poste, 'Le poste', 2, 120),
            brand._clean(p_departement, 'Le département', 2, 80),
            brand._clean(p_telephone, 'Le téléphone', 0, 40),
            v_email, p_photo_path, p_date_expiration, p_connect_user_id,
            auth.uid(), brand._actor_name(), auth.uid(), brand._actor_name())
    returning * into v_row;
  exception
    when unique_violation then
      raise exception using errcode = '23505', message = 'Ce matricule, ou ce compte GIS Connect, a déjà un badge.';
    when foreign_key_violation then
      raise exception using errcode = '23503', message = 'Ce compte GIS Connect n''existe pas.';
    when check_violation then
      raise exception using errcode = '23514', message = 'Matricule invalide (lettres majuscules, chiffres et tirets).';
  end;
  return brand._staff_json(v_row);
end;
$$;

-- Le lien Connect n'est jamais modifié après la création (copie unique, sans synchronisation).
-- Renvoie aussi l'ancienne photo, que l'appelant supprime du stockage si elle a changé.
create function brand.staff_update(
  p_id uuid,
  p_nom_complet text,
  p_poste text,
  p_departement text,
  p_date_expiration date,
  p_telephone text default null,
  p_email text default null,
  p_photo_path text default null,
  p_remove_photo boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
  v_row brand.staff;
  v_email text;
begin
  perform brand._require('brand.modifier_agent');
  v_email := brand._clean(p_email, 'L''e-mail', 0, 160);
  if v_email is not null and v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception using errcode = '22023', message = 'L''e-mail n''est pas valide.';
  end if;
  select s.photo_path into v_old from brand.staff s where s.id = p_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Agent introuvable.';
  end if;
  update brand.staff s set
    nom_complet = brand._clean(p_nom_complet, 'Le nom complet', 2, 120),
    poste = brand._clean(p_poste, 'Le poste', 2, 120),
    departement = brand._clean(p_departement, 'Le département', 2, 80),
    telephone = brand._clean(p_telephone, 'Le téléphone', 0, 40),
    email = v_email,
    date_expiration = coalesce(p_date_expiration, s.date_expiration),
    photo_path = case when p_remove_photo then null else coalesce(p_photo_path, s.photo_path) end,
    updated_by = auth.uid(),
    updated_by_name = brand._actor_name(),
    updated_at = now()
  where s.id = p_id
  returning * into v_row;
  return brand._staff_json(v_row) || jsonb_build_object(
    'old_photo_path', case when v_old is distinct from v_row.photo_path then v_old end);
end;
$$;

create function brand.staff_set_status(p_id uuid, p_statut text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row brand.staff;
  v_before text;
begin
  perform brand._require('brand.changer_statut_badge');
  if p_statut is null or p_statut not in ('ACTIF', 'SUSPENDU') then
    raise exception using errcode = '22023', message = 'Statut invalide (ACTIF ou SUSPENDU).';
  end if;
  select s.statut into v_before from brand.staff s where s.id = p_id for update;
  if not found then
    raise exception using errcode = 'P0002', message = 'Agent introuvable.';
  end if;
  update brand.staff s set statut = p_statut, updated_by = auth.uid(), updated_by_name = brand._actor_name(), updated_at = now()
  where s.id = p_id
  returning * into v_row;
  perform brand._audit('staff.set_status', v_row.matricule, jsonb_build_object('avant', v_before, 'apres', p_statut));
  return brand._staff_json(v_row);
end;
$$;

create function brand.documents_list(p_type text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform brand._require('brand.voir_documents');
  return coalesce((
    select jsonb_agg(brand._document_json(d) order by d.created_at desc)
    from (select * from brand.documents x where p_type is null or x.type_doc = p_type
          order by x.created_at desc limit 200) d), '[]'::jsonb);
end;
$$;

create function brand.document_issue(
  p_type text,
  p_client_nom text,
  p_date_intervention date,
  p_site_adresse text default null,
  p_service_concerne text default null,
  p_agents_ids jsonb default '[]'::jsonb,
  p_date_fin date default null,
  p_prochain_controle date default null,
  p_observations text default null,
  p_details jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client text;
  v_reference text;
  v_row brand.documents;
begin
  perform brand._require('brand.emettre_document');
  v_client := brand._clean(p_client_nom, 'Le nom du client', 2, 160);
  if p_type is null or p_type not in ('CERTIFICAT_3D', 'MACARON', 'ORDRE_MISSION') then
    raise exception using errcode = '22023', message = 'Type de document inconnu.';
  end if;
  if p_date_intervention is null then
    raise exception using errcode = '22023', message = 'La date d''intervention est obligatoire.';
  end if;
  if jsonb_typeof(coalesce(p_agents_ids, '[]'::jsonb)) <> 'array'
     or exists (select 1 from jsonb_array_elements(coalesce(p_agents_ids, '[]'::jsonb)) e
                where jsonb_typeof(e) <> 'string'
                   or e #>> '{}' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                   or not exists (select 1 from brand.staff s where s.id = (e #>> '{}')::uuid)) then
    raise exception using errcode = '22023', message = 'Agent inconnu dans la liste des agents.';
  end if;
  v_reference := brand._next_reference(p_type);
  insert into brand.documents (reference, type_doc, client_nom, site_adresse, service_concerne, agents_ids,
                               date_intervention, date_fin, prochain_controle, observations, details,
                               verification_hash, issued_by, issued_by_name)
  values (v_reference, p_type, v_client,
          brand._clean(p_site_adresse, 'L''adresse du site', 0, 200),
          brand._clean(p_service_concerne, 'Le service', 0, 300),
          coalesce(p_agents_ids, '[]'::jsonb), p_date_intervention, p_date_fin, p_prochain_controle,
          brand._clean(p_observations, 'Les observations', 0, 2000), coalesce(p_details, '{}'::jsonb),
          brand._sign(v_reference, p_type, v_client, p_date_intervention), auth.uid(), brand._actor_name())
  returning * into v_row;
  return brand._document_json(v_row);
end;
$$;

create function brand.document_cancel(p_id uuid, p_motif text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_motif text;
  v_row brand.documents;
begin
  perform brand._require('brand.annuler_document');
  v_motif := brand._clean(p_motif, 'Le motif', 3, 300);
  update brand.documents d set statut = 'ANNULE', annule_at = now(), annule_by = auth.uid(), annule_motif = v_motif
  where d.id = p_id and d.statut <> 'ANNULE'
  returning * into v_row;
  if not found then
    raise exception using errcode = 'P0002', message = 'Document introuvable ou déjà annulé.';
  end if;
  perform brand._audit('document.cancel', v_row.reference, jsonb_build_object('motif', v_motif));
  return brand._document_json(v_row);
end;
$$;

create function brand.interventions_list()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform brand._require('brand.voir_interventions');
  return coalesce((
    select jsonb_agg(to_jsonb(i) || jsonb_build_object('verification_code', brand._short_code(i.verification_hash))
                     order by i.created_at desc)
    from (select * from brand.interventions x order by x.created_at desc limit 200) i), '[]'::jsonb);
end;
$$;

create function brand.intervention_save(
  p_client_nom text,
  p_site_adresse text default null,
  p_superviseur_nom text default null,
  p_produits_appliques jsonb default '[]'::jsonb,
  p_observations text default null,
  p_recommandations text default null,
  p_signature_client_path text default null,
  p_signature_superviseur_path text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client text;
  v_date date := (now() at time zone 'Africa/Kinshasa')::date;
  v_reference text;
  v_row brand.interventions;
begin
  perform brand._require('brand.enregistrer_intervention');
  v_client := brand._clean(p_client_nom, 'Le nom du client', 2, 160);
  v_reference := brand._next_reference('INTERVENTION');
  insert into brand.interventions (reference, client_nom, site_adresse, superviseur_nom, date_intervention,
                                   produits_appliques, observations, recommandations, signature_client_path,
                                   signature_superviseur_path, verification_hash, created_by, created_by_name)
  values (v_reference, v_client,
          brand._clean(p_site_adresse, 'L''adresse du site', 0, 200),
          brand._clean(p_superviseur_nom, 'Le superviseur', 0, 120),
          v_date,
          coalesce(p_produits_appliques, '[]'::jsonb),
          brand._clean(p_observations, 'Les observations', 0, 2000),
          brand._clean(p_recommandations, 'Les consignes', 0, 2000),
          p_signature_client_path, p_signature_superviseur_path,
          brand._sign(v_reference, 'INTERVENTION', v_client, v_date), auth.uid(), brand._actor_name())
  returning * into v_row;
  return to_jsonb(v_row) || jsonb_build_object('verification_code', brand._short_code(v_row.verification_hash));
end;
$$;

create function brand.settings_get()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform brand._require('brand.voir_parametres');
  return (select brand._settings_json(s) from brand.settings s where s.id = 1);
end;
$$;

-- Remplace toutes les valeurs modifiables (le formulaire envoie tout).
-- Le cachet et la signature du DG ne sont modifiés que par qui a AUSSI
-- brand.emettre_document ; pour les autres, ils sont conservés tels quels (ces
-- paramètres sont ignorés) et ne sont pas renvoyés.
-- Renvoie les anciens fichiers remplacés ou retirés, à supprimer du stockage par
-- brand-files (un chemin seul ne donne accès à rien : le bucket est privé).
create function brand.settings_update(
  p_adresse_siege text,
  p_telephones text,
  p_email_officiel text,
  p_site_web text,
  p_logo_path text default null,
  p_cachet_path text default null,
  p_signature_dg_path text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old brand.settings;
  v_row brand.settings;
  v_email text;
  v_officiel boolean;
begin
  perform brand._require('brand.modifier_parametres');
  v_officiel := coalesce(connect.can('brand.emettre_document'), false);
  v_email := brand._clean(p_email_officiel, 'L''e-mail officiel', 3, 160);
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception using errcode = '22023', message = 'L''e-mail officiel n''est pas valide.';
  end if;
  select * into v_old from brand.settings s where s.id = 1 for update;
  update brand.settings s set
    adresse_siege = brand._clean(p_adresse_siege, 'L''adresse du siège', 2, 200),
    telephones = brand._clean(p_telephones, 'Les téléphones', 2, 120),
    email_officiel = v_email,
    site_web = brand._clean(p_site_web, 'Le site web', 2, 120),
    logo_path = p_logo_path,
    cachet_path = case when v_officiel then p_cachet_path else s.cachet_path end,
    signature_dg_path = case when v_officiel then p_signature_dg_path else s.signature_dg_path end,
    updated_by = auth.uid(),
    updated_by_name = brand._actor_name(),
    updated_at = now()
  where s.id = 1
  returning * into v_row;
  perform brand._audit('settings.update', null, jsonb_build_object(
    'logo', v_old.logo_path is distinct from v_row.logo_path,
    'cachet', v_old.cachet_path is distinct from v_row.cachet_path,
    'signature_dg', v_old.signature_dg_path is distinct from v_row.signature_dg_path));
  return brand._settings_json(v_row) || jsonb_build_object('old_paths', to_jsonb(array_remove(array[
    case when v_old.logo_path is distinct from v_row.logo_path then v_old.logo_path end,
    case when v_old.cachet_path is distinct from v_row.cachet_path then v_old.cachet_path end,
    case when v_old.signature_dg_path is distinct from v_row.signature_dg_path then v_old.signature_dg_path end], null)));
end;
$$;

create function brand.audit_list()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform brand._require('brand.voir_journal');
  return jsonb_build_object(
    'actions', coalesce((select jsonb_agg(x order by x.created_at desc) from (
      select a.action, a.target, a.actor_name, a.details, a.created_at
      from brand.audit_log a order by a.created_at desc limit 100) x), '[]'::jsonb),
    'verifications', coalesce((select jsonb_agg(x order by x.checked_at desc) from (
      select v.kind, v.subject, v.resultat, v.checked_at
      from brand.verification_logs v where v.checked_at > now() - interval '90 days'
      order by v.checked_at desc limit 100) x), '[]'::jsonb));
end;
$$;

-- 3. Vérification publique (service_role seulement) ------------------------------

-- Fenêtre fixe : true tant que la limite n'est pas atteinte.
create function brand.rate_hit(p_bucket text, p_key text, p_limit int, p_window_seconds int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds);
  v_hits int;
begin
  insert into brand.rate_limits as r (bucket, key, window_start, hits)
  values (p_bucket, p_key, v_window, 1)
  on conflict (bucket, key, window_start) do update set hits = r.hits + 1
  returning hits into v_hits;
  return v_hits <= p_limit;
end;
$$;

-- Badge : informations imprimées sur le badge, rien de plus.
create function brand.verify_badge(p_matricule text, p_ip_hash text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mat text := upper(btrim(coalesce(p_matricule, '')));
  v_row brand.staff;
  v_result text;
begin
  select * into v_row from brand.staff s where s.matricule = v_mat;
  v_result := case when found then brand._statut_effectif(v_row.statut, v_row.date_expiration) else 'INTROUVABLE' end;
  insert into brand.verification_logs (kind, subject, staff_id, resultat, ip_hash)
  values ('BADGE', left(v_mat, 60), v_row.id, case when v_result = 'ACTIF' then 'VALIDE' else v_result end, p_ip_hash);
  if v_row.id is null then
    return jsonb_build_object('resultat', 'INTROUVABLE');
  end if;
  return jsonb_build_object(
    'resultat', case when v_result = 'ACTIF' then 'VALIDE' else v_result end,
    'matricule', v_row.matricule, 'nom_complet', v_row.nom_complet, 'poste', v_row.poste,
    'departement', v_row.departement, 'photo_path', v_row.photo_path, 'date_expiration', v_row.date_expiration);
end;
$$;

-- Document ou fiche d'intervention : référence + code (complet ou court, 12 caractères).
create function brand.verify_document(p_reference text, p_code text, p_ip_hash text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ref text := upper(btrim(coalesce(p_reference, '')));
  v_code text := lower(regexp_replace(coalesce(p_code, ''), '[^0-9a-fA-F]', '', 'g'));
  v_doc brand.documents;
  v_int brand.interventions;
  v_hash text;
  v_result text;
  v_out jsonb;
begin
  select * into v_doc from brand.documents d where d.reference = v_ref;
  if v_doc.id is not null then
    v_hash := v_doc.verification_hash;
  else
    select * into v_int from brand.interventions i where i.reference = v_ref;
    v_hash := v_int.verification_hash;
  end if;

  if v_hash is null then
    v_result := 'INTROUVABLE';
  elsif char_length(v_code) not in (12, 64) or v_code <> left(v_hash, char_length(v_code)) then
    v_result := 'CODE_INVALIDE';
  elsif v_doc.id is not null then
    v_result := case
      when v_doc.statut = 'ANNULE' then 'ANNULE'
      when v_doc.statut = 'EXPIRE' or v_doc.date_fin < (now() at time zone 'Africa/Kinshasa')::date then 'EXPIRE'
      else 'VALIDE' end;
    v_out := jsonb_build_object('type_doc', v_doc.type_doc, 'client_nom', v_doc.client_nom,
      'site_adresse', v_doc.site_adresse, 'date_intervention', v_doc.date_intervention,
      'date_fin', v_doc.date_fin, 'prochain_controle', v_doc.prochain_controle,
      -- Intégrité : le contenu signé n'a pas été modifié depuis l'émission.
      'intact', brand._sign(v_doc.reference, v_doc.type_doc, v_doc.client_nom, v_doc.date_intervention) = v_hash);
  else
    v_result := 'VALIDE';
    v_out := jsonb_build_object('type_doc', 'INTERVENTION', 'client_nom', v_int.client_nom,
      'site_adresse', v_int.site_adresse, 'date_intervention', v_int.date_intervention,
      'intact', brand._sign(v_int.reference, 'INTERVENTION', v_int.client_nom, v_int.date_intervention) = v_hash);
  end if;

  insert into brand.verification_logs (kind, subject, document_id, resultat, ip_hash)
  values ('DOCUMENT', left(v_ref, 60), v_doc.id, v_result, p_ip_hash);
  return jsonb_build_object('resultat', v_result, 'reference', v_ref)
         || case when v_result in ('VALIDE', 'ANNULE', 'EXPIRE') then coalesce(v_out, '{}'::jsonb) else '{}'::jsonb end;
end;
$$;

-- Purge : journaux de vérification > 90 jours, compteurs de débit > 1 jour.
create function brand.purge_old_rows()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from brand.verification_logs where checked_at < now() - interval '90 days';
  delete from brand.rate_limits where window_start < now() - interval '1 day';
$$;

-- 4. Droits d'exécution -----------------------------------------------------------
-- Toute fonction est créée exécutable par PUBLIC : on retire tout, puis on donne
-- exactement ce qu'il faut.
revoke all on all functions in schema brand from public, anon, authenticated, service_role;

grant execute on function
  brand.dashboard(),
  brand.staff_list(),
  brand.staff_create(text, text, text, text, date, text, text, text, uuid),
  brand.staff_update(uuid, text, text, text, date, text, text, text, boolean),
  brand.staff_set_status(uuid, text),
  brand.documents_list(text),
  brand.document_issue(text, text, date, text, text, jsonb, date, date, text, jsonb),
  brand.document_cancel(uuid, text),
  brand.interventions_list(),
  brand.intervention_save(text, text, text, jsonb, text, text, text, text),
  brand.settings_get(),
  brand.settings_update(text, text, text, text, text, text, text),
  brand.audit_list()
to authenticated;

grant execute on function
  brand.rate_hit(text, text, int, int),
  brand.verify_badge(text, text),
  brand.verify_document(text, text, text),
  brand.purge_old_rows()
to service_role;
