# Brand Studio : suivi et reprise

Rédigé le 07/12/2026 par Claude (coordination et audit) pour la reprise sur un autre compte. Le **document maître** est
`docs/SUIVI-ET-REPRISE.md` du dépôt privé `gis-connect` (vision, règles, état de la base, procédures). Ici : l'état de
Brand Studio seulement. Ce dépôt est **public** : n'y mettre aucun secret, aucune adresse interne, aucune donnée réelle.

> **Règle de langue (Kay) : toute réponse, tout rapport et toute description de PR destinés à Kay sont en français.**
> Une IA ne fusionne jamais une PR, ne pousse jamais sur `main` et ne passe pas à l'étape suivante sans accord explicite.

## 1. Où on en est

Brand Studio passe d'un prototype (back-end sur l'ancien projet « GIS Projects ») à une **plateforme branchée sur GIS
Connect**, dans le **schéma `brand` de la base Supabase partagée**. Aucune migration `brand` n'est appliquée au distant.

### Fait

| PR  | Contenu                                                                                                                       |
| --- | ----------------------------------------------------------------------------------------------------------------------------- |
| #1  | Plateforme v2 : migration Supabase et Edge Functions authentifiées par GIS Connect (ancien projet)                            |
| #2  | Création d'un agent depuis l'annuaire de Connect                                                                              |
| #3  | Page « En conception » tant que la plateforme `brand` n'est pas active (point P9)                                              |
| #4  | Plan de bascule vers la base partagée (`docs/plans/bascule-base-partagee.md`), catalogue `brand.*`, schéma `brand` testé **en local** |
| #5  | Catalogue `brand.*` à déclarer, libellés revus par Kay, alignement sur Connect C1b-2a                                         |

Côté **Connect** : le catalogue a été déclaré par la migration 19 (appliquée le 06/12/2026, version distante
`20261206192137`) : plateforme `brand` (statut **`design`**), **14 actions dont 6 sensibles**, rôles `direction` (14 actions)
et `operateur` (9 actions). Aucun accès, aucune exception. Le catalogue de référence est
`docs/gis-connect/brand_catalogue.sql` (copie identique dans Connect).

### Décisions de Kay (06/12/2026)

- L'**Opérateur ne peut pas émettre** de document : cachet et signature du DG réservés à `brand.emettre_document`
  (Direction ; une personne précise ne l'obtient que par exception nominative donnée par la DG).
- **Imprimer le badge** (recto-verso, avec cachet et signature du DG) = `brand.emettre_document`. Pas d'action
  `brand.imprimer_badge`. L'Opérateur prépare seulement la fiche.
- Annuaire de Connect (e-mail du personnel) réservé à `brand.choisir_dans_annuaire` (décision E = a, **à faire** : voir 3).
- **Seule la DG donne les rôles de Brand Studio** (`direction` et `operateur` sont tous deux sensibles : l'Opérateur
  contient `choisir_dans_annuaire`). L'admin ne peut pas les donner.
- Clé de signature des QR gardée dans la base ; bucket privé `brand-assets` accepté ; images du cachet et de la
  signature uniquement par l'Edge Function `brand-files`, qui appelle `connect.can('brand.emettre_document')` avec le
  jeton de la personne.
- `brand._settings_json` ne renvoie les chemins du cachet et de la signature qu'avec `emettre_document`.
- Ajout de `brand` aux schémas exposés de l'API du projet partagé : **oui** (Q1).
- **Aucune reprise de données** : la Direction ressaisit coordonnées, logo, cachet et signature dans « Paramètres »
  avant d'imprimer les premiers QR.

## 2. Reste à faire (une PR à la fois, avec l'accord de Kay)

Source : `docs/plans/bascule-base-partagee.md`, section 6.

1. **Rejouer les tests locaux** : le stub de `supabase/brand/tests/` recopie les migrations Connect **15 et 16** ; Connect en
   compte maintenant 20. Vérifier que les fonctions `can`, `has_platform_access`, `my_account` n'ont pas changé de
   signature, puis `npm run test:db`.
2. **Appliquer `brand_01_schema`** sur la base distante : `list_migrations` juste avant, `apply_migration` (nom
   `brand_01_schema`), `supabase/brand/tests/verify_after_apply.sql` (lecture seule), rapport, attente de l'audit. Une
   migration à la fois. Ne jamais lancer `brand_db.test.sql` ni le stub sur le distant (ils écrivent dans `auth.users`).
3. **Appliquer `brand_02_functions`**, de la même façon.
4. **Edge Functions `brand-files` et `brand-verify`**, bucket `brand-assets` (privé, PNG/JPEG/WebP, 2 Mo).
5. **Front** : appels `schema("brand").rpc`, `has_platform_access` et page « Accès refusé », `my_permissions` pour les
   boutons, impression du badge cachée ou grisée sans `emettre_document` (« Réservé à la Direction », jamais de faux
   sceau), fin de `studio-api`.
6. **Tests de la plateforme `design`** : **en local seulement** (P9). Aucun accès « testeur » sur le distant sans décision de Kay.
7. **Décision E** : remplacer `connect.list_staff_directory` par `connect.can('brand.choisir_dans_annuaire')` ;
   migration Connect et changement ici **ensemble**.
8. **Mise en ligne** : migration d'activation dans Connect (`brand` → `active`, accès de la DG), la Direction donne les
   accès, puis `VITE_PLATFORM_STATUS=active` (et `VITE_FUNCTIONS_URL`) dans Cloudflare. Ne pas le poser avant.
9. La Direction ressaisit les paramètres ; **ensuite** seulement, les premiers QR sont imprimés.
10. **Nettoyage de l'ancien projet « GIS Projects »**, sur accord explicite : tables `gis_*`, vue, fonctions, bucket
    `gis-assets`, secrets.

## 3. À faire par Kay

- **Supprimer les 3 anciennes Edge Functions** de l'ancien projet (`studio-api`, `verify-badge`, `verify-document`)
  **avant le lancement** : elles répondent encore.
- Supprimer la branche GitHub `feature/annuaire-connect`.
- Comprendre pourquoi les **Workers Builds** de Cloudflare échouent sur les branches de PR depuis la PR #2 (`main`
  passe) : non bloquant.
- Ne pas poser `VITE_PLATFORM_STATUS=active` dans Cloudflare avant le lancement.

## 4. Points de vigilance

- Les clés Supabase `anon` et `service_role` sont retirées à la fin de 2026 (date non confirmée) : utiliser
  `sb_publishable_…` côté navigateur et `sb_secret_…` côté Edge Function, **avant le 31/12/2026**.
- La double authentification de la DG et des admins est décidée sur le principe (non codée) : Brand Studio devra afficher
  l'écran du code après sa mise en place.
- Pas de nouvelle fonction dans `brand` sans `revoke all … from public, anon` ; refus par défaut ; RLS dès la création des tables.
