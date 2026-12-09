# Publicar na internet: Supabase (banco) + Render (sistema)

O sistema fica em dois serviços do Render e um banco no Supabase:

```
celular / computador ──► Render "caixa-central-web"  (a tela, site estático)
                              │  chama
                              ▼
                         Render "caixa-central-api"  (Java, Docker)
                              │  conecta
                              ▼
                         Supabase (PostgreSQL, schema "caixa")
```

O banco já foi preparado: projeto **fashion-cash-flow** (região us-east-2), schema `caixa` criado e fechado para
a API pública do Supabase. As tabelas antigas do projeto (`profiles`, `products`, `product_variants`,
`stock_movements`, no schema `public`) estão vazias e **não são usadas**; o sistema grava só em `caixa`.

## 1. Pegar os dados de conexão no Supabase

1. Abra o projeto **fashion-cash-flow** → botão **Connect** → aba **Session pooler** (não use "Direct
   connection": ela só tem IPv6 e o Render não alcança).
2. Anote o **host** (algo como `aws-1-us-east-2.pooler.supabase.com`), a **porta 5432** e o **usuário**
   (`postgres.opbulgiubgthhcdcyiyw`).
3. A senha do banco é a que você definiu ao criar o projeto. Esqueceu? **Project Settings → Database →
   Reset database password** e guarde a nova num gerenciador de senhas.

Monte a URL (troque o host pelo seu):

```
jdbc:postgresql://aws-1-us-east-2.pooler.supabase.com:5432/postgres?sslmode=require&currentSchema=caixa
```

## 2. Criar os serviços no Render

1. No Render: **New → Blueprint** e escolha o repositório `Aleks01-hub/fashion-cash-flow` (branch `main`).
   Ele lê o arquivo `render.yaml` e cria os dois serviços.
2. O Render pede os valores secretos. Preencha:

| Serviço | Variável | Valor |
| --- | --- | --- |
| `caixa-central-api` | `DATABASE_URL` | a URL `jdbc:postgresql://...` do passo 1 |
| `caixa-central-api` | `DATABASE_USER` | `postgres.opbulgiubgthhcdcyiyw` |
| `caixa-central-api` | `DATABASE_PASSWORD` | a senha do banco |
| `caixa-central-api` | `INITIAL_ADMIN_PASSWORD` | a senha que você quer para o login `admin` |
| `caixa-central-api` | `APP_ALLOWED_ORIGINS` | o endereço do site (passo 3) |
| `caixa-central-web` | `VITE_API_URL` | o endereço da API (passo 3) |

3. Os endereços só existem depois da criação: use `https://caixa-central-api.onrender.com` e
   `https://caixa-central-web.onrender.com` (se o nome estiver em uso, o Render acrescenta um sufixo; copie o
   endereço real que aparece no topo de cada serviço). Se precisar corrigir, edite a variável em
   **Environment** e faça **Manual Deploy**. A variável `VITE_API_URL` é gravada na hora de construir o site,
   então depois de mudar é preciso um novo deploy do `caixa-central-web`.
4. Espere os dois ficarem **Live** (a primeira construção da API leva uns 5 a 8 minutos).

## 3. Primeiro acesso

1. Abra o endereço do `caixa-central-web`, entre com `admin` e a senha de `INITIAL_ADMIN_PASSWORD`.
2. Na primeira subida a API cria as tabelas no schema `caixa` sozinha.
3. Em **Configurações → Usuários**, crie os vendedores. Eles usam o mesmo endereço no celular.
4. Depois do primeiro login, apague `INITIAL_ADMIN_PASSWORD` do Render (só vale quando não há usuários).

## O que muda por ser o plano gratuito

- A API **dorme após 15 minutos sem uso**. A primeira abertura depois disso demora cerca de 1 minuto. O site
  (tela) não dorme. Para a loja, o plano pago da API (Starter, cerca de US$ 7/mês) resolve.
- O Supabase gratuito **pausa o projeto após 1 semana sem acesso** e não faz backup diário. Use o backup abaixo.

## Backup do banco na nuvem

No computador (precisa do Docker Desktop), com a "Connection string" do Supabase (modo **Session pooler**, formato
`postgresql://usuario:senha@host:5432/postgres`) no `.env`:

```
BACKUP_DATABASE_URL=postgresql://postgres.opbulgiubgthhcdcyiyw:SENHA@HOST:5432/postgres
```

```powershell
bash scripts/backup-postgres.sh
```

Isso grava um arquivo em `backups/` (guarde cópia fora do computador). Faça ao menos uma vez por semana.

## Segurança

- A API só aceita chamadas autenticadas (menos `login` e `health`), e após 5 senhas erradas o login fica
  bloqueado por 5 minutos.
- A API só aceita ser chamada pelo endereço listado em `APP_ALLOWED_ORIGINS` (e pela rede local).
- O schema `caixa` não é exposto pela API pública do Supabase, e as permissões de `anon` e `authenticated` foram
  retiradas. A chave pública do Supabase **não dá acesso** aos dados da loja.
- Nunca coloque a senha do banco no código nem no GitHub: ela só existe nas variáveis do Render.

## Ainda não coberto

- Migrações versionadas do banco (Flyway): hoje o Hibernate ajusta as tabelas sozinho.
- Os dados do MySQL antigo (se já havia cadastros) **não foram copiados**: o banco novo começa vazio.
