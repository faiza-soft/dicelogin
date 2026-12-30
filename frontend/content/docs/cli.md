---
title: Command line (CLI)
description: Manage profiles, proxies and runs from a terminal or a shell script.
section: Automation
order: 8.5
---

`dicelogin` is a small command line for the [cloud API](/docs/api) and the [Local API](/docs/local-api). Use it in a terminal, a shell script, a cron job or CI. It needs Node.js 18 or newer and nothing else.

> **Not released yet.** The command line isn't on npm yet, so it can't be installed today. This page shows how it will work. Until then, use the [cloud API](/docs/api) or the [Local API](/docs/local-api).

## Sign in

```bash
dicelogin login
```

`login` asks for an API key: create one in **Account → API and webhooks** with the permissions you need. The key is checked, then saved in `~/.dicelogin/cli.json`, which only you can read. `dicelogin logout` forgets it.

In scripts and CI, set the key in an environment variable instead:

```bash
export DICELOGIN_KEY=dl_live_...
dicelogin profiles
```

## Profiles

A profile is named by its id or by its number, like `#12`.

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

`--browser` is `dicecore` (Chromium) or `dicefox` (Firefox); `--os` is `windows`, `mac`, `linux`, `android` or `ios`. Anything you leave out gets DiceLogin's defaults, like in the app. `--proxy` takes `type://user:pass@host:port`, `host:port` or `host:port:user:pass`; `--saved-proxy <id>` uses one from your proxy list.

## Open and close profiles

On **this computer** (the desktop app open, with **Settings → Local API** on):

```bash
dicelogin profiles start '#12' --local
# Started — DevTools: ws://127.0.0.1:9333/devtools/browser/...
dicelogin profiles stop '#12' --local
```

The address it prints is what Puppeteer, Playwright or Selenium connect to; see [Local API](/docs/local-api). The Local API has its own key in the app; give it with `--local-key` or `DICELOGIN_LOCAL_KEY` if it isn't the same as your cloud key.

On **another computer** that runs DiceLogin with *Allow remote control* on:

```bash
dicelogin devices                                    # connected computers
dicelogin profiles start '#12' --device <device id> --headless
dicelogin profiles stop '#12'
```

## Proxies, groups and automation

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

## Any other call

`dicelogin api` sends any request to the cloud API, or with `--local` to the Local API, and prints the JSON answer:

```bash
dicelogin api GET /templates
dicelogin api PATCH /profiles/<id> --data '{"remark":"checked"}'
dicelogin api POST /groups --data @group.json
```

The [API reference](/docs/api) lists every path.

## Options and exit codes

| Option | Environment variable | |
|---|---|---|
| `--json` | | Print JSON instead of a table |
| `--key` | `DICELOGIN_KEY` | Cloud API key |
| `--local-key` | `DICELOGIN_LOCAL_KEY` | Local API key, if different |
| `--api-url` | `DICELOGIN_API_URL` | Default `https://api.dicelogin.com/api/v1` |
| `--local-url` | `DICELOGIN_LOCAL_URL` | Default `http://127.0.0.1:17900/api/v1` |

The command ends with `0` when it worked, `1` when the API refused or couldn't be reached (the message says why), and `2` when the command itself was wrong. Each call counts toward your key's requests a minute, like any API call.
