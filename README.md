# Fashion Cash Flow — Caixa Central

Sistema de gestão e PDV para lojas de moda, com foco em vendas, fichas/contas a receber, estoque por variação, clientes, agenda comercial, compras e relatórios.

## Módulos

- **Dashboard:** indicadores, rankings, formas de pagamento, evolução das vendas, vencimentos clicáveis e alertas.
- **Clientes:** ficha completa, histórico financeiro, data de nascimento, tamanho, endereço, total comprado e última compra.
- **Vendas:** nova venda, edição completa de itens, desconto, pagamento, ficha (AV), cancelamento e trocas/devoluções vinculadas à venda.
- **Produtos:** cadastro, foto, código de barras, custo, margem, preço, atacado, fornecedor, grade por cor/tamanho e estoque.
- **Gestão:** caixa, estoque, histórico de movimentações, compras, fornecedores, relatórios e agenda.
- **Perfil e Configurações:** perfil do operador, equipe/perfis, loja atual, prazo padrão de ficha, notificações, aparência, backup local e restauração.

## Persistência

O servidor (API + MySQL) é a fonte da verdade: produtos, clientes, vendas, trocas, estoque, movimentos e fichas (AV) ficam no banco. Estoque e saldos de ficha só mudam por operações da API (venda, edição, cancelamento, troca, entrada de estoque, abatimento), cada uma em uma transação. O navegador guarda apenas um cache de leitura.

Ainda locais, no `localStorage` de cada navegador (não use como registro oficial): caixa, compras de fornecedor, agenda e configurações. A tela de reservas está vazia até esses módulos migrarem.

O sistema começa **vazio**: não há produtos nem clientes de demonstração. Se este navegador já tinha produtos e clientes reais cadastrados e o servidor está vazio, eles são importados uma única vez (vendas antigas não são importadas; veja `docs/api-migration.md`).

## Como rodar neste computador

Pré-requisitos: Docker, Java 17+ e Node.js 22+ (o Maven vem junto, em `backend/mvnw`). No Windows, também o Git for Windows.

1. Copie `.env.example` para `.env` e troque **todas** as senhas de exemplo por senhas fortes e diferentes (o `.env` não vai para o Git).
2. Com o Docker Desktop aberto, dê dois cliques em `iniciar.cmd` (Windows) ou rode `./scripts/start.sh`. Isso sobe o banco, a API (`http://localhost:8080`) e a tela (`http://localhost:5173`).
3. Entre com o login `admin` e a senha definida em `INITIAL_ADMIN_PASSWORD`. O administrador só é criado quando a tabela de usuários está vazia.

Endpoint de saúde: `GET http://localhost:8080/api/health`. Não rode `docker compose down -v`: isso apaga o banco.

## Backup

- `./scripts/backup-mysql.sh` gera `backups/caixa_central_AAAAMMDD_HHMMSS.sql.gz` e mantém os 30 mais recentes. Agende para rodar todo dia e copie os arquivos também para fora deste computador.
- `./scripts/restore-test.sh backups/<arquivo>` restaura em um banco separado e mostra as contagens, sem tocar no banco real. Faça esse teste antes de confiar no backup.

## Testes

`cd backend && ./mvnw test` (usa H2 em memória, não o MySQL real). Antes de vender de verdade, siga `docs/PRODUCTION_READINESS.md`.

## Observação

O projeto ainda é um MVP. Pendentes antes de uso mais amplo: permissões por perfil na API, cadastro de usuários e troca de senha pela API, migração do caixa/compras/agenda, migrações versionadas do banco (Flyway) e HTTPS.
