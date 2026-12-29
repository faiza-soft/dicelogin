---
title: API local
description: Inicie e pare perfis a partir dos seus próprios scripts com Puppeteer, Playwright ou Selenium.
section: Automação
order: 8
---

## Como ativar

App DiceLogin para desktop → **Configurações → Automação → API local**. Vem desativada. Quando ativada, ela escuta em `http://127.0.0.1:17900` (a porta pode ser alterada) e só programas no mesmo computador conseguem acessá-la.

Toda requisição precisa da chave de API dessa página:

```http
Authorization: Bearer <API key>
```

O DiceLogin precisa estar aberto e com login feito. As requisições rodam na equipe selecionada no app, com o seu papel e acesso a grupos, e usam os mesmos bloqueios de perfil que o app (um perfil aberto em outro computador responde `409`, a menos que você envie `"force": true`).

## Endpoints

| Método | Caminho | Corpo / query | Retorna |
|---|---|---|---|
| GET | `/api/v1/status` | — | `version`, `signedIn` |
| GET | `/api/v1/profiles` | `?group=<name or id>&q=<text>` | `profile_id`, `name`, `browser`, `os`, `group`, `tags`, `proxy`, `running_here`, `open_on` |
| POST | `/api/v1/browser/start` | `{ "profile_id": "...", "force": false, "headless": false, "pin": "1234" }` | `ws_endpoint`, `debug_port`, `protocol` (`cdp` para DiceCore, `webDriverBiDi` para DiceFox); `already_open: true` se a API já o tinha iniciado |
| POST | `/api/v1/browser/stop` | `{ "profile_id": "..." }` | `stopped` |
| GET | `/api/v1/browser/status` | `?profile_id=...` | `running`, `ws_endpoint`, `protocol` |

**Criar, alterar e excluir** — repassados ao DiceLogin com a sua conta, então valem o seu papel na equipe e os limites do plano. Os corpos são os mesmos da [API na nuvem](/docs/api).

| Método | Caminho |
|---|---|
| POST | `/api/v1/profiles` |
| GET, PATCH, DELETE | `/api/v1/profiles/{id}` |
| GET | `/api/v1/profiles/{id}/activity` |
| GET, POST | `/api/v1/groups` |
| PATCH, DELETE | `/api/v1/groups/{id}` |
| GET, POST | `/api/v1/proxies` |
| PATCH | `/api/v1/proxies/{id}` |
| POST | `/api/v1/proxies/bulk-delete` |

**Headless:** `"headless": true` abre o perfil sem janela. O user-agent, o proxy, o fuso horário e as outras configurações são os mesmos que com janela. Um perfil headless aparece como *Em execução (headless)* no app.

As respostas são `{ "success": true, "data": ... }` ou `{ "success": false, "error": { "code", "message" } }`.

| Status | Código | Significado |
|---|---|---|
| 401 | `UNAUTHORIZED` | chave de API ausente ou errada |
| 403 | `FORBIDDEN` | chamada de uma página web, ou com um host diferente de 127.0.0.1 / localhost |
| 409 | `OPEN_ON_ANOTHER_COMPUTER` | alguém está com este perfil aberto; tente de novo com `"force": true` para assumi-lo |
| 409 | `OPEN_WITHOUT_AUTOMATION` | o perfil foi aberto manualmente no DiceLogin; pare-o antes |
| 423 | `PIN_REQUIRED` | o perfil tem PIN; envie-o como `"pin": "1234"` na requisição de início |
| 403 | `WRONG_PIN` | o PIN está errado |
| 429 | `PIN_LOCKED` | 5 PINs errados; espere 15 minutos |
| 422 | `LAUNCH_FAILED` | o navegador não pôde iniciar (por exemplo, o proxy está fora do ar) |
| 503 | `APP_NOT_READY` | o DiceLogin não está aberto ou sem login |

## Iniciar um perfil

Iniciar um perfil devolve `ws_endpoint` (e `debug_port`) para o seu script se conectar:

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

## Controle com o seu script

Conecte-se ao perfil que já está rodando — não abra um navegador novo. Os cookies, logins, proxy e impressão digital dele já estão no lugar.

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

## Parar um perfil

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

## Perfis DiceFox (Firefox)

O DiceFox é controlado com **WebDriver BiDi**: `protocol` é `webDriverBiDi` e `ws_endpoint` tem a forma `ws://127.0.0.1:PORT/session`.

```js [Puppeteer]
import puppeteer from "puppeteer-core";

const browser = await puppeteer.connect({ browserWSEndpoint: data.ws_endpoint, protocol: "webDriverBiDi" });
```

O Selenium 4 pode usar o mesmo endpoint com o seu suporte a BiDi. O Playwright não controla o DiceFox: ele só funciona com o próprio Firefox modificado. Use perfis DiceCore com o Playwright.

## Limites

- A porta de automação que o navegador abre fica presa a 127.0.0.1 e só existe enquanto aquele perfil está rodando.
- Para abrir perfis de outra máquina, use a [API na nuvem](/docs/api) com o controle remoto ativado. Os scripts que controlam o navegador continuam rodando neste computador.
