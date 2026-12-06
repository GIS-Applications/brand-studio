-- =============================================================================
-- Vérifications EN LECTURE SEULE du schéma brand.
-- Utilisable en local (npm run test:db) et, après accord de Kay, sur la base
-- partagée juste après chaque apply_migration. N'écrit rien.
-- Format : numéro | vérification | ok (t/f) | détail
-- =============================================================================

with
brand_tables as (
  select c.oid, c.relname, c.relrowsecurity
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'brand' and c.relkind in ('r', 'p')
),
brand_functions as (
  select p.oid, p.proname, p.prosecdef, p.proconfig, pg_get_functiondef(p.oid) as def,
         p.oid::regprocedure::text as signature
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'brand'
),
studio_functions as (
  select * from brand_functions where has_function_privilege('authenticated', oid, 'execute')
),
checks(num, label, ok, detail) as (
  select 1, 'le schéma brand existe',
         exists (select 1 from pg_namespace where nspname = 'brand'), ''
  union all
  select 2, 'anon n''a pas accès au schéma brand',
         not coalesce((select has_schema_privilege('anon', 'brand', 'usage')), false), ''
  union all
  select 3, 'RLS activée sur toutes les tables de brand',
         not exists (select 1 from brand_tables where not relrowsecurity),
         coalesce((select string_agg(relname, ', ') from brand_tables where not relrowsecurity), '')
  union all
  select 4, 'aucun droit direct sur les tables pour anon, authenticated, service_role',
         not exists (select 1 from brand_tables t, unnest(array['anon', 'authenticated', 'service_role']) r(role)
                     where has_table_privilege(r.role, t.oid, 'select, insert, update, delete, truncate, references, trigger')),
         ''
  union all
  select 5, 'anon ne peut exécuter aucune fonction de brand',
         not exists (select 1 from brand_functions where has_function_privilege('anon', oid, 'execute')),
         coalesce((select string_agg(signature, ', ') from brand_functions where has_function_privilege('anon', oid, 'execute')), '')
  union all
  select 6, 'toutes les fonctions de brand ont un search_path vide',
         not exists (select 1 from brand_functions where not coalesce('search_path=""' = any (proconfig), false)),
         coalesce((select string_agg(signature, ', ') from brand_functions
                   where not coalesce('search_path=""' = any (proconfig), false)), '')
  union all
  select 7, 'chaque fonction du studio vérifie un droit Connect en premier (brand._require)',
         not exists (select 1 from studio_functions
                         where not prosecdef
                            or def !~ 'begin\s+perform brand\._require\(''brand\.[a-z_]+''\);'),
         coalesce((select string_agg(signature, ', ') from studio_functions
                   where not prosecdef or def !~ 'begin\s+perform brand\._require\(''brand\.[a-z_]+''\);'), '')
  union all
  select 8, 'les fonctions internes brand._* ne sont exécutables par personne',
         not exists (select 1 from brand_functions f, unnest(array['anon', 'authenticated', 'service_role']) r(role)
                     where f.proname like '\_%' and has_function_privilege(r.role, f.oid, 'execute')),
         ''
  union all
  select 9, 'aucune table de comptes, de rôles ou de droits dans brand',
         not exists (select 1 from brand_tables
                     where relname ~ '(account|user|role|permission|profile|access|grant|compte|droit|utilisateur)'),
         coalesce((select string_agg(relname, ', ') from brand_tables
                   where relname ~ '(account|user|role|permission|profile|access|grant|compte|droit|utilisateur)'), '')
  union all
  select 10, 'aucune règle d''accès fondée sur user_metadata',
         not exists (select 1 from brand_functions where def ilike '%user_metadata%')
         and not exists (select 1 from pg_policies where schemaname = 'brand'), ''
  union all
  select 11, 'aucune table de brand publiée en temps réel',
         not exists (select 1 from pg_publication_tables where schemaname = 'brand'), ''
  union all
  select 12, 'aucune lecture des tables de connect dans les fonctions de brand',
         -- appeler une fonction connect.xxx(...) est permis ; lire une table connect.xxx ne l'est pas
         not exists (select 1 from brand_functions
                     where def ~* '(from|join|update|into|table)\s+connect\.[a-z_]+(\s+[a-z_]|\s*[^a-z_(\s]|\s*$)'),
         coalesce((select string_agg(signature, ', ') from brand_functions
                   where def ~* '(from|join|update|into|table)\s+connect\.[a-z_]+(\s+[a-z_]|\s*[^a-z_(\s]|\s*$)'), '')
)
select num, label, ok, detail from checks
union all
select 99, 'total', bool_and(ok), format('%s vérifications', count(*)) from checks
order by num;
