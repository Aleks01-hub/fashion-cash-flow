# Caixa Central

Sistema de gestão e venda para loja de moda: vendas, fichas (AV), estoque por cor e tamanho, reservas e condicionais, caixa, compras, agenda e relatórios. Funciona no computador do caixa e nos celulares conectados ao mesmo Wi-Fi.

## Como usar neste computador

Precisa de: Docker Desktop, Java 17+, Node.js 22+ e, no Windows, o Git for Windows.

1. Copie `.env.example` para `.env` e troque **todas** as senhas de exemplo por senhas fortes e diferentes. O `.env` não vai para o Git.
2. Abra o Docker Desktop e dê dois cliques em `iniciar.cmd` (no Mac/Linux, `./scripts/start.sh`).
3. Quando aparecer "Sistema pronto", abra `http://localhost:5173` e entre com o login `admin` e a senha de `INITIAL_ADMIN_PASSWORD`.
4. Deixe a janela preta aberta enquanto a loja estiver usando o sistema.

O sistema começa **vazio**. Cadastre os produtos, os clientes e, em Configurações, os dados da loja e um usuário para cada pessoa da equipe.

### No celular

A janela mostra o endereço, por exemplo `No celular (mesmo Wi-Fi): http://192.168.0.10:5173`. Abra esse endereço no navegador do celular e, se quiser um ícone, use "Adicionar à tela inicial".

- Na primeira vez, o Windows pergunta se o **Node.js** pode usar a rede. Permita em **redes privadas**.
- Se o endereço mudar de um dia para o outro, reserve um IP fixo para o computador no roteador.
- Funciona só dentro da loja. A conexão não é criptografada (HTTP): use um Wi-Fi com senha, não o aberto para clientes, e não abra a porta no roteador para a internet.

### Primeiros passos para quem usava caderno

Em **Clientes**, cadastre a pessoa, abra a ficha e use **Lançar valor na ficha** para trazer o saldo antigo sem mexer no estoque.

## O que há em cada parte

- **Painel:** vendas, recebido, total em fichas, gráficos, vencimentos e cobrança por WhatsApp.
- **Clientes:** ficha com histórico, abatimentos, parcelamento e PDF.
- **Vendas:** nova venda, edição, troca, devolução e cancelamento (com aviso do valor a devolver).
- **Produtos:** cadastro com foto, custo, margem e grade de cor e tamanho.
- **Gestão:** caixa (abertura, sangria, suprimento e fechamento), reservas, estoque, movimentações, compras, fornecedores, relatórios e agenda.
- **Configurações:** sua senha, usuários e permissões, dados da loja e mensagens.

Quem tem a tela de Gestão alterna para a tela de venda pelo ícone de carrinho no topo.

## Onde ficam os dados

No banco PostgreSQL: no Supabase quando o sistema está na internet (veja [docs/DEPLOY_RENDER_SUPABASE.md](docs/DEPLOY_RENDER_SUPABASE.md)) ou num contêiner Docker deste computador quando roda só na loja. Os celulares e o computador veem a mesma informação, atualizada a cada poucos segundos. **Nunca** rode `docker compose down -v`: isso apaga o banco.

## Backup

- Com o sistema aberto, uma cópia é feita ao iniciar e a cada 4 horas em `backups/` (as 90 mais recentes são mantidas).
- Copie essa pasta de tempos em tempos para um pendrive ou para a nuvem: se o computador quebrar, é ela que salva a loja. Os arquivos têm dados de clientes.
- `./scripts/backup-postgres.sh` faz uma cópia na hora (do banco local ou, com `BACKUP_DATABASE_URL` no `.env`, do Supabase).
- `./scripts/restore-test.sh backups/<arquivo>` restaura em um banco separado e mostra as contagens, sem tocar no banco real.

## Esqueceu a senha

- Vendedor: o administrador cria outra em Configurações → Usuários.
- Administrador: no `.env`, acrescente `RESET_ADMIN_PASSWORD=nova_senha`, reinicie, entre e apague a linha.

## Para quem for mexer no código

- Tela: React + TanStack Start (`src/`). `npm run dev` para desenvolver, `npm run lint`, `npm test`, `npm run build`.
- API: Java 17 + Spring Boot (`backend/`). `cd backend && ./mvnw test` usa banco em memória.
- A tela chama a API pelo próprio endereço (`/api`); no computador, a API e o banco escutam só nele. Na nuvem, a tela é um site estático (`npm run build:static`) que chama a API pelo endereço em `VITE_API_URL`.
- Publicar: `render.yaml` + [docs/DEPLOY_RENDER_SUPABASE.md](docs/DEPLOY_RENDER_SUPABASE.md). Pendente: migrações versionadas do banco (Flyway).
