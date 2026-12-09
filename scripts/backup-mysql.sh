#!/usr/bin/env bash
# Gera um backup compactado do banco em backups/ e guarda os 90 mais recentes.
# Uso: ./scripts/backup-mysql.sh [pasta-de-destino]
# O scripts/start.sh já chama este arquivo sozinho enquanto o sistema está aberto.
# Atenção: o backup contém dados de clientes. Guarde também uma cópia fora deste computador.
set -euo pipefail
cd "$(dirname "$0")/.."
DEST="${1:-backups}"
mkdir -p "$DEST"

CONTAINER="$(docker compose ps -q mysql)"
[ -n "$CONTAINER" ] || { echo "ERRO: o banco não está rodando. Abra o sistema (scripts/start.sh) antes." >&2; exit 1; }
FILE="$DEST/caixa_central_$(date +%Y%m%d_%H%M%S).sql.gz"

# A senha vem do ambiente do próprio container, nunca da linha de comando local.
docker exec "$CONTAINER" sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysqldump -u root --single-transaction --routines --no-tablespaces caixa_central' | gzip > "$FILE.tmp"
gzip -t "$FILE.tmp" || { rm -f "$FILE.tmp"; echo "ERRO: o backup gerado está corrompido." >&2; exit 1; }
[ "$(gzip -dc "$FILE.tmp" | grep -c 'CREATE TABLE')" -gt 0 ] || { rm -f "$FILE.tmp"; echo "ERRO: o backup não contém tabelas." >&2; exit 1; }
mv "$FILE.tmp" "$FILE"
echo "Backup criado: $FILE"

# 90 cópias dão cerca de um mês de histórico com o uso normal.
ls -1t "$DEST"/caixa_central_*.sql.gz 2>/dev/null | tail -n +91 | while read -r old; do rm -f "$old"; done
