#!/usr/bin/env bash
# Rejoue les migrations du schéma brand sur une base PostgreSQL LOCALE et JETABLE,
# puis lance les vérifications et le test. Ne se connecte JAMAIS à un projet Supabase.
#
# Prérequis : PostgreSQL 15+ (psql, initdb, pg_ctl) dans le PATH ou dans
# /usr/lib/postgresql/*/bin, avec l'extension pgcrypto. Utilisé par la CI (Linux).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIR="$ROOT/supabase/brand"
PG_BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
export PATH="${PG_BIN:+$PG_BIN:}$PATH"

WORK="$(mktemp -d)"
PORT="${BRAND_DB_TEST_PORT:-54339}"
cleanup() { pg_ctl -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$WORK"; }
trap cleanup EXIT

# postgres refuse de tourner en root : on utilise l'utilisateur système postgres si besoin.
RUN=()
if [ "$(id -u)" = "0" ]; then chown -R postgres "$WORK" 2>/dev/null; RUN=(runuser -u postgres --); fi

"${RUN[@]}" env PATH="$PATH" initdb -D "$WORK/data" -U postgres -A trust --encoding=UTF8 --locale=C >/dev/null
"${RUN[@]}" env PATH="$PATH" pg_ctl -D "$WORK/data" -o "-p $PORT -k $WORK -c listen_addresses=''" -l "$WORK/log" -w start >/dev/null

PSQL=(psql -h "$WORK" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)
"${PSQL[@]}" -f "$DIR/tests/00_supabase_connect_stub.sql"
# Catalogue brand.* tel que validé (fichier remis à la session Connect) : il est chargé
# dans la copie locale des tables de Connect, ce qui vérifie qu'il respecte leurs contraintes.
"${PSQL[@]}" -f "$ROOT/docs/gis-connect/brand_catalogue.sql"

# Tout ce qui existe HORS du schéma brand (objets et droits), pour vérifier que les
# migrations n'y touchent pas.
outside() {
  "${PSQL[@]}" -A -t -c "
    select 'rel ' || n.nspname || '.' || c.relname || ' ' || coalesce(array_to_string(c.relacl, ','), '')
      from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname not in ('brand', 'pg_toast')
    union all
    select 'fn ' || p.oid::regprocedure::text || ' ' || coalesce(array_to_string(p.proacl, ','), '')
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname <> 'brand'
    union all
    select 'schema ' || nspname || ' ' || coalesce(array_to_string(nspacl, ','), '')
      from pg_namespace where nspname <> 'brand'
    union all
    select 'pub ' || pubname || ' ' || schemaname || '.' || tablename from pg_publication_tables
    union all
    select 'policy ' || schemaname || '.' || tablename || '.' || policyname from pg_policies where schemaname <> 'brand'
    order by 1"
}
before="$(outside)"

verify() {
  local out
  out="$("${PSQL[@]}" -A -t -F ' | ' -f "$DIR/tests/verify_after_apply.sql")"
  if echo "$out" | awk -F ' [|] ' '$3 != "t" { bad = 1 } END { exit !bad }'; then
    echo "$out" | sed 's/^/  /'
    echo "ÉCHEC : au moins une vérification de verify_after_apply.sql vaut false (après $1)." >&2
    exit 1
  fi
  echo "  -> vérification en lecture seule : $(echo "$out" | awk -F ' [|] ' '$1 == "99" { print $4 }'), toutes OK"
}

# Une migration à la fois, avec la vérification après chacune.
for f in "$DIR"/migrations/*.sql; do
  echo "Migration : $(basename "$f")"
  "${PSQL[@]}" -f "$f"
  verify "$(basename "$f")"
done

after="$(outside)"
if [ "$before" != "$after" ]; then
  echo "ÉCHEC : les migrations ont modifié des objets hors du schéma brand :" >&2
  diff <(echo "$before") <(echo "$after") >&2 || true
  exit 1
fi
echo "  -> rien n'a été créé ni modifié hors du schéma brand"

echo "Test du schéma brand :"
set +e
out="$("${PSQL[@]}" -f "$DIR/tests/brand_db.test.sql" 2>&1)"
status=$?
set -e
echo "$out" | sed -n 's/^.*NOTICE:  /  /p; s/^.*ERROR:  /  /p; s/^psql:.*: /  /p; /passés/p'
exit $status
