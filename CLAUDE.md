# Brand Studio : règles pour toute session de travail (humaine ou IA)

GIS Brand & Print Studio produit les badges, certificats, macarons, ordres de mission et fiches d'intervention de
General Investment Services (Kinshasa), avec vérification publique par QR code.

**Statut : plateforme en conception.** Dans GIS Connect, elle a l'identifiant `brand` et le statut `design`. Aucun
accès n'est ouvert avant la mise en ligne (décision P9). Le site publié n'affiche que la page « En conception ».

## Répartition des rôles

- **Claude Code** code. **Kay** audite chaque PR et la fusionne.
- Une IA ne fusionne **jamais** une PR, ne pousse **jamais** sur `main` et ne passe pas à l'étape suivante sans accord
  explicite. Elle travaille sur une branche, puis ouvre une PR vers `main`.
- Expliquer ses choix en français, simplement, dans la PR. Si une consigne est ambiguë ou dangereuse, demander avant
  d'agir.

## Règles non négociables

1. **Comptes et droits : GIS Connect, et lui seul.** Brand Studio suit la règle de branchement
   (`docs/BRANCHEMENT.md` du dépôt `gis-connect`), recopiée ci-dessous.
2. **Le studio ne modifie JAMAIS le schéma `connect`.** Il ne crée, ne modifie et ne supprime aucune table, fonction,
   politique ou ligne dans `connect`, même pour « dépanner ». Toute fonction de Connect (par exemple l'annuaire) passe
   par une **PR du dépôt `gis-connect`, auditée par Kay**. Le dossier `docs/gis-connect/` ne contient que des
   propositions à reporter dans ce dépôt.
3. **Base partagée `jpnrpeelvwpjqyltxfeo`** (GIS Factura, site web, Appro, Mail Pro, Connect) :
   - Brand Studio travaille **uniquement dans le schéma `brand`** ; il ne crée rien ailleurs (ni dans `public`, ni
     dans `storage`, `auth` ou `vault`) sans l'accord écrit de Kay ;
   - il ne lit ni n'écrit aucune table d'un autre schéma ; il **appelle** seulement les fonctions publiées par
     Connect (`has_platform_access`, `can`, `my_permissions`, `my_account`) ;
   - **une seule migration à la fois** : `list_migrations` d'abord, puis `apply_migration` sous un nom préfixé
     `brand_`, après l'audit et le feu vert explicite de Kay ;
   - **jamais** `supabase db push`, `supabase db reset` ni aucune commande destructive sur le projet distant ;
   - toute fonction créée dans `brand` est suivie d'un `revoke all on function … from public, anon` (puis d'un
     `grant execute` ciblé) ; `anon` n'a aucun droit sur `brand` ;
   - après chaque migration appliquée, lancer `supabase/brand/tests/verify_after_apply.sql` (lecture seule) ;
   - **ne jamais exécuter `supabase/brand/tests/brand_db.test.sql` ni le stub sur un projet distant** (ils écrivent
     dans `auth.users` et créent un faux `connect`).
4. **Tests en local uniquement** tant que la plateforme est en conception : base Postgres jetable
   (`npm run test:db`), jamais la base partagée.
5. **Aucun secret dans Git.** Seules les valeurs publiques vont dans `.env.example` (URL, clé publishable).
6. **Pas de données fictives en production**, ni dans le code livré ni dans les migrations.
7. **Application interne : `noindex`** (balise meta, en-tête `X-Robots-Tag`, `robots.txt`).
8. **Ancien projet « GIS Projects » (`tpsjddcjgeuzgvjlbqmb`)** : on n'y ajoute plus rien. Son nettoyage (Edge
   Functions, tables `gis_*`, bucket, secrets) ne se fait **qu'après la bascule et avec l'accord explicite** du
   propriétaire.

## Règle de branchement (copie de `gis-connect/docs/BRANCHEMENT.md`, section 2)

1. **Pas de liste de personnes propre** à la plateforme : les comptes viennent de Connect. Aucune table de comptes,
   de rôles ou de droits dans `brand`. Les tables métier peuvent référencer l'identifiant du compte
   (`auth.users.id`), par exemple le compte Connect d'un agent badgé.
2. La plateforme a **sa ligne** dans `connect.platforms` (`brand`), **ses actions** (`brand.<action>`) et **ses
   rôles**, déclarés dans Connect avant la première mise en ligne. On ne réutilise **jamais** les rôles internes de
   Connect (`dg`, `supervisor`, `team_lead`…) pour décider d'un droit dans le studio.
3. À la connexion : `connect.has_platform_access('brand')` ; sinon page « Accès refusé ».
4. Avant **chaque** action sensible, **dans la base** : `connect.can('brand.<action>')`, en premier. L'interface
   utilise `connect.my_permissions('brand')` seulement pour afficher les boutons : cacher un bouton ne protège rien.
5. Le drapeau « doit changer son mot de passe » et le statut de vérification viennent de `connect.my_account()`.
6. Les données restent dans le schéma `brand` ; rien n'est lu ni écrit dans `connect` en dehors de ces fonctions.

Et aussi : **aucune règle d'accès fondée sur `user_metadata`** (la personne peut le modifier elle-même), et la clé
secrète, si une Edge Function en a une, **ne décide jamais d'un droit** : elle appelle `connect.can` avec le jeton de
la personne, puis agit.

## Où sont les choses

- `src/` : front React + TypeScript (Vite). Avec la PR #3, `src/main.tsx` n'affiche le studio que si
  `VITE_PLATFORM_STATUS=active` au build ; sinon, seule la page « En conception » est construite.
- `supabase/brand/` : **projet** de schéma `brand` pour la base partagée (non appliqué), avec ses tests locaux.
- `supabase/migrations/` et `supabase/functions/` : état actuel sur l'ancien projet GIS Projects (à remplacer).
- `docs/plans/bascule-base-partagee.md` : plan de bascule et projet de catalogue `brand.*`.

## Avant une PR

`npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db`, `npm run build`, et, dans
`supabase/functions` : `deno task check`, `deno task lint`, `deno task test`.
