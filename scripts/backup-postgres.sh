#!/usr/bin/env bash
# Gera um backup compactado do banco em backups/ e guarda os 90 mais recentes.
# Uso: ./scripts/backup-postgres.sh [pasta-de-destino]
# Banco local (Docker): usa o contêiner. Banco na nuvem: defina BACKUP_DATABASE_URL no .env com a
# "Connection string" do Supabase (formato postgresql://usuario:senha@host:5432/postgres).
# Atenção: o backup contém dados de clientes. Guarde também uma cópia fora deste computador.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f .env ] && { set -a; . ./.env; set +a; }
DEST="${1:-backups}"
mkdir -p "$DEST"
FILE="$DEST/caixa_central_$(date +%Y%m%d_%H%M%S).sql.gz"

if [ -n "${BACKUP_DATABASE_URL:-}" ]; then
  # A versão do pg_dump precisa ser igual ou maior que a do servidor (Supabase usa 17).
  docker run --rm postgres:17 pg_dump --no-owner --no-privileges "$BACKUP_DATABASE_URL" | gzip > "$FILE.tmp"
else
  CONTAINER="$(docker compose ps -q postgres)"
  [ -n "$CONTAINER" ] || { echo "ERRO: o banco não está rodando. Abra o sistema (scripts/start.sh) antes." >&2; exit 1; }
  docker exec "$CONTAINER" pg_dump -U caixa --no-owner --no-privileges caixa_central | gzip > "$FILE.tmp"
fi
gzip -t "$FILE.tmp" || { rm -f "$FILE.tmp"; echo "ERRO: o backup gerado está corrompido." >&2; exit 1; }
[ "$(gzip -dc "$FILE.tmp" | grep -c 'CREATE TABLE')" -gt 0 ] || { rm -f "$FILE.tmp"; echo "ERRO: o backup não contém tabelas." >&2; exit 1; }
mv "$FILE.tmp" "$FILE"
echo "Backup criado: $FILE"

# 90 cópias dão cerca de um mês de histórico com o uso normal.
ls -1t "$DEST"/caixa_central_*.sql.gz 2>/dev/null | tail -n +91 | while read -r old; do rm -f "$old"; done
