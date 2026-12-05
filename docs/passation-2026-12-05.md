# Passation — GIS Brand & Print Studio (`gis-applications/brand-studio`)

**Date :** 05/12/2026 — à lire avant toute modification. Référence : rapport d'audit du 05/12/2026.

## 1. Décisions prises avec le propriétaire

| Sujet | Décision |
|---|---|
| Base cible | **GIS Projects** (`tpsjddcjgeuzgvjlbqmb`). GIS Appro (`appro_*`) et le portail de demandes (`demandes`, `prospects`, `services`, `profiles`, `limites_envoi`, `compteurs_reference`, fonction `soumettre-demande`) **restent** dans ce projet : ne pas y toucher. |
| Copie `gis_studio_*` dans GIS Factura | Laissée en place mais **fermée** (aucun droit pour `anon`/`authenticated`). Ne pas la réutiliser. |
| Comptes | **GIS Connect**, qui vit dans **GIS Factura** (`jpnrpeelvwpjqyltxfeo`), schéma `connect`. Connexion e-mail + mot de passe. Plus de PIN, plus de `gis_profiles`. |
| Liaison entre projets | Le front se connecte à Connect (Supabase Auth de GIS Factura). Toutes les opérations passent par des Edge Functions de GIS Projects qui vérifient le jeton en appelant `connect.my_profile()` sur GIS Factura (en-têtes `Content-Profile`/`Accept-Profile: connect`). Aucune table du studio n'est exposée à l'API. |
| Rôles | `dg` → **direction** ; `supervisor`, `team_lead` → **opérateur** ; autres rôles → aucun accès. Compte inactif ou `must_change_password` → refus. |
| Front | **Réécriture React + TypeScript** (Vite). |

## 2. Ce qui a déjà été appliqué en production

**GIS Factura** (migration `close_anon_access_gis_studio`) :
- `REVOKE ALL` sur les 7 tables `gis_studio_*` et la vue, pour `anon` et `authenticated` ; `REVOKE EXECUTE` sur les 4 fonctions `gis_studio_*`.
- *Default privileges* de `postgres` sur `public` : plus aucun droit par défaut pour `anon`/`authenticated` (tables, séquences, fonctions).
- **Non traité :** les tables `gismail_*` (GIS Mail Pro) ont encore tous les droits pour `anon`/`authenticated`.

**GIS Projects** :
- Migration `drop_zz_appro_test_backup` : table supprimée (la fonction `zz_appro_fp` existe encore).
- Migration `harden_gis_studio_functions_and_view` (état intermédiaire, remplacée par la suivante).
- Migration `brand_studio_v2` = fichier `supabase/migrations/20261205000003_brand_studio_v2.sql` **appliqué tel quel**. En résumé :
  - suppression des policies, de `gis_profiles`, de la vue publique, de `gis_is_direction`/`gis_is_staff_operator`, des FK vers `auth.users` ;
  - `gis_staff.photo_url` → `photo_path` ; ajout de `created_by_name`, `updated_by`, `updated_by_name` + contraintes (matricule `^[A-Z0-9][A-Z0-9-]{2,39}$`, longueurs) ;
  - `gis_documents` : `date_fin`, `details jsonb`, `issued_by_name`, `annule_at/by/motif`, `verification_hash` = HMAC-SHA256 complet (64 hex, NOT NULL) ;
  - `gis_interventions` : signatures en fichiers (`signature_client_path`, `signature_superviseur_path`) ;
  - `gis_settings` : plus de `pin_direction` ni de base64 ; `cachet_path`, `signature_dg_path`, `logo_path` ;
  - `gis_verification_logs` recréée (badges + documents, IP pseudonymisée, purge 90 jours) ; nouvelles tables `gis_audit_log`, `gis_rate_limits` ; fonctions `gis_rate_hit`, `gis_purge_old_rows` ; `gis_next_reference` à l'année de Kinshasa ; vue `gis_staff_effective` (statut EXPIRE calculé) ;
  - RLS activée sans policy partout, aucun droit `anon`/`authenticated`, droits explicites pour `service_role` ;
  - bucket `gis-assets` **privé**, PNG/JPEG/WebP seulement, 2 Mo.

**Point important :** l'historique de migrations n'existait pas avant (schéma posé à la main). Les migrations 001 et 002 du dépôt ne correspondent plus à la base ; seule la 003 a été enregistrée dans l'historique distant. Avant le premier `supabase db push`, réconcilier l'historique (`supabase migration repair`) pour ne pas rejouer 001/002.

