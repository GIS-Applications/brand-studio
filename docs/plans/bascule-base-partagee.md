# Plan de bascule de Brand Studio vers la base partagée (schéma `brand`)

**Pour :** Kay (audit et décisions). **État :** proposition, rien n'est appliqué sur une base distante.
**Date :** 06/12/2026.

## 1. Décisions déjà prises

| Réf. | Décision du propriétaire |
| --- | --- |
| P8 | Brand Studio quitte le projet Supabase « GIS Projects ». Il va sur la base partagée `jpnrpeelvwpjqyltxfeo`, dans **son propre schéma `brand`** (comme Mail Pro avec `mail`). Comptes et droits : règle de branchement de Connect. Brand Studio est inscrit comme plateforme en conception, avec ses rôles déclarés dans le catalogue de Connect. Aucune table de comptes, de rôles ou de droits propre, et aucune règle d'accès fondée sur `user_metadata`. |
| P9 | Aucun accès avant la mise en ligne. Le site publié est remplacé par une page « En conception » (PR #3). Tests **en local uniquement**. |
| 05/12 | Identifiant de plateforme et nom de schéma : **`brand`**. |
| 05/12 | Le studio ne modifie **jamais** le schéma `connect`. Toute fonction de Connect passe par une PR du dépôt `gis-connect`, auditée par Kay. |
| 05/12 | Nettoyage de GIS Projects : seulement **après la bascule et avec un accord explicite**. |

### Décisions du 06/12/2026

- La PR #3 (page « En conception ») est à fusionner.
- La PR #4 (ce plan) sera fusionnée **après la lecture de Kay**, qui a tranché E et Q1 à Q7 (section 8).
- **Rien n'est appliqué à une base distante** (ni `brand_01`, ni `brand_02`) tant que Kay ne l'a pas dit.
  C1b-2a (catalogue, `has_platform_access`, `can`, `my_permissions`) est **fusionnée et appliquée** à la base
  partagée (`connect_16_platform_catalog`).
- **GIS Projects n'est pas touché depuis ce dépôt.** Kay supprime lui-même `studio-api`, `verify-badge` et
  `verify-document` plus tard, avant le lancement (3.3).
- Le catalogue `brand.*` (14 actions, rôles Direction et Opérateur, sans émission pour l'Opérateur) est
  **validé**. Sa déclaration est prête dans `docs/gis-connect/brand_catalogue.sql` ; la session Connect la
  reprendra dans une petite PR du dépôt `gis-connect`, après C1b-2b.
- Alignement sur C1b-2a (fait) :
  - `brand._require` et `brand._actor_name` suivent les signatures réelles : `has_platform_access(text)`,
    `can(text)`, `my_permissions(text)`, `my_account()` qui renvoie `full_name`, `verification`, `is_active`,
    `must_change_password` ;
  - `tests/00_supabase_connect_stub.sql` est désormais une **recopie exacte** des fonctions et tables des
    migrations Connect 15 et 16 : plateforme `design` ou `closed` = refus pour tous, `deny` gagne ;
  - `npm run test:db` rejoué : tout passe (5.1).

## 2. Constat au 06/12/2026

**Front.** Il est servi par le Worker Cloudflare `brand-studio` et déployé automatiquement à chaque fusion dans
`main`. Une fois la PR #3 fusionnée, il n'affiche plus que la page « En conception » : aucun code du studio n'est
publié.

**Ancien back-end (GIS Projects, `tpsjddcjgeuzgvjlbqmb`).**
- Edge Functions en service : `studio-api` (v3), `verify-badge` et `verify-document`.
- Données :
  - 0 agent, 0 document, 0 fiche d'intervention ;
  - 1 ligne `gis_settings` (coordonnées de l'entreprise) ;
  - 1 fichier dans le bucket `gis-assets`.
- **Aucun QR code n'a été imprimé** : il n'y a donc aucune donnée à reprendre ni aucun ancien lien à faire suivre.

**Base partagée.**
- Le schéma `connect` ne contient aujourd'hui que `current_app_role`, `my_profile` et `list_staff_directory`.
- Les fonctions de C1b (`has_platform_access`, `can`, `my_permissions`, `my_account`) et le catalogue
  (`connect.platforms`…) existent depuis C1b-2a. La ligne `brand` y est inscrite (statut `design`, nom
  « Brand Studio », sans adresse) ; ses actions et ses rôles ne sont pas encore déclarés.
- Le schéma `mail` existe ; le schéma `brand` n'existe pas.

## 3. Écarts à corriger (à connaître avant tout le reste)

### 3.1 `connect.list_staff_directory` a été appliquée hors du dépôt `gis-connect`

Le 05/12, cette fonction (annuaire pour « Nouvel agent → Choisir dans GIS Connect ») a été appliquée sur la base
partagée **depuis une session du studio**, sous la version `20261205214923`. La règle veut que tout ce qui touche
`connect` passe par une PR du dépôt `gis-connect`, auditée par toi.

- **Régularisation :** une PR du dépôt `gis-connect` reprend le fichier (copie dans
  `docs/gis-connect/20261205214923_connect_list_staff_directory.sql`, identique à la version appliquée). La session
  du studio **n'applique plus rien** dans `connect`.
- **Elle décide des droits avec les rôles internes de Connect** (`dg`, `supervisor`, `team_lead`). C'est contraire à
  la règle de branchement. Après C1b, l'accès devrait dépendre d'une action du catalogue (proposition :
  `connect.can('brand.choisir_dans_annuaire')`), ou bien la fonction doit être remplacée par celle que Connect
  jugera bonne.
- **⚠ L'e-mail du personnel est exposé aux chefs d'équipe. Ta décision est attendue.** La fonction renvoie l'adresse
  e-mail (tirée de `auth.users`) de **tous** les comptes actifs non invités, jusqu'à 500 par appel, à toute personne
  de rôle `dg`, `supervisor` **ou `team_lead`**. Options :
  - (a) garder l'e-mail, mais réserver la fonction à une action du catalogue donnée seulement à qui crée des badges ;
  - (b) ne plus renvoyer l'e-mail (le studio le fait saisir à la main) ;
  - (c) renvoyer l'e-mail seulement si l'appelant a une action dédiée.

  **Décision de Kay : (a).** Le studio n'a besoin de l'e-mail que pour le pré-remplir sur la fiche de l'agent.

### 3.2 `studio-api` utilise les rôles internes de Connect

Sur GIS Projects, `studio-api` donne le rôle « direction » au rôle Connect `dg`, et le rôle « opérateur » à
`supervisor` et `team_lead`. C'est contraire à la règle de branchement. Le schéma `brand` proposé ici remplace ce
mécanisme par `connect.can('brand.<action>')` (section 5). `studio-api` disparaîtra à la bascule.

### 3.3 Le back-end de GIS Projects reste joignable

La page « En conception » ne cache que l'interface. `studio-api` accepte encore les jetons Connect des rôles `dg`,
`supervisor` et `team_lead`, et les vérifications publiques répondent toujours. Les tables sont vides, donc le
risque est faible. Mais pour respecter P9 (aucun accès), il faut **désactiver ou supprimer ces trois Edge
Functions dès maintenant**.

Proposition : supprimer `studio-api`, `verify-badge` et `verify-document` de GIS Projects. C'est une action sur un
projet distant, à faire par le propriétaire ou sur son accord explicite ; elle n'est pas faite.

## 4. Projet de catalogue `brand.*` (à déclarer dans Connect)

À inscrire par une PR du dépôt `gis-connect` (P7 : liste de Kay), en statut **`design`**.

### 4.1 La plateforme

| `id` | `name` | `url` | `status` |
| --- | --- | --- | --- |
| `brand` | GIS Brand & Print Studio | `https://brand-studio.gis-rdc.workers.dev` | `design` |

### 4.2 Les actions

La déclaration SQL de ce catalogue (actions, rôles, actions de chaque rôle), telle que validée, est dans
`docs/gis-connect/brand_catalogue.sql`. Elle ne s'applique **pas** depuis ce dépôt : la session Connect la reprend.

Les actions sensibles (✱) seront affichées en rouge dans Connect.

| Action | Libellé | Sensible | Fonction qui la vérifie |
| --- | --- | :---: | --- |
| `brand.voir_tableau_de_bord` | Voir le tableau de bord | | `brand.dashboard` |
| `brand.voir_agents` | Voir les agents et leurs badges | | `brand.staff_list` |
| `brand.creer_agent` | Créer la fiche d'un agent | | `brand.staff_create` |
| `brand.modifier_agent` | Modifier la fiche d'un agent | | `brand.staff_update` |
| `brand.changer_statut_badge` | Suspendre ou réactiver un badge | ✱ | `brand.staff_set_status` |
| `brand.choisir_dans_annuaire` | Choisir une personne dans l'annuaire de Connect (nom, fonction, e-mail) | ✱ | fonction d'annuaire de Connect (3.1) |
| `brand.voir_documents` | Voir le registre des documents | | `brand.documents_list` |
| `brand.emettre_document` | Émettre un document officiel et imprimer un badge (usage du cachet et de la signature du DG) | ✱ | `brand.document_issue` |
| `brand.annuler_document` | Annuler un document émis | ✱ | `brand.document_cancel` |
| `brand.voir_interventions` | Voir les fiches d'intervention | | `brand.interventions_list` |
| `brand.enregistrer_intervention` | Enregistrer une fiche d'intervention signée | | `brand.intervention_save` |
| `brand.voir_parametres` | Voir les coordonnées et le logo | | `brand.settings_get` |
| `brand.modifier_parametres` | Modifier les coordonnées et le logo (cachet et signature : avec l'émission) | ✱ | `brand.settings_update` |
| `brand.voir_journal` | Voir le journal des actions et des vérifications | ✱ | `brand.audit_list` (et le bloc « dernières actions » du tableau de bord) |

`brand.emettre_document` est sensible parce qu'un document émis porte le cachet et la signature du DG, et engage
l'entreprise.

Quatre libellés ont été revus par Kay le 06/12 (revue de la PR #5), pour suivre Q3 et Q7 : `brand.creer_agent`,
`brand.voir_parametres`, `brand.modifier_parametres` et `brand.emettre_document`. Le cachet et la signature du DG
suivent `brand.emettre_document` : sans ce droit, `brand.settings_get` ne les renvoie pas et `brand.settings_update`
les laisse inchangés (5.7).

### 4.3 Les rôles

Ce sont des rôles **du studio**, déclarés dans le catalogue de Connect. Ils ne réutilisent pas `dg`, `supervisor`,
`team_lead`, etc.

| Action | Direction | Opérateur |
| --- | :---: | :---: |
| `brand.voir_tableau_de_bord` | ✅ | ✅ |
| `brand.voir_agents` | ✅ | ✅ |
| `brand.creer_agent` | ✅ | ✅ |
| `brand.modifier_agent` | ✅ | ✅ |
| `brand.changer_statut_badge` | ✅ | ❌ |
| `brand.choisir_dans_annuaire` | ✅ | ✅ (décision E : réponse (a)) |
| `brand.voir_documents` | ✅ | ✅ |
| `brand.emettre_document` | ✅ | ❌ (décision Q3) |
| `brand.annuler_document` | ✅ | ❌ |
| `brand.voir_interventions` | ✅ | ✅ |
| `brand.enregistrer_intervention` | ✅ | ✅ |
| `brand.voir_parametres` | ✅ | ✅ |
| `brand.modifier_parametres` | ✅ | ❌ |
| `brand.voir_journal` | ✅ | ❌ |

Cette répartition reprend ce que le studio permet aujourd'hui à chaque rôle, **sauf l'émission des documents** :
- seule la Direction a `brand.emettre_document` (décision Q3 de Kay) ;
- une personne précise peut l'obtenir par une exception « accordé » dans Connect ;
- le cachet et la signature du DG suivent ce droit (section 5.7).

Une exception « accordé » ou « refusé » de Connect peut ajuster le reste pour une personne précise.

Le rôle Opérateur reste à 9 actions, avec `brand.choisir_dans_annuaire` (décision de Kay, revue de la PR #5) : seule
la DG donne les rôles de Brand Studio.

## 5. Architecture cible

### 5.1 Le schéma `brand` (projet testé en local)

Les fichiers sont dans `supabase/brand/`. **Rien n'est appliqué.**

| Fichier | Contenu |
| --- | --- |
| `migrations/brand_01_schema.sql` | schéma `brand`, 9 tables (agents, documents, fiches, paramètres, journaux, compteurs, limitation de débit, clé de signature), RLS activée partout, **sans politique** ni aucun droit direct |
| `migrations/brand_02_functions.sql` | 13 fonctions du studio : chacune appelle **en premier** `brand._require('brand.<action>')`, donc `connect.can`. Plus 4 fonctions de vérification publique, réservées à `service_role`, et des fonctions internes exécutables par personne |
| `tests/verify_after_apply.sql` | 12 vérifications **en lecture seule**, à lancer en local et, après accord, sur la base partagée juste après chaque migration |
| `tests/00_supabase_connect_stub.sql` | imitation de Supabase et **recopie exacte** du calcul des droits de Connect (migrations 15 et 16), **pour la base locale seulement** |
| `tests/brand_db.test.sql` | test local : catalogue chargé tel que validé ; plateforme `design` ou `closed` = refus pour tous ; refus de chaque action (sans droit, sans jeton, `anon`, `service_role`) ; fiche suspendue, en attente ou désactivée, accès retiré ; exception `deny` qui gagne sur le rôle, exception `grant` ; parcours Opérateur et Direction ; vérification publique ; détection d'un contenu modifié |

`npm run test:db` lance tout sur une base Postgres jetable (aussi en CI). Le banc vérifie aussi que les migrations
ne créent ni ne modifient **rien hors du schéma `brand`**. Avant les migrations, il charge aussi
`docs/gis-connect/brand_catalogue.sql` dans la copie locale des tables de Connect, ce qui vérifie qu'il respecte
leurs contraintes. Sur une base locale vierge, les 12 vérifications et les 125 contrôles du test passent.

Points de conception :

- **Pas de table de comptes, de rôles ni de droits.** Les tables métier référencent seulement `auth.users(id)` :
  auteur, et compte Connect lié à un agent. Une vérification l'impose.
- **Le refus vient avant toute validation** : une personne sans droit reçoit `42501`, jamais un message qui
  révélerait quelque chose sur les données.
- **Le journal métier** (`brand.audit_log`) garde qui a suspendu, annulé ou modifié les paramètres. Les
  changements de **droits** sont journalisés par Connect.
- **Le nom affiché** de l'auteur vient de `connect.my_account()`. Seules `brand._require` et `brand._actor_name`
  dépendent des signatures de C1b : elles sont alignées sur C1b-2a. Si Connect change ces fonctions, il faut
  les ajuster et recopier la nouvelle version dans le stub.

### 5.2 Comment le front appelle le schéma `brand`

- Le front appelle `supabase.schema("brand").rpc("…")` **avec le jeton de la personne**. La base décide, avec
  `connect.can`.
- À la connexion :
  - `connect.has_platform_access('brand')`, sinon page « Accès refusé » ;
  - `connect.my_account()` pour le changement de mot de passe obligatoire ;
  - `connect.my_permissions('brand')` pour afficher ou cacher les boutons, sans rien protéger.
- **Validé (Q1) :** ajouter `brand` aux « Exposed schemas » de l'API du projet partagé. Ce réglage touche tout
  le projet ; Mail Pro aura le même besoin.

### 5.3 Les Edge Functions qui restent (sur le projet partagé)

| Fonction | Rôle | Clé secrète ? |
| --- | --- | --- |
| `brand-files` | Dépôt et lecture des images : photos d'agents, cachet, signatures, logo. Elle appelle `connect.can` **avec le jeton de la personne**, puis dépose le fichier ou crée l'URL signée avec la clé. Elle passe ensuite le chemin du fichier à la fonction `brand.*`, toujours avec le jeton de la personne. | oui, **jamais pour décider d'un droit** (même modèle qu'Appro) |
| `brand-verify` | Vérification publique des QR codes. Elle calcule l'IP pseudonymisée, appelle `brand.rate_hit`, puis `brand.verify_badge` ou `brand.verify_document`, et de temps en temps `brand.purge_old_rows`. | oui. Aucune décision de droit : elle dit seulement si un badge ou un document est valide |

Usage de la clé secrète par ces deux fonctions : **validé (Q2)**.

Règle de `brand-files` pour les images officielles :
- elle ne crée une URL signée vers le cachet (`settings/cachet…`) ou la signature du DG (`settings/signature…`) que
  si `connect.can('brand.emettre_document')` répond oui, avec le jeton de la personne ;
- elle ne dépose ces deux images que si la personne a `brand.modifier_parametres` **et**
  `brand.emettre_document` ;
- le logo suit `brand.voir_parametres` (lecture) et `brand.modifier_parametres` (dépôt).

### 5.4 Fichiers : un bucket hors du schéma `brand`

Les images doivent aller dans un bucket privé, `brand-assets` (même réglage que `gis-assets` : privé, 2 Mo,
PNG/JPEG/WebP, sans politique, accès seulement par `brand-files`). Un bucket est une ligne de `storage.buckets` :
c'est **hors du schéma `brand`**. **Validé (Q4).**

### 5.5 Clé de signature des documents

Le code imprimé sous le QR est un HMAC-SHA256 du contenu. La clé est **générée dans la base** à l'application de
`brand_01` (table `brand.signing_key`, illisible par l'API). Elle ne passe donc ni par Git ni par une Edge Function.

- **Conséquence :** une personne qui a un accès administrateur à la base pourrait fabriquer un code valide. Mais
  elle pourrait aussi modifier directement les données.
- **Avantage :** aucun secret à gérer côté Edge Functions.
- La vérification signale aussi si le contenu d'un document a été modifié après son émission (`intact`).

Aucun QR n'a été imprimé, donc il n'y a aucune compatibilité à garder avec l'ancien secret. **Validé (Q5).**

### 5.6 Purge des journaux

Les journaux de vérification de plus de 90 jours et les compteurs de débit sont purgés par `brand.purge_old_rows()`.
Elle est appelée par `brand-verify`, au plus une fois par heure, ce qui évite d'activer `pg_cron` (schéma `cron`,
hors `brand`).

### 5.7 Cachet et signature du DG : où ils sortent

Règle (décision Q3) : l'image du cachet et celle de la signature du DG ne vont **qu'à** une personne qui a
`brand.emettre_document`. L'Opérateur ne reçoit que les coordonnées et le logo.

**Côté base (`brand_02_functions.sql`), fonction par fonction :**

| Fonction | Contient le cachet ou la signature ? | Protection |
| --- | --- | --- |
| `brand.settings_get` | les chemins `cachet_path` et `signature_dg_path` | renvoyés seulement avec `brand.emettre_document` (`brand._settings_json`). Sinon : coordonnées, identifiants légaux et logo, sans ces deux clés |
| `brand.settings_update` | elle reçoit et renvoie ces chemins | réservée à `brand.modifier_parametres`. Sans `brand.emettre_document` aussi : le cachet et la signature sont **conservés tels quels** (paramètres ignorés), **non renvoyés**, et absents de `old_paths` |
| `brand.dashboard`, `brand.staff_*`, `brand.documents_list`, `brand.document_issue`, `brand.document_cancel`, `brand.interventions_list`, `brand.intervention_save`, `brand.audit_list` | non : aucune ne lit `brand.settings`. Le journal ne note qu'un booléen « cachet modifié » | — |
| `brand.verify_badge`, `brand.verify_document` | non | — |
| `brand-files` (Edge Function, étape 8) | elle seule produit l'image (URL signée) | `connect.can('brand.emettre_document')` avec le jeton de la personne (5.3). Un chemin seul ne donne accès à rien : le bucket est privé |

Tests locaux (`npm run test:db`, bloc « 4 bis ») :
- un Opérateur ne peut pas émettre (et aucun numéro n'est consommé) ;
- il reçoit les coordonnées et le logo, mais ni le cachet ni la signature ;
- une exception « accordé » sur `brand.modifier_parametres` ne les révèle pas et ne les efface pas ;
- une exception « accordé » sur `brand.emettre_document` les rend visibles ; une fois retirée, ils redeviennent
  invisibles.

**Côté impression (front, `src/templates/`) :**

| Gabarit | Cachet | Signature du DG | Qui imprime |
| --- | :---: | :---: | --- |
| Certificat 3D (`Certificate`) | oui | oui | `brand.emettre_document` |
| Ordre de mission (`MissionOrder`) | oui | oui | `brand.emettre_document` |
| Macaron (`Macaron`) | non | non | `brand.emettre_document` (c'est un document émis) |
| **Badge, verso (`BadgeBack`)** | **oui** | **oui** | `brand.emettre_document` (décision Q7) |
| Badge, recto (`BadgeFront`) | non | non | — |
| Fiche d'intervention (`InterventionReport`) | non | non (signatures du client et du superviseur, prises sur place) | `brand.enregistrer_intervention` |
| Carte de visite, affiche WhatsApp | non | non | — |

- **Badge (décision Q7 de Kay : réponse (a)).** Créer la fiche d'un agent (`brand.staff_create`) n'imprime rien par
  lui-même. Mais le badge imprimé ensuite porte le cachet et la signature du DG **au verso**. Donc :
  - l'Opérateur **prépare** la fiche de l'agent (`brand.staff_create`, `brand.staff_update`) mais **n'imprime pas**
    le badge ;
  - **seule une personne qui a `brand.emettre_document` imprime le badge recto-verso** ;
  - **pas d'action `brand.imprimer_badge`** : le catalogue reste à 14 actions ;
  - l'impression passe par `brand-files`. Avant de donner un lien vers le cachet ou la signature du DG, elle appelle
    `connect.can('brand.emettre_document')` **avec le jeton de la personne**, et refuse si la réponse n'est pas oui.
- **Fiche d'intervention** : ni cachet ni signature du DG. Rien à changer.
- **À faire au front (étape 9) :**
  - sans `brand.emettre_document` (lu dans `connect.my_permissions('brand')`) :
    - le bouton « Émettre » est caché ;
    - le bouton d'impression du badge est caché, ou grisé avec un texte clair : « Réservé à la Direction » ;
  - le **sceau vectoriel de remplacement** (`OfficialStamp`, dessiné quand aucune image de cachet n'est chargée) ne
    doit **jamais** être dessiné pour une personne sans ce droit : sinon un Opérateur imprimerait un faux sceau
    « GIS DIRECTION ». À la place de la signature, une simple ligne pointillée (déjà le cas sans image) ;
  - **cacher un bouton ne protège rien** : c'est `brand-files` qui refuse de donner le cachet et la signature, et
    la base qui refuse l'émission.

## 6. Ordre de bascule

Chaque étape est une PR distincte, auditée avant la suivante.

| # | Étape | Dépôt | Dépend de |
| --- | --- | --- | --- |
| 0 | Fusionner la PR #3 (page « En conception », fait). Kay supprime lui-même les trois Edge Functions de GIS Projects, avant le lancement (3.3). | brand-studio / Kay | — |
| 1 | Régulariser `connect.list_staff_directory` (3.1), avec ta décision sur l'e-mail | gis-connect | — |
| 2 | C1b : `has_platform_access`, `can`, `my_permissions`, `my_account`, catalogue (C1b-2a fusionnée et appliquée ; `brand` inscrite en `design`) | gis-connect | — |
| 3 | Déclarer les actions et les rôles de `brand` (section 4) : la session Connect reprend `docs/gis-connect/brand_catalogue.sql` dans une petite PR, après C1b-2b | gis-connect | 2 |
| 4 | Ajuster `brand._require` et `brand._actor_name`, ainsi que le stub, aux signatures réelles de C1b-2 (`my_account()` : `full_name`, `verification`, `is_active`, `must_change_password`), puis rejouer `npm run test:db` (fait, PR #4) | brand-studio | 2 |
| 5 | Décisions de Kay : E et Q1 à Q7 tranchées le 06/12 ; catalogue (section 4) validé le 06/12 | Kay | — |
| 6 | Appliquer `brand_01_schema` : `list_migrations`, `apply_migration` (nom `brand_01_schema`), `verify_after_apply.sql` | brand-studio, avec ton feu vert | 3, 4, 5 |
| 7 | Appliquer `brand_02_functions`, de la même façon | brand-studio, avec ton feu vert | 6 |
| 8 | Edge Functions `brand-files` et `brand-verify` ; création du bucket `brand-assets` | brand-studio, avec ton feu vert | 7 |
| 9 | Front :<br>– appels `schema("brand").rpc` ;<br>– `has_platform_access` et page « Accès refusé » ;<br>– `my_permissions` pour les boutons ;<br>– sans `brand.emettre_document` : bouton d'impression du badge caché ou grisé (« Réservé à la Direction »), jamais de faux sceau (5.7) ;<br>– fin de `studio-api`.<br>Rien de cette étape ni de l'étape 8 n'est codé avant que C1b-2a soit appliquée et que Kay ait validé le catalogue. | brand-studio | 5, 7, 8 |
| 10 | Tests de la plateforme `design` : local seulement (P9). Si un essai sur la vraie base devient nécessaire : accès « testeur » donné **par la DG seule**, journalisé, retiré à la mise en ligne | — | 9 |
| 11 | Mise en ligne : la plateforme passe `active` dans Connect, la Direction donne les accès, puis on ajoute `VITE_PLATFORM_STATUS=active` dans Cloudflare (et `VITE_FUNCTIONS_URL` vers le projet partagé) | gis-connect / Cloudflare | 10 |
| 12 | La Direction ressaisit les coordonnées, le logo, le cachet et la signature dans « Paramètres ». Les premiers QR sont imprimés **après** cette étape. | — | 11 |
| 13 | Nettoyage de GIS Projects, **seulement avec l'accord explicite** du propriétaire (section 7) | propriétaire | 11 |

**Aucune reprise de données.** Les tables de GIS Projects sont vides. La seule ligne de paramètres et le fichier du
bucket sont ressaisis par la Direction (étape 12) plutôt que copiés d'un projet à l'autre.

## 7. Nettoyage de GIS Projects (après la bascule, sur accord explicite)

À faire **seulement après** l'étape 11 et sur accord écrit. Rien n'est fait à ce jour.

- Les Edge Functions `studio-api`, `verify-badge` et `verify-document` (si elles n'ont pas déjà été supprimées à
  l'étape 0).
- Les tables `gis_*`, la vue `gis_staff_effective`, les fonctions `gis_*` et le bucket `gis-assets`. Regarder son
  unique fichier avant de le supprimer.
- Les secrets des Edge Functions de ce projet.

## 8. Questions pour Kay

| # | Question | Décision de Kay (06/12) |
| --- | --- | --- |
| E | E-mail du personnel exposé aux chefs d'équipe par `list_staff_directory` (3.1) | **(a)** : réserver l'annuaire à `brand.choisir_dans_annuaire` (PR du dépôt `gis-connect`) |
| Q1 | Ajouter `brand` aux schémas exposés de l'API du projet partagé | **oui** |
| Q2 | Usage de la clé secrète par `brand-files` et `brand-verify`, jamais pour décider d'un droit | **oui** |
| Q3 | Un Opérateur peut-il émettre un document (cachet et signature du DG) ? | **non** : seule la Direction a `brand.emettre_document` ; une personne précise peut l'obtenir par une exception « accordé ». Le cachet et la signature suivent ce droit (5.7) |
| Q4 | Créer le bucket privé `brand-assets` dans `storage` | **oui** |
| Q5 | Clé de signature générée et gardée dans la base (`brand.signing_key`) | **oui** |
| Q6 | Suppression des trois Edge Functions de GIS Projects (3.3) | **Kay les supprime lui-même plus tard, avant le lancement.** Rien à faire depuis ce dépôt |
| Q7 | Impression du badge, dont le verso porte le cachet et la signature du DG (5.7) | **(a)** : seule une personne qui a `brand.emettre_document` imprime le badge recto-verso. L'Opérateur prépare la fiche (`brand.staff_create`, `brand.staff_update`) sans l'imprimer. Pas d'action `brand.imprimer_badge` : le catalogue reste à 14 actions. `brand-files` vérifie `connect.can('brand.emettre_document')` avant de donner un lien vers le cachet ou la signature |
