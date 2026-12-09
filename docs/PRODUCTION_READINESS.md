# Checklist antes de usar na loja

O alvo é **um computador na loja e celulares no mesmo Wi-Fi**. Publicar na internet é outro projeto (ver o fim).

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

O volume Docker `caixa-central-mysql` é o banco. Não rode `docker compose down -v` e não renomeie o volume.

## Antes de publicar na internet

HTTPS, CORS restrito ao domínio real, limite de tentativas de login por endereço, migrações versionadas (Flyway), backup fora do servidor e revisão do que vai para os logs.
