# Caixa Central API

Backend do Caixa Central: Java 17, Spring Boot 4.1.1, Spring Data JPA e PostgreSQL 17 (Supabase em produção, Docker no computador).

## Executar

O jeito mais simples é `./scripts/start.sh` na raiz (veja o README principal). Manualmente: `docker compose up -d postgres`, exporte `DATABASE_PASSWORD` e `INITIAL_ADMIN_PASSWORD` e rode `./mvnw spring-boot:run` nesta pasta. Na nuvem use `DATABASE_URL`, `DATABASE_USER`, `DATABASE_PASSWORD`, `APP_ALLOWED_ORIGINS` e `PORT` (veja `Dockerfile` e `render.yaml`).

A API escuta só em `127.0.0.1` (mude com `SERVER_ADDRESS`). Os celulares chegam até ela pela tela, que repassa `/api`.

Testes: `./mvnw test` (H2 em memória no modo PostgreSQL, não toca no banco real).

## Endpoints

Tudo em `/api` exige `Authorization: Bearer <token>`, menos `health` e `auth/login`. Erros voltam como `{"message": "..."}`. As listas respondem com ETag, então uma releitura sem mudança volta como `304`.

| Caminho | Para quê |
| --- | --- |
| `auth/login`, `auth/me`, `auth/logout`, `auth/password` | sessão (uma por aparelho) e troca da própria senha |
| `users` | usuários e permissões (administrador) |
| `products`, `stock/movements`, `stock/adjustments` | catálogo e estoque |
| `customers`, `customers/{id}/av/payments`, `/av/purchases`, `/av/plan` | clientes e ficha |
| `sales`, `sales/{id}/exchanges`, `exchanges` | vendas, cancelamento e trocas |
| `reservations`, `reservations/{id}/return`, `/sell` | reservas e condicionais |
| `cash`, `cash/open`, `cash/movements`, `cash/close` | caixa |
| `suppliers`, `purchases` | fornecedores e compras (a compra dá entrada no estoque) |
| `events` | agenda |
| `settings` | dados da loja e mensagens |
| `whatsapp/send` | envio pela API oficial (opcional) |

Estoque e saldo de ficha só mudam por venda, troca, reserva, compra, ajuste ou lançamento na ficha, cada um em uma transação. O `PUT` de produto nunca grava a quantidade de uma variação que já existe.

## Banco

O Hibernate cria tabelas e colunas novas (`ddl-auto: update`). No Supabase elas ficam no schema `caixa` (`currentSchema=caixa` na `DATABASE_URL`). Antes de mudar tipos ou remover colunas, adote migrações versionadas (Flyway).

## WhatsApp Cloud API

Opcional. Configure `WHATSAPP_TOKEN` e `WHATSAPP_PHONE_NUMBER_ID` no `.env`; o segredo fica só no servidor. Sem eles, o sistema abre o WhatsApp com a mensagem pronta.
