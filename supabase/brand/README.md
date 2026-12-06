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
2. y installe l'imitation de Supabase et de Connect C1b ;
3. applique les migrations une par une, avec les vérifications après chacune ;
4. contrôle que rien n'a changé hors du schéma `brand` ;
5. lance le test.

Les doublures `connect.can` et `connect.my_account` suivent les signatures prévues par le plan de Connect. Si la PR
C1b les change, il faut ajuster `brand._require` et `brand._actor_name`, ainsi que le stub.
