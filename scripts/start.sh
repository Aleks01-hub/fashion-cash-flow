#!/usr/bin/env bash
# Sobe o Caixa Central neste computador: banco PostgreSQL (Docker), API (Java) e tela (Node).
# Enquanto está aberto, faz cópias de segurança do banco na pasta backups/.
# Uso: ./scripts/start.sh        (Ctrl+C encerra API e tela; o banco continua rodando)
set -euo pipefail
cd "$(dirname "$0")/.."

fail() { echo "ERRO: $*" >&2; exit 1; }

[ -f .env ] || fail "arquivo .env não encontrado. Copie .env.example para .env e troque TODAS as senhas de exemplo."
set -a; . ./.env; set +a
for var in DATABASE_PASSWORD INITIAL_ADMIN_PASSWORD; do
  value="${!var:-}"
  [ -n "$value" ] || fail "$var está vazio no .env."
  case "$value" in replace_with_*) fail "$var ainda tem o valor de exemplo no .env. Troque por uma senha forte." ;; esac
done

for tool in docker java node npm curl; do
  command -v "$tool" >/dev/null 2>&1 || fail "'$tool' não está instalado (precisa de Docker, Java 17+ e Node.js)."
done
docker info >/dev/null 2>&1 || fail "o Docker não está em execução. Abra o Docker Desktop e tente de novo."

API_PORT="${SERVER_PORT:-8080}"
WEB_PORT="${WEB_PORT:-5173}"
HEALTH="http://127.0.0.1:$API_PORT/api/health"
curl -fs "$HEALTH" >/dev/null 2>&1 && fail "o sistema já está rodando (API na porta $API_PORT). Feche a outra janela antes."

echo "==> Banco de dados (PostgreSQL)"
docker compose up -d postgres
db_health() { docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -aq postgres)" 2>/dev/null; }
echo -n "Aguardando o banco ficar pronto"
for _ in $(seq 1 60); do
  [ "$(db_health)" = "healthy" ] && break
  echo -n "."; sleep 2
done
echo
[ "$(db_health)" = "healthy" ] || fail "o banco não ficou saudável. Veja: docker compose logs postgres"

mkdir -p logs backups
# Antes de a API abrir: uma versão nova pode ajustar o banco, e a cópia precisa ser a de antes.
echo "==> Cópia de segurança"
bash scripts/backup-postgres.sh >>logs/backup.log 2>&1 \
  || echo "    Sem cópia desta vez (normal com o banco vazio). Se já há dados, veja logs/backup.log"
[ node_modules/.package-lock.json -nt package.json ] || { echo "==> Instalando dependências da tela"; npm install; }
echo "==> Preparando a tela (leva cerca de um minuto)"
API_PROXY_TARGET="http://127.0.0.1:$API_PORT" npm run build >logs/tela.log 2>&1 \
  || fail "não foi possível preparar a tela. Veja logs/tela.log"

echo "==> API (log em logs/api.log)"
( cd backend && sh ./mvnw -q spring-boot:run >../logs/api.log 2>&1 ) &
API_PID=$!
BACKUP_PID=""
# O Maven inicia a API em outro processo; encerra a árvore inteira para não deixar a porta presa.
kill_tree() {
  local pid=$1 child
  for child in $(pgrep -P "$pid" 2>/dev/null || true); do kill_tree "$child"; done
  kill "$pid" 2>/dev/null || true
}
stop_all() {
  [ -z "$BACKUP_PID" ] || kill_tree "$BACKUP_PID"
  kill_tree "$API_PID"
}
trap stop_all EXIT INT TERM

echo -n "Aguardando a API"
for _ in $(seq 1 90); do
  curl -fs "$HEALTH" >/dev/null 2>&1 && break
  kill -0 "$API_PID" 2>/dev/null || fail "a API parou ao iniciar. Veja logs/api.log"
  echo -n "."; sleep 2
done
echo
curl -fs "$HEALTH" >/dev/null 2>&1 || fail "a API não respondeu. Veja logs/api.log"

# Uma cópia ao abrir e outra a cada 4 horas de uso.
backup_loop() {
  while true; do
    if [ -z "$(find backups -name 'caixa_central_*.sql.gz' -mmin -240 2>/dev/null)" ]; then
      bash scripts/backup-postgres.sh >>logs/backup.log 2>&1 \
        || echo "AVISO: a cópia de segurança falhou. Veja logs/backup.log"
    fi
    sleep 600
  done
}
backup_loop &
BACKUP_PID=$!

echo "==> Sistema pronto: http://localhost:$WEB_PORT  (primeiro acesso: login admin)"
node scripts/enderecos.mjs "$WEB_PORT"
echo "    Deixe esta janela aberta enquanto a loja estiver usando o sistema."
HOST=0.0.0.0 PORT="$WEB_PORT" node .output/server/index.mjs
