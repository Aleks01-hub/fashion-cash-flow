# Checklist antes de usar na loja

Há dois jeitos de rodar: **um computador na loja com celulares no mesmo Wi-Fi** (este checklist) ou **na internet com Supabase + Render** (veja [DEPLOY_RENDER_SUPABASE.md](DEPLOY_RENDER_SUPABASE.md)).

## Coberto por testes automáticos (H2)

Venda e estoque, estoque insuficiente sem venda parcial, duas vendas da última unidade ao mesmo tempo, edição, cancelamento, trocas, ficha, caixa, compras, reservas, agenda, usuários e permissões, acesso pela rede local.

## Conferir no computador da loja

- [ ] `.env` com senhas próprias e `iniciar.cmd` abrindo até "Sistema pronto".
- [ ] Um celular no Wi-Fi da loja abre o endereço mostrado e faz login.
- [ ] Cadastrar um produto com foto, vender, abater uma ficha e fechar o caixa; conferir os valores na mão.
- [ ] Reiniciar o computador e confirmar que tudo continua lá.
- [ ] Rodar `./scripts/restore-test.sh backups/<arquivo>` e comparar as contagens.
- [ ] Definir para onde a pasta `backups/` é copiada (pendrive ou nuvem).

## Não apague os dados

No uso local, o volume Docker `caixa-central-postgres` é o banco. Não rode `docker compose down -v` e não renomeie o volume.

## Antes de publicar na internet

O Render já dá HTTPS, `APP_ALLOWED_ORIGINS` restringe a tela que pode chamar a API e o login bloqueia por 5 minutos após 5 erros. Falta: migrações versionadas (Flyway) e revisão do que vai para os logs. O backup do Supabase gratuito é manual (`scripts/backup-postgres.sh`).
