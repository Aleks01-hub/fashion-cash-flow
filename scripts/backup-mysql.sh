#!/usr/bin/env bash
# Gera um backup compactado do banco em backups/ e guarda os 30 mais recentes.
# Uso: ./scripts/backup-mysql.sh [pasta-de-destino]
# Agende para rodar todo dia (cron no Mac/Linux, Agendador de Tarefas no Windows).
# Atenção: o backup contém dados de clientes. Guarde também uma cópia fora deste computador.
set -euo pipefail
cd "$(dirname "$0")/.."
DEST="${1:-backups}"
CONTAINER=caixa-central-mysql
mkdir -p "$DEST"

docker inspect "$CONTAINER" >/dev/null 2>&1 || { echo "ERRO: container $CONTAINER não existe. Rode ./scripts/start.sh antes." >&2; exit 1; }
FILE="$DEST/caixa_central_$(date +%Y%m%d_%H%M%S).sql.gz"

# A senha vem do ambiente do próprio container, nunca da linha de comando local.
docker exec "$CONTAINER" sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -u root --single-transaction --routines --no-tablespaces caixa_central' | gzip > "$FILE.tmp"
gzip -t "$FILE.tmp" || { rm -f "$FILE.tmp"; echo "ERRO: o backup gerado está corrompido." >&2; exit 1; }
[ "$(gzip -dc "$FILE.tmp" | grep -c 'CREATE TABLE')" -gt 0 ] || { rm -f "$FILE.tmp"; echo "ERRO: o backup não contém tabelas." >&2; exit 1; }
mv "$FILE.tmp" "$FILE"
echo "Backup criado: $FILE"

ls -1t "$DEST"/caixa_central_*.sql.gz 2>/dev/null | tail -n +31 | while read -r old; do rm -f "$old"; done