## 3. Écrit mais pas encore dans le dépôt ni déployé

Edge Functions pour GIS Projects (toutes en `verify_jwt = false`, elles s'authentifient elles-mêmes) :
- `_shared/` : `http.ts` (CORS, erreurs contrôlées), `crypto.ts` (HMAC, comparaison en temps constant, code court `XXXX-XXXX-XXXX`), `db.ts` (client service_role, limitation de débit, URL signées, date de Kinshasa), `connect.ts` (vérification Connect + rôles), `validate.ts` (bornes, dates, images par octets magiques), `company.ts`.
- `verify-badge` (public, GET `?matricule=`) : égalité stricte, 30 req/min par IP, photo par URL signée 5 min.
- `verify-document` (public, GET `?ref=&h=` ou `?ref=&code=`) : contenu révélé seulement si le code correspond ; empreinte recalculée avec le secret.
- `studio-api` (POST `{action}`) : `session`, `dashboard`, `staff.list|save|set_status`, `documents.list|issue|cancel`, `interventions.list|save`, `settings.get|update`, `audit.list`. Le statut d'un agent n'est modifiable que par `staff.set_status` (Direction).

Ces fichiers sont dans la session Claude de ce jour ; demander à Claude de les pousser sur une branche si on veut les réutiliser plutôt que les réécrire.

**Secrets à définir sur GIS Projects** (pas encore faits) :
- `CONNECT_URL` = `https://jpnrpeelvwpjqyltxfeo.supabase.co`
- `CONNECT_ANON_KEY` = clé publishable de GIS Factura
- `GIS_SIGNING_SECRET` = chaîne aléatoire ≥ 48 caractères, obligatoire (aucune valeur de repli)
- facultatifs : `GIS_ALLOWED_ORIGINS` (URL du front, restreint le CORS de `studio-api`), `GIS_NOTIFY_EMAIL`, `GIS_FROM_EMAIL`, `RESEND_API_KEY` ou `BREVO_API_KEY`

## 4. Reste à faire

1. Pousser/réécrire les Edge Functions, définir les secrets, déployer, tester (badge introuvable, badge valide, code de document faux, jeton absent, rôle `staff` refusé).
2. Front React + TypeScript (Vite) :
   - configuration par variables `VITE_*` versionnées dans `.env.example` (URL et clé publishable de GIS Factura pour l'auth, URL des fonctions de GIS Projects) : **plus jamais de clé saisie dans l'interface ni stockée en `localStorage`** ;
   - écran de connexion Connect ; menus et actions selon le rôle renvoyé par `session` ;
   - portails publics `/verifier/badge/:matricule` et `/verifier/document?ref=&h=`, **toujours** interrogés côté serveur, sans données de démonstration ni repli local ; rediriger l'ancien format `#verifier?matricule=` ;
   - QR des certificats, macarons et OM vers `/verifier/document?ref=…&h=…`, code court imprimé sous le QR ; n'exporter un PDF qu'**après** attribution de la référence serveur ;
   - modules à reprendre : badge CR80 recto/verso (3 thèmes, 2 orientations, recadrage photo, calques imprimerie), carte de visite (vCard échappée), certificat 3D et macaron, ordre de mission (date de fin enregistrée), fiche d'intervention avec signatures tactiles, kit digital (signature e-mail, visuel WhatsApp 1080×1080), base agents et planche A4, paramètres (Direction) ;
   - aucune injection HTML : pas de `dangerouslySetInnerHTML`, URL d'image limitées à `https:`/`data:image/` ;
   - Tailwind compilé, dépendances épinglées, CSP stricte + HSTS dans `_headers`, export réellement à 300 DPI (rendu à taille fixe, pas à la taille d'écran).
3. Tests (unitaires front, fonctions), linter, CI GitHub Actions ; README à jour (nom d'organisation `gis-applications`, déploiement Cloudflare Pages avec build Vite) ; `.gitignore` et `.env.example` ; supprimer `deploy-github.ps1` ou le sécuriser.
4. Hors studio, à signaler au propriétaire : droits ouverts sur `gismail_*` (GIS Factura) ; fonction `zz_appro_fp` (GIS Projects) ; protection contre les mots de passe compromis à activer dans Supabase Auth sur les deux projets.
