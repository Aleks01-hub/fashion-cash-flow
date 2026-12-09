# Caixa Central API

Backend do Caixa Central usando Java 17, Spring Boot 4.1.1 e MySQL 8.4.

## Estrutura

- REST API
- Spring Data JPA
- MySQL (Docker)
- Endpoint de saúde em `GET /api/health`

## Executar

Na raiz:

O jeito mais simples é `./scripts/start.sh` na raiz (veja o README principal). Manualmente: `docker compose up -d mysql`, exporte `DATABASE_PASSWORD` e `INITIAL_ADMIN_PASSWORD` e rode `mvn spring-boot:run` em `backend/`.

Testes: `mvn test` (H2 em memória).

## Pendente

Autorização por perfil nos endpoints, usuários e troca de senha pela API, caixa/compras/agenda, migrações versionadas (Flyway).

## WhatsApp Cloud API

O endpoint `POST /api/whatsapp/send` funciona como gateway para não expor o segredo no navegador. Configure no ambiente do backend:

- `WHATSAPP_TOKEN`: token da API
- `WHATSAPP_PHONE_NUMBER_ID`: ID do número do WhatsApp Business

O corpo esperado é `{ "to": "...", "message": "...", "event": "pagamento" }`.
