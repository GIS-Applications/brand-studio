-- =============================================================================
-- Test du schéma brand, sur la base LOCALE JETABLE seulement (npm run test:db).
-- NE JAMAIS EXÉCUTER SUR UN PROJET SUPABASE : il écrit dans auth.users.
-- Chaque vérification lève une erreur si elle échoue (ON_ERROR_STOP).
-- =============================================================================

-- Outils de test --------------------------------------------------------------
create schema test;

-- Exécute p_sql sous le rôle p_role, avec le jeton de p_user, et renvoie le
-- SQLSTATE obtenu ('00000' si l'appel réussit) et le résultat.
create function test.call(p_role text, p_user uuid, p_sql text, out state text, out result jsonb)
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims',
    case when p_user is null then '' else json_build_object('sub', p_user, 'role', p_role)::text end, true);
  execute format('set local role %I', p_role);
  begin
    execute p_sql into result;
    state := '00000';
  exception when others then
    state := sqlstate;
    result := to_jsonb(sqlerrm);
  end;
  reset role;
  perform set_config('request.jwt.claims', '', true);
end;
$$;

create function test.expect(p_label text, p_ok boolean, p_detail text default '')
returns void
language plpgsql
as $$
begin
  if p_ok is distinct from true then
    raise exception 'ÉCHEC : % %', p_label, p_detail;
  end if;
  raise notice 'ok - %', p_label;
end;
$$;

-- Personnes et droits, dans la copie locale de Connect ---------------------------------
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-00000000000d', 'direction@test.local'),
  ('00000000-0000-4000-8000-00000000000a', 'operateur@test.local'),
  ('00000000-0000-4000-8000-000000000000', 'sans.droit@test.local'),
  ('00000000-0000-4000-8000-0000000000c1', 'agent.connect@test.local');
insert into connect.profiles (id, full_name, verification) values
  ('00000000-0000-4000-8000-00000000000d', 'Directrice Test', 'verified'),
  ('00000000-0000-4000-8000-00000000000a', 'Opérateur Test', 'verified'),
  ('00000000-0000-4000-8000-000000000000', 'Sans Droit', 'verified'),
  ('00000000-0000-4000-8000-0000000000c1', 'Agent Connect', 'verified');
-- Accès à la plateforme brand avec un rôle du catalogue validé (docs/gis-connect/brand_catalogue.sql).
-- « Sans Droit » a une fiche vérifiée mais aucun accès à brand.
insert into connect.platform_access (profile_id, platform_id, role) values
  ('00000000-0000-4000-8000-00000000000d', 'brand', 'direction'),
  ('00000000-0000-4000-8000-00000000000a', 'brand', 'operateur');

-- 0. Le catalogue chargé est celui validé par Kay --------------------------------------
do $$
begin
  perform test.expect('catalogue : 14 actions brand, dont 6 sensibles',
    (select count(*) = 14 and count(*) filter (where sensitive) = 6 from connect.platform_actions where platform_id = 'brand'));
  perform test.expect('catalogue : actions sensibles attendues',
    (select array_agg(key order by key) from connect.platform_actions where platform_id = 'brand' and sensitive)
    = array['brand.annuler_document', 'brand.changer_statut_badge', 'brand.choisir_dans_annuaire',
            'brand.emettre_document', 'brand.modifier_parametres', 'brand.voir_journal']);
  perform test.expect('catalogue : deux rôles, direction et operateur',
    (select array_agg(role order by role) from connect.platform_roles where platform_id = 'brand') = array['direction', 'operateur']);
  perform test.expect('catalogue : la Direction a les 14 actions',
    (select count(*) from connect.platform_role_actions where platform_id = 'brand' and role = 'direction') = 14);
  perform test.expect('catalogue : l''Opérateur a 9 actions, sans émettre (Q3, Q7)',
    (select array_agg(action_key order by action_key) from connect.platform_role_actions
     where platform_id = 'brand' and role = 'operateur')
    = array['brand.choisir_dans_annuaire', 'brand.creer_agent', 'brand.enregistrer_intervention', 'brand.modifier_agent',
            'brand.voir_agents', 'brand.voir_documents', 'brand.voir_interventions', 'brand.voir_parametres',
            'brand.voir_tableau_de_bord']);
  perform test.expect('catalogue : libellés revus par Kay (PR #5)',
    (select array_agg(label order by key) from connect.platform_actions
     where key in ('brand.creer_agent', 'brand.emettre_document', 'brand.modifier_parametres', 'brand.voir_parametres'))
    = array['Créer la fiche d''un agent',
            'Émettre un document officiel et imprimer un badge (usage du cachet et de la signature du DG)',
            'Modifier les coordonnées et le logo (cachet et signature : avec l''émission)',
            'Voir les coordonnées et le logo']);
  perform test.expect('catalogue : libellés de 120 caractères au plus, sans espace autour',
    not exists (select 1 from connect.platform_actions
                where platform_id = 'brand' and (length(label) > 120 or label <> btrim(label))));
  perform test.expect('catalogue : la plateforme brand reste en conception',
    (select status from connect.platforms where id = 'brand') = 'design');
