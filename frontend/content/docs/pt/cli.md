---
title: Linha de comando (CLI)
description: Gerencie perfis, proxies e execuções a partir de um terminal ou de um shell script.
section: Automação
order: 8.5
---

`dicelogin` é uma pequena linha de comando para a [API na nuvem](/docs/api) e a [API local](/docs/local-api). Use-a num terminal, num shell script, num cron job ou no CI. Ela precisa do Node.js 18 ou mais novo e de nada mais.

> **Ainda não lançada.** A linha de comando ainda não está no npm, então hoje não é possível instalá-la. Esta página mostra como ela vai funcionar. Até lá, use a [API na nuvem](/docs/api) ou a [API local](/docs/local-api).

## Entrar

```bash
dicelogin login
```

`login` pede uma chave de API: crie uma em **Conta → API e webhooks** com as permissões de que você precisa. A chave é verificada e salva em `~/.dicelogin/cli.json`, que só você pode ler. `dicelogin logout` a esquece.

Em scripts e no CI, defina a chave numa variável de ambiente:

```bash
export DICELOGIN_KEY=dl_live_...
dicelogin profiles
```

## Perfis

Um perfil é indicado pelo id ou pelo número, como `#12`.

```bash
dicelogin profiles                                   # all profiles
dicelogin profiles --tag shop --group "Shops"        # some of them
dicelogin profiles --search mail --json              # JSON for scripts

dicelogin profiles create --name "Shop 1" --os mac --browser dicefox \
  --proxy socks5://user:pass@203.0.113.10:1080 --tag shop

dicelogin profiles bulk-create --count 50 --name "Shop {n}" --proxies proxies.txt --tag shop

dicelogin profiles get '#12'                         # with its secrets (--pin 1234 if it has a PIN)
dicelogin profiles delete '#12' '#13'                # to the trash
dicelogin profiles restore <id>
```

`--browser` é `dicecore` (Chromium) ou `dicefox` (Firefox); `--os` é `windows`, `mac`, `linux`, `android` ou `ios`. O que você deixar de fora recebe os padrões do DiceLogin, como no app. `--proxy` aceita `type://user:pass@host:port`, `host:port` ou `host:port:user:pass`; `--saved-proxy <id>` usa um da sua lista de proxies.

## Abrir e fechar perfis

**Neste computador** (app para desktop aberto, com **Configurações → API local** ativada):

```bash
dicelogin profiles start '#12' --local
# Started — DevTools: ws://127.0.0.1:9333/devtools/browser/...
dicelogin profiles stop '#12' --local
```

O endereço que ele imprime é onde Puppeteer, Playwright ou Selenium se conectam; veja a [API local](/docs/local-api). A API local tem a própria chave no app; passe-a com `--local-key` ou `DICELOGIN_LOCAL_KEY` se não for a mesma da sua chave da nuvem.

Em **outro computador** que roda o DiceLogin com *Permitir controle remoto* ativado:

```bash
dicelogin devices                                    # connected computers
dicelogin profiles start '#12' --device <device id> --headless
dicelogin profiles stop '#12'
```

## Proxies, grupos e automação

```bash
dicelogin proxies                                    # saved proxies with their last check
dicelogin proxies import proxies.txt --type socks5   # one per line; --dry-run to only count
cat list.txt | dicelogin proxies import -
dicelogin proxies check                              # check all (exit IP, country, latency)

dicelogin groups
dicelogin groups create "Shops"

dicelogin flows
dicelogin runs start --kind flow --flow <flow id> --profiles '#1,#2,#3'
dicelogin runs start --kind cookies --sites google.com,youtube.com --profiles '#4'
dicelogin runs                                       # progress of recent runs
dicelogin runs get <run id>
dicelogin usage --days 30
```

## Qualquer outra chamada

`dicelogin api` envia qualquer requisição para a API na nuvem, ou com `--local` para a API local, e imprime a resposta em JSON:

```bash
dicelogin api GET /templates
dicelogin api PATCH /profiles/<id> --data '{"remark":"checked"}'
dicelogin api POST /groups --data @group.json
```

A [referência da API](/docs/api) lista todos os caminhos.

## Opções e códigos de saída

| Opção | Variável de ambiente | |
|---|---|---|
| `--json` | | Imprime JSON em vez de uma tabela |
| `--key` | `DICELOGIN_KEY` | Chave da API na nuvem |
| `--local-key` | `DICELOGIN_LOCAL_KEY` | Chave da API local, se for diferente |
| `--api-url` | `DICELOGIN_API_URL` | Padrão `https://api.dicelogin.com/api/v1` |
| `--local-url` | `DICELOGIN_LOCAL_URL` | Padrão `http://127.0.0.1:17900/api/v1` |

O comando termina com `0` quando funcionou, `1` quando a API recusou ou não pôde ser alcançada (a mensagem diz por quê) e `2` quando o próprio comando estava errado. Cada chamada conta para as requisições por minuto da sua chave, como qualquer chamada à API.
