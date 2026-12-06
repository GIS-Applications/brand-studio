-- =============================================================================
-- Déclaration du catalogue de la plateforme `brand` (Brand Studio) dans GIS Connect.
--
-- À REPRENDRE PAR LA SESSION CONNECT, dans une petite PR du dépôt gis-connect, APRÈS
-- C1b-2b. Ce fichier n'est PAS appliqué depuis le dépôt brand-studio (CLAUDE.md :
-- le studio ne modifie jamais le schéma connect).
--
-- Catalogue VALIDÉ par Kay le 06/12/2026 (docs/plans/bascule-base-partagee.md,
-- sections 4 et 8) : 14 actions dont 6 sensibles ; rôles direction et operateur ;
-- l'Opérateur n'émet pas de document (Q3) et n'imprime pas le badge (Q7).
--
-- Dépend de : connect_16_platform_catalog (tables du catalogue, et la ligne `brand`
-- déjà inscrite en statut `design`). Ce fichier ne change NI le statut, NI le nom, NI
-- l'adresse de la plateforme, et ne donne AUCUN accès à personne.
--
-- Testé en local : scripts/test-brand-db.sh le charge dans une copie locale des tables
-- de la migration 16 (supabase/brand/tests/00_supabase_connect_stub.sql).
-- =============================================================================

-- Garde-fou : la plateforme doit déjà exister, en conception.
do $$
begin
  if not exists (select 1 from connect.platforms where id = 'brand' and status = 'design') then
    raise exception 'La plateforme brand doit exister en statut design (migration connect_16).';
  end if;
end
$$;

-- 1. Les 14 actions (6 sensibles) ---------------------------------------------------
-- Libellés : ceux de la section 4.2 du plan, tels que validés (quatre revus par Kay le 06/12,
-- revue de la PR #5 : creer_agent, emettre_document, voir_parametres, modifier_parametres).
insert into connect.platform_actions (key, platform_id, label, sensitive) values
  ('brand.voir_tableau_de_bord',     'brand', 'Voir le tableau de bord', false),
  ('brand.voir_agents',              'brand', 'Voir les agents et leurs badges', false),
  ('brand.creer_agent',              'brand', 'Créer la fiche d''un agent', false),
  ('brand.modifier_agent',           'brand', 'Modifier la fiche d''un agent', false),
  ('brand.changer_statut_badge',     'brand', 'Suspendre ou réactiver un badge', true),
  ('brand.choisir_dans_annuaire',    'brand', 'Choisir une personne dans l''annuaire de Connect (nom, fonction, e-mail)', true),
  ('brand.voir_documents',           'brand', 'Voir le registre des documents', false),
  ('brand.emettre_document',         'brand', 'Émettre un document officiel et imprimer un badge (usage du cachet et de la signature du DG)', true),
  ('brand.annuler_document',         'brand', 'Annuler un document émis', true),
  ('brand.voir_interventions',       'brand', 'Voir les fiches d''intervention', false),
  ('brand.enregistrer_intervention', 'brand', 'Enregistrer une fiche d''intervention signée', false),
  ('brand.voir_parametres',          'brand', 'Voir les coordonnées et le logo', false),
  ('brand.modifier_parametres',      'brand', 'Modifier les coordonnées et le logo (cachet et signature : avec l''émission)', true),
  ('brand.voir_journal',             'brand', 'Voir le journal des actions et des vérifications', true);

-- 2. Les deux rôles du studio ---------------------------------------------------------
-- Ce sont des rôles de Brand Studio : ils ne réutilisent pas les rôles internes de
-- Connect (dg, supervisor, team_lead…).
insert into connect.platform_roles (platform_id, role, label) values
  ('brand', 'direction', 'Direction'),
  ('brand', 'operateur', 'Opérateur');

-- 3. Les actions de chaque rôle -------------------------------------------------------
-- Direction : les 14 actions.
insert into connect.platform_role_actions (platform_id, role, action_key)
select 'brand', 'direction', a.key
from connect.platform_actions as a
where a.platform_id = 'brand';

-- Opérateur : 9 actions (rôle inchangé, revue de la PR #5 : la DG seule donne les rôles de
-- Brand Studio). Ni changer_statut_badge, ni emettre_document (Q3, Q7),
-- ni annuler_document, ni modifier_parametres, ni voir_journal.
insert into connect.platform_role_actions (platform_id, role, action_key) values
  ('brand', 'operateur', 'brand.voir_tableau_de_bord'),
  ('brand', 'operateur', 'brand.voir_agents'),
  ('brand', 'operateur', 'brand.creer_agent'),
  ('brand', 'operateur', 'brand.modifier_agent'),
  ('brand', 'operateur', 'brand.choisir_dans_annuaire'),
  ('brand', 'operateur', 'brand.voir_documents'),
  ('brand', 'operateur', 'brand.voir_interventions'),
  ('brand', 'operateur', 'brand.enregistrer_intervention'),
  ('brand', 'operateur', 'brand.voir_parametres');