end
$$;

-- 0 bis. Calcul de Connect : design ou closed = refus pour tous ------------------------
do $$
declare
  dg constant uuid := '00000000-0000-4000-8000-00000000000d';
  r record;
begin
  r := test.call('authenticated', dg, 'select brand.staff_list()');
  perform test.expect('plateforme en conception : la Direction elle-même est refusée', r.state = '42501', r.state);
  r := test.call('authenticated', dg, 'select to_jsonb(connect.has_platform_access(''brand''))');
  perform test.expect('plateforme en conception : has_platform_access = false', r.result = 'false'::jsonb, r.result::text);

  update connect.platforms set status = 'closed' where id = 'brand';
  r := test.call('authenticated', dg, 'select brand.staff_list()');
  perform test.expect('plateforme fermée : refus pour tous', r.state = '42501', r.state);

  -- Mise en ligne SIMULÉE, en local seulement, pour tester le studio.
  update connect.platforms set status = 'active' where id = 'brand';
  r := test.call('authenticated', dg, 'select brand.staff_list()');
  perform test.expect('plateforme active : la Direction entre', r.state = '00000', r.state);
end
$$;

-- 1. Refus : chaque fonction du studio, sans droit, avec des données invalides --
-- (le refus doit arriver AVANT toute validation : 42501 et rien d'autre)
create temp table studio_calls (fn text, sql text);
insert into studio_calls values
  ('dashboard',          'select brand.dashboard()'),
  ('staff_list',         'select brand.staff_list()'),
  ('staff_create',       'select brand.staff_create(''x'', '''', '''', '''', null, null, ''pas-un-email'')'),
  ('staff_update',       'select brand.staff_update(gen_random_uuid(), '''', '''', '''', null, null, ''pas-un-email'')'),
  ('staff_set_status',   'select brand.staff_set_status(gen_random_uuid(), ''INVALIDE'')'),
  ('documents_list',     'select brand.documents_list()'),
  ('document_issue',     'select brand.document_issue(''INCONNU'', '''', null)'),
  ('document_cancel',    'select brand.document_cancel(gen_random_uuid(), '''')'),
  ('interventions_list', 'select brand.interventions_list()'),
  ('intervention_save',  'select brand.intervention_save('''')'),
  ('settings_get',       'select brand.settings_get()'),
  ('settings_update',    'select brand.settings_update('''', '''', ''pas-un-email'', '''')'),
  ('audit_list',         'select brand.audit_list()');

do $$
declare
  c record;
  r record;
  n int;
begin
  -- La liste couvre toutes les fonctions exécutables par authenticated.
  select count(*) into n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
  where s.nspname = 'brand' and has_function_privilege('authenticated', p.oid, 'execute');
  perform test.expect('les 13 fonctions du studio sont testées', n = (select count(*) from studio_calls), format('(%s exécutables)', n));

  for c in select * from studio_calls loop
    r := test.call('authenticated', '00000000-0000-4000-8000-000000000000', c.sql);
    perform test.expect(format('refus sans droit : %s', c.fn), r.state = '42501', r.state || ' ' || r.result::text);
    r := test.call('authenticated', null, c.sql);
    perform test.expect(format('refus sans jeton : %s', c.fn), r.state = '42501', r.state);
    r := test.call('anon', null, c.sql);
    perform test.expect(format('refus pour anon : %s', c.fn), r.state = '42501', r.state);
    r := test.call('service_role', null, c.sql);
    perform test.expect(format('refus pour service_role : %s', c.fn), r.state = '42501', r.state);
  end loop;
end
$$;

-- 2. Aucun accès direct aux tables ni aux fonctions internes ou de vérification --
do $$
declare
  r record;
  q text;
begin
  foreach q in array array['select to_jsonb(s) from brand.staff s limit 1',
                           'select to_jsonb(k) from brand.signing_key k',
                           'select to_jsonb(count(*)) from brand.audit_log',
                           'select brand._require(''brand.voir_agents'')::text::jsonb',
                           'select brand.verify_badge(''GIS-001'')',
                           'select to_jsonb(brand.rate_hit(''x'', ''y'', 1, 60))'] loop
    r := test.call('authenticated', '00000000-0000-4000-8000-00000000000d', q);
    perform test.expect(format('authenticated refusé : %s', q), r.state = '42501', r.state);
    r := test.call('anon', null, q);
    perform test.expect(format('anon refusé : %s', q), r.state = '42501', r.state);
  end loop;
end
$$;

-- 3. Opérateur : ce que son rôle permet, et pas plus ----------------------------
do $$
declare
  op constant uuid := '00000000-0000-4000-8000-00000000000a';
  dg constant uuid := '00000000-0000-4000-8000-00000000000d';
  r record;
  v_id uuid;
begin
  r := test.call('authenticated', op,
    'select brand.staff_create(''gis-001'', ''Jean Mukendi'', ''Technicien 3D'', ''Opérations 3D'', ''2027-12-31'', null, ''jean@gis-rdc.com'')');
  perform test.expect('opérateur : crée un agent', r.state = '00000' and r.result ->> 'matricule' = 'GIS-001'
    and r.result ->> 'created_by_name' = 'Opérateur Test' and r.result ->> 'statut_effectif' = 'ACTIF', r.result::text);
  v_id := (r.result ->> 'id')::uuid;

  r := test.call('authenticated', op,
    'select brand.staff_create(''GIS-001'', ''Autre'', ''Poste'', ''Dépt'', ''2027-12-31'')');
  perform test.expect('matricule en double : message clair', r.state = '23505', r.state);

  r := test.call('authenticated', op,
    'select brand.staff_create(''GIS-002'', ''Agent Connect'', ''Poste'', ''Dépt'', ''2027-12-31'', null, null, null, ''00000000-0000-4000-8000-0000000000c1'')');
  perform test.expect('opérateur : crée un agent lié à un compte Connect', r.state = '00000', r.state);
  r := test.call('authenticated', op,
    'select brand.staff_create(''GIS-003'', ''Doublon'', ''Poste'', ''Dépt'', ''2027-12-31'', null, null, null, ''00000000-0000-4000-8000-0000000000c1'')');
  perform test.expect('un compte Connect n''a qu''un badge', r.state = '23505', r.state);
  r := test.call('authenticated', op,
    'select brand.staff_create(''GIS-004'', ''Inconnu'', ''Poste'', ''Dépt'', ''2027-12-31'', null, null, null, gen_random_uuid())');
  perform test.expect('compte Connect inexistant refusé', r.state = '23503', r.state);

  r := test.call('authenticated', op, format('select brand.staff_set_status(%L, ''SUSPENDU'')', v_id));
  perform test.expect('opérateur : ne peut pas suspendre un badge', r.state = '42501', r.state);
  r := test.call('authenticated', op, 'select brand.settings_update(''Kinshasa'', ''+243'', ''contact@gis-rdc.com'', ''www.gis-rdc.com'')');
  perform test.expect('opérateur : ne peut pas modifier les paramètres', r.state = '42501', r.state);
  r := test.call('authenticated', op, 'select brand.audit_list()');
  perform test.expect('opérateur : ne voit pas le journal', r.state = '42501', r.state);
  r := test.call('authenticated', op, 'select brand.dashboard()');
  perform test.expect('opérateur : tableau de bord sans le journal', r.state = '00000' and r.result -> 'dernieres_actions' = 'null'::jsonb, r.result::text);

  -- Q3 : seule la Direction émet un document (cachet et signature du DG).
  r := test.call('authenticated', op, format(
    'select brand.document_issue(''CERTIFICAT_3D'', ''Hôtel du Fleuve'', ''2026-12-01'', ''Gombe'', ''Désinfection'', %L::jsonb)',
    jsonb_build_array(v_id)));
  perform test.expect('opérateur : ne peut pas émettre de document', r.state = '42501', r.state);
  perform test.expect('refus d''émission : aucun numéro consommé', not exists (select 1 from brand.doc_counters));

  r := test.call('authenticated', dg, format(
    'select brand.document_issue(''CERTIFICAT_3D'', ''Hôtel du Fleuve'', ''2026-12-01'', ''Gombe'', ''Désinfection'', %L::jsonb)',
    jsonb_build_array(v_id)));
  perform test.expect('direction : émet un certificat numéroté', r.state = '00000'
    and r.result ->> 'reference' ~ '^GIS-3D-\d{4}-001$' and r.result ->> 'verification_code' ~ '^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$', r.result::text);
  r := test.call('authenticated', op, format('select brand.document_cancel(%L, ''Erreur de saisie'')', (r.result ->> 'id')));
  perform test.expect('opérateur : ne peut pas annuler un document', r.state = '42501', r.state);

  r := test.call('authenticated', dg, 'select brand.document_issue(''MACARON'', ''Client'', ''2026-12-01'', null, null, ''["pas-un-uuid"]'')');
  perform test.expect('agent inconnu dans un document refusé', r.state = '22023', r.state);

  r := test.call('authenticated', op, 'select brand.intervention_save(''Client Terrain'', ''Limete'', ''Superviseur'', ''["Produit A"]'')');
  perform test.expect('opérateur : enregistre une fiche d''intervention', r.state = '00000' and r.result ->> 'reference' ~ '^GIS-INT-', r.result::text);
end
$$;

-- 4. Direction : actions sensibles, journalisées ------------------------------
do $$
declare
  dg constant uuid := '00000000-0000-4000-8000-00000000000d';
  r record;
  v_staff uuid := (select id from brand.staff where matricule = 'GIS-001');
  v_doc uuid := (select id from brand.documents limit 1);
begin
  r := test.call('authenticated', dg, format('select brand.staff_set_status(%L, ''SUSPENDU'')', v_staff));
  perform test.expect('direction : suspend un badge', r.state = '00000' and r.result ->> 'statut_effectif' = 'SUSPENDU', r.result::text);
  r := test.call('authenticated', dg, format('select brand.document_cancel(%L, ''Erreur de saisie'')', v_doc));
  perform test.expect('direction : annule un document', r.state = '00000' and r.result ->> 'statut' = 'ANNULE', r.result::text);
  r := test.call('authenticated', dg, format('select brand.document_cancel(%L, ''Encore'')', v_doc));
  perform test.expect('un document annulé ne s''annule pas deux fois', r.state = 'P0002', r.state);
  r := test.call('authenticated', dg,
    'select brand.settings_update(''Kinshasa, RDC'', ''+243 991 599 600'', ''contact@gis-rdc.com'', ''www.gis-rdc.com'', null, ''settings/cachet.png'')');
  perform test.expect('direction : modifie les paramètres', r.state = '00000' and r.result ->> 'cachet_path' = 'settings/cachet.png', r.result::text);
  r := test.call('authenticated', dg, 'select brand.settings_update(''Kinshasa'', ''+243'', ''contact@gis-rdc.com'', ''www'', null, null)');
  perform test.expect('paramètres : l''ancien cachet est signalé pour suppression', r.state = '00000'
    and r.result -> 'old_paths' = '["settings/cachet.png"]'::jsonb, r.result::text);

  r := test.call('authenticated', dg, 'select brand.audit_list()');
  perform test.expect('direction : le journal contient les 4 actions sensibles',
    r.state = '00000' and jsonb_array_length(r.result -> 'actions') = 4
    and (r.result -> 'actions' -> 0 ->> 'actor_name') = 'Directrice Test', r.result::text);

  -- Une exception deny dans Connect gagne sur le rôle, dès l'action suivante.
  insert into connect.action_overrides (profile_id, action_key, effect, reason)
  values (dg, 'brand.voir_journal', 'deny', 'Test local : le deny gagne');
  r := test.call('authenticated', dg, 'select brand.audit_list()');
  perform test.expect('exception deny : refus immédiat, malgré le rôle Direction', r.state = '42501', r.state);
  r := test.call('authenticated', dg, 'select brand.dashboard()');
  perform test.expect('exception deny : le journal disparaît aussi du tableau de bord',
    r.state = '00000' and r.result -> 'dernieres_actions' = 'null'::jsonb, r.result::text);
  delete from connect.action_overrides where profile_id = dg and action_key = 'brand.voir_journal';
end
$$;

-- 4 bis. Cachet et signature du DG : seulement avec brand.emettre_document ------
do $$
declare
  dg constant uuid := '00000000-0000-4000-8000-00000000000d';
  op constant uuid := '00000000-0000-4000-8000-00000000000a';
  r record;
begin
  r := test.call('authenticated', dg,
    'select brand.settings_update(''Kinshasa, RDC'', ''+243 991 599 600'', ''contact@gis-rdc.com'', ''www.gis-rdc.com'',
                                  ''settings/logo.png'', ''settings/cachet.png'', ''settings/signature-dg.png'')');
  perform test.expect('direction : dépose logo, cachet et signature', r.state = '00000'
    and r.result ->> 'cachet_path' = 'settings/cachet.png' and r.result ->> 'signature_dg_path' = 'settings/signature-dg.png', r.result::text);

  r := test.call('authenticated', dg, 'select brand.settings_get()');
  perform test.expect('direction : reçoit le cachet et la signature', r.state = '00000'
    and r.result ->> 'cachet_path' = 'settings/cachet.png' and r.result ->> 'signature_dg_path' = 'settings/signature-dg.png', r.result::text);

  r := test.call('authenticated', op, 'select brand.settings_get()');
  perform test.expect('opérateur : reçoit coordonnées et logo', r.state = '00000'
    and r.result ->> 'logo_path' = 'settings/logo.png' and r.result ->> 'telephones' = '+243 991 599 600'
    and r.result ->> 'email_officiel' = 'contact@gis-rdc.com', r.result::text);
  perform test.expect('opérateur : ne reçoit ni le cachet ni la signature',
    not (r.result ? 'cachet_path') and not (r.result ? 'signature_dg_path')
    and r.result::text !~ '(cachet|signature)', r.result::text);
  r := test.call('authenticated', op, 'select brand.document_issue(''ORDRE_MISSION'', ''Client'', ''2026-12-01'')');
  perform test.expect('opérateur : ne peut toujours pas émettre', r.state = '42501', r.state);

  -- Une exception « accordé » donne le droit de modifier les paramètres, mais pas d'émettre :
  -- le cachet et la signature restent inchangés et ne sont pas renvoyés.
  insert into connect.action_overrides (profile_id, action_key, effect, reason)
  values (op, 'brand.modifier_parametres', 'grant', 'Test local : exception accordée');
  r := test.call('authenticated', op,
    'select brand.settings_update(''Kinshasa'', ''+243 830 240 073'', ''contact@gis-rdc.com'', ''www.gis-rdc.com'',
                                  ''settings/logo.png'', null, ''settings/autre.png'')');
  perform test.expect('modifier les paramètres sans émettre : cachet et signature non renvoyés', r.state = '00000'
    and r.result ->> 'telephones' = '+243 830 240 073' and r.result::text !~ '(cachet|signature)', r.result::text);
  perform test.expect('modifier les paramètres sans émettre : cachet et signature conservés',
    (select cachet_path = 'settings/cachet.png' and signature_dg_path = 'settings/signature-dg.png'
     from brand.settings where id = 1));
  delete from connect.action_overrides where profile_id = op and action_key = 'brand.modifier_parametres';

  -- Une exception « accordé » sur brand.emettre_document ouvre l'émission ET le cachet.
  insert into connect.action_overrides (profile_id, action_key, effect, reason)
  values (op, 'brand.emettre_document', 'grant', 'Test local : exception accordée');
  r := test.call('authenticated', op, 'select brand.settings_get()');
  perform test.expect('exception accordée : le cachet devient visible', r.result ->> 'cachet_path' = 'settings/cachet.png', r.result::text);
  delete from connect.action_overrides where profile_id = op and action_key = 'brand.emettre_document';
  r := test.call('authenticated', op, 'select brand.settings_get()');
  perform test.expect('exception retirée : le cachet redevient invisible', not (r.result ? 'cachet_path'), r.result::text);
end
$$;

-- 4 ter. Calcul de Connect : fiche, accès retiré, my_permissions ------------------------
do $$
declare
  op constant uuid := '00000000-0000-4000-8000-00000000000a';
  r record;
begin
  r := test.call('authenticated', op, 'select to_jsonb(array(select connect.my_permissions(''brand'')))');
  perform test.expect('my_permissions de l''Opérateur : les 9 actions de son rôle, sans émettre',
    r.result = to_jsonb(array['brand.choisir_dans_annuaire', 'brand.creer_agent', 'brand.enregistrer_intervention',
      'brand.modifier_agent', 'brand.voir_agents', 'brand.voir_documents', 'brand.voir_interventions',
      'brand.voir_parametres', 'brand.voir_tableau_de_bord']), r.result::text);

  update connect.profiles set verification = 'suspended', suspended_reason = 'Test local' where id = op;
  r := test.call('authenticated', op, 'select brand.staff_list()');
  perform test.expect('fiche suspendue : refus', r.state = '42501', r.state);
  update connect.profiles set verification = 'pending', suspended_reason = null where id = op;
  r := test.call('authenticated', op, 'select brand.staff_list()');
  perform test.expect('fiche en attente : refus', r.state = '42501', r.state);
  update connect.profiles set verification = 'verified', is_active = false where id = op;
  r := test.call('authenticated', op, 'select brand.staff_list()');
  perform test.expect('fiche désactivée : refus', r.state = '42501', r.state);
  update connect.profiles set is_active = true where id = op;

  update connect.platform_access set revoked_at = now() where profile_id = op and platform_id = 'brand';
  r := test.call('authenticated', op, 'select brand.staff_list()');
  perform test.expect('accès retiré : refus', r.state = '42501', r.state);
  r := test.call('authenticated', op, 'select to_jsonb(array(select connect.my_permissions(''brand'')))');
  perform test.expect('accès retiré : my_permissions vide', r.result = '[]'::jsonb, r.result::text);
  update connect.platform_access set revoked_at = null where profile_id = op and platform_id = 'brand';
  r := test.call('authenticated', op, 'select brand.staff_list()');
  perform test.expect('accès rendu : l''Opérateur entre de nouveau', r.state = '00000', r.state);
end
$$;

-- 5. Vérification publique (service_role) --------------------------------------
do $$
declare
  r record;
  v_doc brand.documents := (select d from brand.documents d limit 1);
  v_int brand.interventions := (select i from brand.interventions i limit 1);
begin
  r := test.call('service_role', null, 'select brand.verify_badge(''gis-001'', ''ip'')');
  perform test.expect('badge suspendu signalé', r.result ->> 'resultat' = 'SUSPENDU', r.result::text);
  r := test.call('service_role', null, 'select brand.verify_badge(''GIS-002'')');
  perform test.expect('badge valide', r.result ->> 'resultat' = 'VALIDE' and not (r.result ? 'email'), r.result::text);
  r := test.call('service_role', null, 'select brand.verify_badge(''GIS-999'')');
  perform test.expect('badge introuvable', r.result = '{"resultat": "INTROUVABLE"}'::jsonb, r.result::text);

  r := test.call('service_role', null, format('select brand.verify_document(%L, %L)', v_doc.reference, brand._short_code(v_doc.verification_hash)));
  perform test.expect('document annulé, code court accepté, contenu intact',
    r.result ->> 'resultat' = 'ANNULE' and (r.result ->> 'intact')::boolean, r.result::text);
  r := test.call('service_role', null, format('select brand.verify_document(%L, %L)', v_int.reference, v_int.verification_hash));
  perform test.expect('fiche d''intervention valide (code complet)', r.result ->> 'resultat' = 'VALIDE' and (r.result ->> 'intact')::boolean, r.result::text);
  r := test.call('service_role', null, format('select brand.verify_document(%L, ''0000-0000-0000'')', v_doc.reference));
  perform test.expect('mauvais code : rien n''est révélé', r.result = jsonb_build_object('resultat', 'CODE_INVALIDE', 'reference', v_doc.reference), r.result::text);

  -- Contenu modifié directement en base : la signature ne correspond plus.
  update brand.documents set client_nom = 'Client falsifié' where id = v_doc.id;
  r := test.call('service_role', null, format('select brand.verify_document(%L, %L)', v_doc.reference, v_doc.verification_hash));
  perform test.expect('contenu modifié en base détecté', not (r.result ->> 'intact')::boolean, r.result::text);

  perform test.expect('vérifications journalisées', (select count(*) from brand.verification_logs) = 7);
  r := test.call('service_role', null, 'select to_jsonb(array[brand.rate_hit(''v'', ''ip'', 2, 60), brand.rate_hit(''v'', ''ip'', 2, 60), brand.rate_hit(''v'', ''ip'', 2, 60)])');
  perform test.expect('limitation de débit', r.result = '[true, true, false]'::jsonb, r.result::text);
end
$$;

select 'Tous les tests du schéma brand sont passés.' as resultat;
