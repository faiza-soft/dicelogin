---
title: Командная строка (CLI)
description: Управляйте профилями, прокси и запусками из терминала или shell-скрипта.
section: Автоматизация
order: 8.5
---

`dicelogin` — небольшая командная строка для [облачного API](/docs/api) и [локального API](/docs/local-api). Используйте её в терминале, shell-скрипте, задаче cron или CI. Ей нужен Node.js 18 или новее, и больше ничего.

> **Ещё не выпущена.** Командной строки пока нет в npm, поэтому установить её сейчас нельзя. На этой странице показано, как она будет работать. А пока используйте [облачный API](/docs/api) или [локальный API](/docs/local-api).

## Вход

```bash
dicelogin login
```

`login` запрашивает API-ключ: создайте его в **Аккаунт → API и вебхуки** с нужными правами. Ключ проверяется и сохраняется в `~/.dicelogin/cli.json`, который можете читать только вы. `dicelogin logout` забывает его.

В скриптах и CI лучше задать ключ в переменной окружения:

```bash
export DICELOGIN_KEY=dl_live_...
dicelogin profiles
```

## Профили

Профиль указывается по id или по номеру, например `#12`.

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

`--browser` — это `dicecore` (Chromium) или `dicefox` (Firefox); `--os` — `windows`, `mac`, `linux`, `android` или `ios`. Всё, что вы не укажете, получает значения DiceLogin по умолчанию, как в приложении. `--proxy` принимает `type://user:pass@host:port`, `host:port` или `host:port:user:pass`; `--saved-proxy <id>` берёт прокси из вашего списка.

## Открытие и закрытие профилей

На **этом компьютере** (десктопное приложение открыто, **Настройки → Локальный API** включён):

```bash
dicelogin profiles start '#12' --local
# Started — DevTools: ws://127.0.0.1:9333/devtools/browser/...
dicelogin profiles stop '#12' --local
```

Выведенный адрес — то, к чему подключаются Puppeteer, Playwright или Selenium; см. [Локальный API](/docs/local-api). У локального API в приложении свой ключ; передайте его через `--local-key` или `DICELOGIN_LOCAL_KEY`, если он отличается от облачного.

На **другом компьютере**, где запущен DiceLogin с включённым *Разрешить удалённое управление*:

```bash
dicelogin devices                                    # connected computers
dicelogin profiles start '#12' --device <device id> --headless
dicelogin profiles stop '#12'
```

## Прокси, группы и автоматизация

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

## Любой другой вызов

`dicelogin api` отправляет любой запрос в облачный API, а с `--local` — в локальный API, и выводит ответ в JSON:

```bash
dicelogin api GET /templates
dicelogin api PATCH /profiles/<id> --data '{"remark":"checked"}'
dicelogin api POST /groups --data @group.json
```

В [справочнике API](/docs/api) перечислены все пути.

## Параметры и коды выхода

| Параметр | Переменная окружения | |
|---|---|---|
| `--json` | | Выводить JSON вместо таблицы |
| `--key` | `DICELOGIN_KEY` | Ключ облачного API |
| `--local-key` | `DICELOGIN_LOCAL_KEY` | Ключ локального API, если он другой |
| `--api-url` | `DICELOGIN_API_URL` | По умолчанию `https://api.dicelogin.com/api/v1` |
| `--local-url` | `DICELOGIN_LOCAL_URL` | По умолчанию `http://127.0.0.1:17900/api/v1` |

Команда завершается с `0`, если всё получилось, с `1`, если API отказал или недоступен (сообщение объясняет причину), и с `2`, если неверна сама команда. Каждый вызов учитывается в лимите запросов в минуту для вашего ключа, как любой вызов API.
