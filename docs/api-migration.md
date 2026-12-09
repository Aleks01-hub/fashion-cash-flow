# Migração do localStorage para a API

## Ordem de migração

1. **Autenticação (iniciada)**: login, senha com BCrypt e validação de sessão são feitos pela API. O token fica no navegador apenas como credencial. O primeiro administrador é criado como `admin/admin` somente se a tabela de usuários estiver vazia; troque essa senha antes de usar em produção. A administração de usuários e a recuperação/troca de senha ainda precisam de endpoints próprios — não trate essas telas locais como segurança real.
2. **Produtos e clientes**: usar `src/lib/api.ts` para HTTP e `src/lib/api-mappers.ts` para converter os modelos da interface nos DTOs da API.
3. **Vendas, estoque e ficha (concluída)**: criação, edição e cancelamento de venda, trocas/devoluções, entradas/ajustes de estoque e todas as operações da ficha (AV) acontecem no servidor, cada uma em uma única transação. O frontend só chama a API e recarrega o resultado (`refresh()` em `src/lib/store.tsx`); não recalcula mais estoque nem saldo localmente. Ainda locais: caixa, compras de fornecedor e agenda.
4. **Dados existentes**: produtos/clientes podem ser importados do cache se a coleção do servidor estiver vazia. Vendas antigas não são importadas automaticamente porque a quantidade de estoque atual já pode refletir essas vendas; importar o histórico sem reconciliação poderia baixar o estoque duas vezes.

## Endpoints

- `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`
- As rotas `/api/**` exigem Bearer token, exceto login e health. Erros voltam como `{"message": "..."}`.
- `GET/POST /api/products`, `GET/PUT/DELETE /api/products/{id}` — o `PUT` atualiza só o cadastro: a quantidade das variações existentes **nunca** vem do `PUT`. Variação nova entra com a quantidade inicial; variação removida é baixada com movimento.
- `GET/POST /api/customers`, `GET/PUT/DELETE /api/customers/{id}` — o `PUT` atualiza só o perfil (nome, contatos, observações). O `POST` aceita os campos da ficha apenas para a importação inicial dos dados locais.
- `POST /api/customers/{id}/av/payments` (abatimento; valor acima do saldo é recusado), `POST /api/customers/{id}/av/purchases` (compra direto na ficha), `PUT /api/customers/{id}/av/plan` (parcelamento).
- `GET/POST /api/sales`, `GET/PUT/DELETE /api/sales/{id}`:
  - `POST` valida estoque, baixa as quantidades, registra movimentos e lança a ficha atomicamente.
  - `PUT` estorna a composição antiga e aplica a nova; recusa venda que já tem trocas.
  - `DELETE` cancela a venda e desfaz as trocas dela, devolvendo estoque e saldo uma única vez.
- `POST /api/sales/{id}/exchanges`, `GET /api/exchanges` — troca/devolução; a diferença de preço é calculada pelo servidor.
- `GET /api/stock/movements` — últimos 500 movimentos.
- `POST /api/stock/adjustments` — entrada/ajuste de estoque (nunca deixa a variação negativa).

Estoque e ficha só mudam por esses endpoints. Cada produto/cliente é bloqueado durante a operação, então duas vendas simultâneas da última unidade não deixam estoque negativo.

## Contrato de dados

A interface mantém variações de tamanho/cor, tags, detalhes de produto, pagamentos e compras do cliente. Os campos JSON usados pelos mappers precisam existir na entidade JPA para esses dados não serem perdidos em um ciclo de gravação/leitura.

## Configuração local

Defina `VITE_API_URL=http://localhost:8080` no ambiente do frontend. O cliente usa esse valor e, se ausente, assume localhost:8080.

> O `localStorage` continua como cache de leitura e como fonte da importação inicial (somente produtos e clientes, e só se o servidor estiver vazio). Não remova essas chaves antes de validar a importação.

## Testes

`cd backend && mvn test` sobe a API inteira com H2 em memória e testa por HTTP: autenticação, venda e estoque, estoque insuficiente sem venda parcial, concorrência na última unidade, edição, cancelamento, trocas, ficha e a proteção contra gravação de dados antigos. Não usa o MySQL real.
