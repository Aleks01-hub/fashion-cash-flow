#!/usr/bin/env bash
# Prova que um backup funciona: restaura em um banco SEPARADO (caixa_central_restore_test)
# no Postgres local (Docker) e mostra as contagens, sem tocar no banco real.
# Uso: ./scripts/restore-test.sh backups/caixa_central_AAAAMMDD_HHMMSS.sql.gz
set -euo pipefail
cd "$(dirname "$0")/.."
FILE="${1:-}"
[ -n "$FILE" ] && [ -f "$FILE" ] || { echo "Uso: $0 <arquivo-de-backup.sql.gz>" >&2; exit 1; }
CONTAINER="$(docker compose ps -q postgres)"
[ -n "$CONTAINER" ] || { echo "ERRO: o banco local não está rodando. Abra o sistema (scripts/start.sh) antes." >&2; exit 1; }
TEST_DB=caixa_central_restore_test

psql_in() { docker exec -i "$CONTAINER" psql -U caixa -v ON_ERROR_STOP=0 -q "$@"; }

echo "==> Recriando o banco de teste $TEST_DB"
echo "DROP DATABASE IF EXISTS $TEST_DB;" | psql_in -d postgres
echo "CREATE DATABASE $TEST_DB;" | psql_in -d postgres
echo "==> Restaurando $FILE"
gzip -dc "$FILE" | psql_in -d "$TEST_DB" >/dev/null 2>&1
echo "==> Contagens no banco restaurado (compare com o banco real)"
for table in products customers sales sale_items stock_movements exchanges app_users cash_sessions purchases suppliers reservations store_events; do
  printf '%-18s' "$table"
  echo "SELECT COUNT(*) FROM $table;" | psql_in -t -A -d "$TEST_DB" 2>/dev/null || echo "(tabela inexistente)"
done
echo
echo "Se os números conferem com o sistema, o backup é válido."
echo "Para apagar o banco de teste: docker exec $CONTAINER psql -U caixa -d postgres -c 'DROP DATABASE $TEST_DB'"
