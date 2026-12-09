# Migração do navegador para a API

Concluída: todos os dados ficam no banco PostgreSQL (Supabase ou o da loja). Os endpoints estão em [`backend/README.md`](../backend/README.md).

## O que ainda fica no navegador

- O token da sessão, o tema e a unidade escolhida no aparelho.
- Uma cópia de leitura de produtos, clientes e vendas, para a tela abrir mais rápido.

## Importação de dados antigos

Na primeira abertura, o que estava só no navegador é enviado ao servidor **apenas se a coleção do servidor estiver vazia**: produtos, clientes, fornecedores e agenda. Vendas antigas não são importadas, porque o estoque atual já pode refletir essas vendas.
