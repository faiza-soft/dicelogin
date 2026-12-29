---
title: 本地 API
description: 用 Puppeteer、Playwright 或 Selenium 从你自己的脚本启动和停止配置文件。
section: 自动化
order: 8
---

## 开启

DiceLogin 桌面应用 → **设置 → 自动化 → 本地 API**。默认关闭。开启后它监听 `http://127.0.0.1:17900`（端口可更改），只有同一台电脑上的程序能访问它。

每个请求都需要该页面上的 API 密钥：

```http
Authorization: Bearer <API key>
```

DiceLogin 必须已打开并登录。请求在应用当前选中的团队中运行，使用你的角色和分组权限，并与应用使用相同的配置文件锁（在另一台电脑上打开的配置文件会返回 `409`，除非你发送 `"force": true`）。

## 接口

| 方法 | 路径 | 请求体 / 查询 | 返回 |
|---|---|---|---|
| GET | `/api/v1/status` | — | `version`、`signedIn` |
| GET | `/api/v1/profiles` | `?group=<name or id>&q=<text>` | `profile_id`、`name`、`browser`、`os`、`group`、`tags`、`proxy`、`running_here`、`open_on` |
| POST | `/api/v1/browser/start` | `{ "profile_id": "...", "force": false, "headless": false, "pin": "1234" }` | `ws_endpoint`、`debug_port`、`protocol`（DiceCore 为 `cdp`，DiceFox 为 `webDriverBiDi`）；如果 API 已启动过它，则为 `already_open: true` |
| POST | `/api/v1/browser/stop` | `{ "profile_id": "..." }` | `stopped` |
| GET | `/api/v1/browser/status` | `?profile_id=...` | `running`、`ws_endpoint`、`protocol` |

**创建、修改和删除**——以你的账号转交给 DiceLogin，因此你在团队中的角色和套餐限制都适用。请求体与[云端 API](/docs/api) 相同。

| 方法 | 路径 |
|---|---|
| POST | `/api/v1/profiles` |
| GET, PATCH, DELETE | `/api/v1/profiles/{id}` |
| GET | `/api/v1/profiles/{id}/activity` |
| GET, POST | `/api/v1/groups` |
| PATCH, DELETE | `/api/v1/groups/{id}` |
| GET, POST | `/api/v1/proxies` |
| PATCH | `/api/v1/proxies/{id}` |
| POST | `/api/v1/proxies/bulk-delete` |

**无头模式：**`"headless": true` 会在没有窗口的情况下打开配置文件。它的 user-agent、代理、时区和其他设置与有窗口时相同。无头配置文件在应用中显示为*运行中（无头）*。

响应为 `{ "success": true, "data": ... }` 或 `{ "success": false, "error": { "code", "message" } }`。

| 状态 | 代码 | 含义 |
|---|---|---|
| 401 | `UNAUTHORIZED` | 缺少 API 密钥或密钥错误 |
| 403 | `FORBIDDEN` | 从网页调用，或使用了 127.0.0.1 / localhost 以外的主机 |
| 409 | `OPEN_ON_ANOTHER_COMPUTER` | 有人打开了此配置文件；用 `"force": true` 重试以接管 |
| 409 | `OPEN_WITHOUT_AUTOMATION` | 配置文件是在 DiceLogin 中手动打开的；请先停止它 |
| 423 | `PIN_REQUIRED` | 配置文件设有 PIN 码；在启动请求中以 `"pin": "1234"` 发送 |
| 403 | `WRONG_PIN` | PIN 码不正确 |
| 429 | `PIN_LOCKED` | 5 次 PIN 码错误；请等待 15 分钟 |
| 422 | `LAUNCH_FAILED` | 浏览器无法启动（例如代理不可用） |
| 503 | `APP_NOT_READY` | DiceLogin 未打开或未登录 |

## 启动配置文件

