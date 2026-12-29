---
title: Локальный API
description: Запускайте и останавливайте профили из своих скриптов с Puppeteer, Playwright или Selenium.
section: Автоматизация
order: 8
---

## Как включить

Десктопное приложение DiceLogin → **Настройки → Автоматизация → Локальный API**. По умолчанию он выключен. Когда он включён, он слушает `http://127.0.0.1:17900` (порт можно изменить), и обращаться к нему могут только программы на этом же компьютере.

Каждому запросу нужен API-ключ с этой страницы:

```http
Authorization: Bearer <API key>
```

DiceLogin должен быть открыт, а вход выполнен. Запросы выполняются в команде, выбранной сейчас в приложении, с вашей ролью и доступом к группам, и используют те же блокировки профилей, что и приложение (профиль, открытый на другом компьютере, отвечает `409`, если вы не отправите `"force": true`).

## Эндпоинты

| Метод | Путь | Тело / запрос | Возвращает |
|---|---|---|---|
| GET | `/api/v1/status` | — | `version`, `signedIn` |
| GET | `/api/v1/profiles` | `?group=<name or id>&q=<text>` | `profile_id`, `name`, `browser`, `os`, `group`, `tags`, `proxy`, `running_here`, `open_on` |
| POST | `/api/v1/browser/start` | `{ "profile_id": "...", "force": false, "headless": false, "pin": "1234" }` | `ws_endpoint`, `debug_port`, `protocol` (`cdp` для DiceCore, `webDriverBiDi` для DiceFox); `already_open: true`, если API уже запустил его |
| POST | `/api/v1/browser/stop` | `{ "profile_id": "..." }` | `stopped` |
| GET | `/api/v1/browser/status` | `?profile_id=...` | `running`, `ws_endpoint`, `protocol` |

**Создание, изменение и удаление** — передаются в DiceLogin от вашего аккаунта, поэтому действуют ваша роль в команде и лимиты тарифа. Тела запросов такие же, как в [облачном API](/docs/api).

| Метод | Путь |
|---|---|
| POST | `/api/v1/profiles` |
| GET, PATCH, DELETE | `/api/v1/profiles/{id}` |
| GET | `/api/v1/profiles/{id}/activity` |
| GET, POST | `/api/v1/groups` |
| PATCH, DELETE | `/api/v1/groups/{id}` |
| GET, POST | `/api/v1/proxies` |
| PATCH | `/api/v1/proxies/{id}` |
| POST | `/api/v1/proxies/bulk-delete` |

**Headless:** `"headless": true` открывает профиль без окна. Его user-agent, прокси, часовой пояс и другие настройки такие же, как с окном. Профиль без окна отображается в приложении как *Запущен (headless)*.

Ответы имеют вид `{ "success": true, "data": ... }` или `{ "success": false, "error": { "code", "message" } }`.

| Статус | Код | Значение |
|---|---|---|
| 401 | `UNAUTHORIZED` | API-ключ отсутствует или неверен |
| 403 | `FORBIDDEN` | вызов с веб-страницы или с хостом, отличным от 127.0.0.1 / localhost |
| 409 | `OPEN_ON_ANOTHER_COMPUTER` | кто-то уже открыл этот профиль; повторите с `"force": true`, чтобы забрать его |
| 409 | `OPEN_WITHOUT_AUTOMATION` | профиль открыт вручную в DiceLogin; сначала остановите его |
| 423 | `PIN_REQUIRED` | у профиля есть PIN; отправьте его как `"pin": "1234"` в запросе запуска |
| 403 | `WRONG_PIN` | PIN неверен |
| 429 | `PIN_LOCKED` | 5 неверных PIN; подождите 15 минут |
| 422 | `LAUNCH_FAILED` | браузер не удалось запустить (например, прокси не работает) |
| 503 | `APP_NOT_READY` | DiceLogin не открыт или вход не выполнен |

## Запуск профиля

Запуск профиля даёт вам `ws_endpoint` (и `debug_port`) для подключения скрипта:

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

## Управление из скрипта

Подключайтесь к уже запущенному профилю — не запускайте новый браузер. Его cookie, входы, прокси и отпечаток уже на месте.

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

## Остановка профиля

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

## Профили DiceFox (Firefox)

DiceFox управляется через **WebDriver BiDi**: `protocol` равен `webDriverBiDi`, а `ws_endpoint` выглядит как `ws://127.0.0.1:PORT/session`.

```js [Puppeteer]
import puppeteer from "puppeteer-core";

const browser = await puppeteer.connect({ browserWSEndpoint: data.ws_endpoint, protocol: "webDriverBiDi" });
```

Selenium 4 может использовать тот же эндпоинт через поддержку BiDi. Playwright не умеет управлять DiceFox: он работает только со своим пропатченным Firefox. С Playwright используйте профили DiceCore.

## Ограничения

- Порт автоматизации, который открывает браузер, привязан к 127.0.0.1 и существует только пока этот профиль запущен.
- Чтобы открывать профили с другой машины, используйте [облачный API](/docs/api) с включённым удалённым управлением. Скрипты, управляющие браузером, всё равно выполняются на этом компьютере.
