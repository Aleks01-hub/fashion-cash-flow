#!/usr/bin/env bash
# Prova que um backup funciona: restaura em um banco SEPARADO (caixa_central_restore_test)
# e mostra as contagens, sem tocar no banco real.
# Uso: ./scripts/restore-test.sh backups/caixa_central_AAAAMMDD_HHMMSS.sql.gz
set -euo pipefail
cd "$(dirname "$0")/.."
FILE="${1:-}"
[ -n "$FILE" ] && [ -f "$FILE" ] || { echo "Uso: $0 <arquivo-de-backup.sql.gz>" >&2; exit 1; }
CONTAINER="$(docker compose ps -q mysql)"
[ -n "$CONTAINER" ] || { echo "ERRO: o banco não está rodando. Abra o sistema (scripts/start.sh) antes." >&2; exit 1; }
TEST_DB=caixa_central_restore_test

run_sql() { docker exec -i "$CONTAINER" sh -c "MYSQL_PWD=\"\$MYSQL_ROOT_PASSWORD\" mysql -u root $*"; }

echo "==> Recriando o banco de teste $TEST_DB"
echo "DROP DATABASE IF EXISTS $TEST_DB; CREATE DATABASE $TEST_DB CHARACTER SET utf8mb4;" | run_sql
echo "==> Restaurando $FILE"
gzip -dc "$FILE" | run_sql "$TEST_DB"
echo "==> Contagens no banco restaurado (compare com o banco real)"
for table in products customers sales sale_items stock_movements exchanges app_users cash_sessions purchases suppliers reservations store_events; do
  printf '%-18s' "$table"
  echo "SELECT COUNT(*) FROM $table;" | run_sql "-N $TEST_DB" 2>/dev/null || echo "(tabela inexistente)"
done
echo "==> Saldo total de fichas (AV) restaurado"
echo "SELECT COALESCE(SUM(av_balance),0) FROM customers;" | run_sql "-N $TEST_DB"
echo
echo "Se os números conferem com o sistema, o backup é válido."
echo "Para apagar o banco de teste: docker exec $CONTAINER sh -c 'MYSQL_PWD=\"\$MYSQL_ROOT_PASSWORD\" mysql -u root -e \"DROP DATABASE $TEST_DB\"'"