启动配置文件会返回 `ws_endpoint`（以及 `debug_port`），供你的脚本连接：

::: code-group

```bash [cURL]
curl -X POST http://127.0.0.1:17900/api/v1/browser/start \
  -H "Authorization: Bearer $DICELOGIN_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "profile_id": "PROFILE_ID" }'
```

```js [Node.js]
const api = "http://127.0.0.1:17900/api/v1";
const headers = { Authorization: `Bearer ${process.env.DICELOGIN_KEY}`, "Content-Type": "application/json" };

const res = await fetch(`${api}/browser/start`, {
  method: "POST",
  headers,
  body: JSON.stringify({ profile_id: "PROFILE_ID" }),
});
const { data } = await res.json();
console.log(data.ws_endpoint, data.debug_port);
```

```python [Python]
import os, requests

API = "http://127.0.0.1:17900/api/v1"
H = {"Authorization": f"Bearer {os.environ['DICELOGIN_KEY']}"}

r = requests.post(f"{API}/browser/start", headers=H, json={"profile_id": "PROFILE_ID"})
r.raise_for_status()
data = r.json()["data"]
print(data["ws_endpoint"], data["debug_port"])
```

:::

## 用脚本控制

连接到已经在运行的配置文件——不要启动新浏览器。它的 Cookie、登录状态、代理和指纹都已就绪。

::: code-group

```js [Puppeteer]
import puppeteer from "puppeteer-core";

const browser = await puppeteer.connect({ browserWSEndpoint: data.ws_endpoint, defaultViewport: null });
const page = await browser.newPage();
await page.goto("https://example.com");

await browser.disconnect(); // the profile keeps running
```

```js [Playwright]
import { chromium } from "playwright";

const browser = await chromium.connectOverCDP(data.ws_endpoint);
const context = browser.contexts()[0]; // the profile's own cookies and storage
const page = await context.newPage();
await page.goto("https://example.com");
```

```python [Playwright (Python)]
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.connect_over_cdp(data["ws_endpoint"])
    context = browser.contexts[0]  # the profile's own cookies and storage
    page = context.new_page()
    page.goto("https://example.com")
```

```python [Selenium]
from selenium import webdriver

options = webdriver.ChromeOptions()
options.add_experimental_option("debuggerAddress", f"127.0.0.1:{data['debug_port']}")
driver = webdriver.Chrome(options=options)
driver.get("https://example.com")
```

:::

## 停止配置文件

::: code-group

```bash [cURL]
curl -X POST http://127.0.0.1:17900/api/v1/browser/stop \
  -H "Authorization: Bearer $DICELOGIN_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "profile_id": "PROFILE_ID" }'
```

```js [Node.js]
await fetch(`${api}/browser/stop`, {
  method: "POST",
  headers,
  body: JSON.stringify({ profile_id: "PROFILE_ID" }),
});
```

```python [Python]
requests.post(f"{API}/browser/stop", headers=H, json={"profile_id": "PROFILE_ID"})
```

:::

## DiceFox（Firefox）配置文件

DiceFox 通过 **WebDriver BiDi** 控制：`protocol` 为 `webDriverBiDi`，`ws_endpoint` 形如 `ws://127.0.0.1:PORT/session`。

```js [Puppeteer]
import puppeteer from "puppeteer-core";

const browser = await puppeteer.connect({ browserWSEndpoint: data.ws_endpoint, protocol: "webDriverBiDi" });
```

Selenium 4 可以通过其 BiDi 支持使用同一个接口。Playwright 无法控制 DiceFox：它只能配合自己打过补丁的 Firefox 使用。请在 Playwright 中使用 DiceCore 配置文件。

## 限制

- 浏览器打开的自动化端口绑定在 127.0.0.1 上，只在该配置文件运行期间存在。
- 要从另一台机器打开配置文件，请在开启远程控制后使用[云端 API](/docs/api)。控制浏览器的脚本仍在这台电脑上运行。
