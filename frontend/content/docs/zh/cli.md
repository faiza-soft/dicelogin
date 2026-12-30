---
title: 命令行（CLI）
description: 在终端或 shell 脚本中管理配置文件、代理和运行。
section: 自动化
order: 8.5
---

`dicelogin` 是一个面向[云端 API](/docs/api) 和[本地 API](/docs/local-api) 的小型命令行工具。可在终端、shell 脚本、cron 任务或 CI 中使用。它只需要 Node.js 18 或更新版本。

> **尚未发布。** 命令行工具还没有发布到 npm，因此目前无法安装。本页介绍它将如何使用。在此之前，请使用[云端 API](/docs/api) 或[本地 API](/docs/local-api)。

## 登录

```bash
dicelogin login
```

`login` 会要求输入 API 密钥：在**账号 → API 和 Webhook** 中创建一个具有所需权限的密钥。密钥经过检查后保存在 `~/.dicelogin/cli.json` 中，只有你能读取。`dicelogin logout` 会删除它。

在脚本和 CI 中，改为在环境变量中设置密钥：

```bash
export DICELOGIN_KEY=dl_live_...
dicelogin profiles
```

## 配置文件

配置文件用 id 或编号指定，例如 `#12`。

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

`--browser` 为 `dicecore`（Chromium）或 `dicefox`（Firefox）；`--os` 为 `windows`、`mac`、`linux`、`android` 或 `ios`。未指定的内容都使用 DiceLogin 的默认值，与应用中一样。`--proxy` 接受 `type://user:pass@host:port`、`host:port` 或 `host:port:user:pass`；`--saved-proxy <id>` 使用你代理列表中的一个。

## 打开和关闭配置文件

在**这台电脑**上（桌面应用已打开，且**设置 → 本地 API** 已开启）：

```bash
dicelogin profiles start '#12' --local
# Started — DevTools: ws://127.0.0.1:9333/devtools/browser/...
dicelogin profiles stop '#12' --local
```

它输出的地址就是 Puppeteer、Playwright 或 Selenium 要连接的地址；见[本地 API](/docs/local-api)。本地 API 在应用中有自己的密钥；如果它与云端密钥不同，请用 `--local-key` 或 `DICELOGIN_LOCAL_KEY` 提供。

在**另一台**运行 DiceLogin 且开启了*允许远程控制*的电脑上：

```bash
dicelogin devices                                    # connected computers
dicelogin profiles start '#12' --device <device id> --headless
dicelogin profiles stop '#12'
```

## 代理、分组和自动化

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

## 其他任何调用

`dicelogin api` 可向云端 API 发送任何请求，加上 `--local` 则发送到本地 API，并输出 JSON 响应：

```bash
dicelogin api GET /templates
dicelogin api PATCH /profiles/<id> --data '{"remark":"checked"}'
dicelogin api POST /groups --data @group.json
```

[API 参考](/docs/api)列出了所有路径。

## 选项和退出码

| 选项 | 环境变量 | |
|---|---|---|
| `--json` | | 输出 JSON 而不是表格 |
| `--key` | `DICELOGIN_KEY` | 云端 API 密钥 |
| `--local-key` | `DICELOGIN_LOCAL_KEY` | 本地 API 密钥（如果不同） |
| `--api-url` | `DICELOGIN_API_URL` | 默认 `https://api.dicelogin.com/api/v1` |
| `--local-url` | `DICELOGIN_LOCAL_URL` | 默认 `http://127.0.0.1:17900/api/v1` |

命令成功时以 `0` 结束，API 拒绝或无法连接时以 `1` 结束（消息会说明原因），命令本身有误时以 `2` 结束。与任何 API 调用一样，每次调用都计入你密钥的每分钟请求数。
