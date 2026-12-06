# Schéma `brand` (base partagée) : PROJET, NON APPLIQUÉ

Futur back-end de Brand Studio sur la base partagée `jpnrpeelvwpjqyltxfeo`, dans le seul schéma `brand`. Comptes et
droits : GIS Connect (`connect.can('brand.<action>')`). Plan, catalogue des actions et rôles, questions ouvertes :
[`docs/plans/bascule-base-partagee.md`](../../docs/plans/bascule-base-partagee.md).

| Fichier | Où l'exécuter |
| --- | --- |
| `migrations/brand_01_schema.sql`, `migrations/brand_02_functions.sql` | en local (`npm run test:db`) ; sur la base partagée **seulement** après l'audit et le feu vert de Kay, une à la fois, avec `apply_migration` après `list_migrations` |
| `tests/verify_after_apply.sql` | en local, et sur la base partagée après chaque migration appliquée (lecture seule) |
| `tests/00_supabase_connect_stub.sql`, `tests/brand_db.test.sql` | **base locale jetable seulement** : ils créent un faux `connect` et écrivent dans `auth.users` |

`npm run test:db` (script `scripts/test-brand-db.sh`) :
1. crée une base Postgres jetable ;
2. y installe l'imitation de Supabase et la recopie du calcul des droits de Connect, puis le catalogue `brand.*`
   validé (`docs/gis-connect/brand_catalogue.sql`) ;
3. applique les migrations une par une, avec les vérifications après chacune ;
4. contrôle que rien n'a changé hors du schéma `brand` ;
5. lance le test.

La partie Connect du stub est une **recopie exacte** des migrations Connect 15 (`profile_is_usable`, `my_account`)
et 16 (tables du catalogue, `has_platform_access`, `can`, `my_permissions`) : plateforme `design` ou `closed` = refus
pour tous, exception `deny` qui gagne. Si Connect change ces fonctions, il faut recopier leur nouvelle version dans le
stub et vérifier `brand._require` et `brand._actor_name`.
