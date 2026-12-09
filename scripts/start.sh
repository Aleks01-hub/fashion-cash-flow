#!/usr/bin/env bash
# Sobe o Caixa Central neste computador: banco MySQL (Docker), API (Java) e tela (Node).
# Uso: ./scripts/start.sh        (Ctrl+C encerra API e tela; o banco continua rodando)
set -euo pipefail
cd "$(dirname "$0")/.."

fail() { echo "ERRO: $*" >&2; exit 1; }

[ -f .env ] || fail "arquivo .env não encontrado. Copie .env.example para .env e troque TODAS as senhas de exemplo."
set -a; . ./.env; set +a
for var in DATABASE_PASSWORD MYSQL_ROOT_PASSWORD INITIAL_ADMIN_PASSWORD; do
  value="${!var:-}"
  [ -n "$value" ] || fail "$var está vazio no .env."
  case "$value" in replace_with_*) fail "$var ainda tem o valor de exemplo no .env. Troque por uma senha forte." ;; esac
done

for tool in docker java node npm curl; do
  command -v "$tool" >/dev/null 2>&1 || fail "'$tool' não está instalado (precisa de Docker, Java 17+ e Node.js)."
done
docker info >/dev/null 2>&1 || fail "o Docker não está em execução. Abra o Docker Desktop e tente de novo."
curl -fs http://localhost:8080/api/health >/dev/null 2>&1 && fail "o sistema já está rodando (API na porta 8080). Feche a outra janela antes."

echo "==> Banco de dados (MySQL)"
docker compose up -d mysql
db_health() { docker inspect -f '{{.State.Health.Status}}' "$(docker compose ps -aq mysql)" 2>/dev/null; }
echo -n "Aguardando o banco ficar pronto"
for _ in $(seq 1 60); do
  [ "$(db_health)" = "healthy" ] && break
  echo -n "."; sleep 2
done
echo
[ "$(db_health)" = "healthy" ] || fail "o banco não ficou saudável. Veja: docker compose logs mysql"

[ -d node_modules ] || { echo "==> Instalando dependências da tela"; npm install; }

echo "==> API em http://localhost:8080 (log em logs/api.log)"
mkdir -p logs
( cd backend && sh ./mvnw -q spring-boot:run >../logs/api.log 2>&1 ) &
API_PID=$!
# O Maven inicia a API em outro processo; encerra a árvore inteira para não deixar a porta 8080 presa.
kill_tree() {
  local pid=$1 child
  for child in $(pgrep -P "$pid" 2>/dev/null || true); do kill_tree "$child"; done
  kill "$pid" 2>/dev/null || true
}
trap 'kill_tree "$API_PID"' EXIT INT TERM

echo -n "Aguardando a API"
for _ in $(seq 1 90); do
  curl -fs http://localhost:8080/api/health >/dev/null 2>&1 && break
  kill -0 "$API_PID" 2>/dev/null || fail "a API parou ao iniciar. Veja logs/api.log"
  echo -n "."; sleep 2
done
echo
curl -fs http://localhost:8080/api/health >/dev/null 2>&1 || fail "a API não respondeu. Veja logs/api.log"

echo "==> Tela em http://localhost:5173  (login: admin / a senha de INITIAL_ADMIN_PASSWORD)"
npm run dev
