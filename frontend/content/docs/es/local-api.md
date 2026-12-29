---
title: API local
description: Inicia y detén perfiles desde tus propios scripts con Puppeteer, Playwright o Selenium.
section: Automatización
order: 8
---

## Cómo activarla

App de escritorio DiceLogin → **Ajustes → Automatización → API local**. Viene desactivada. Cuando está activada, escucha en `http://127.0.0.1:17900` (el puerto se puede cambiar) y solo los programas del mismo ordenador pueden llegar a ella.

Cada solicitud necesita la clave de API de esa página:

```http
Authorization: Bearer <API key>
```

DiceLogin debe estar abierto y con la sesión iniciada. Las solicitudes se ejecutan en el equipo seleccionado en la app, con tu rol y tu acceso a grupos, y usan los mismos bloqueos de perfil que la app (un perfil abierto en otro ordenador responde `409` salvo que envíes `"force": true`).

## Endpoints

| Método | Ruta | Cuerpo / query | Devuelve |
|---|---|---|---|
| GET | `/api/v1/status` | — | `version`, `signedIn` |
| GET | `/api/v1/profiles` | `?group=<name or id>&q=<text>` | `profile_id`, `name`, `browser`, `os`, `group`, `tags`, `proxy`, `running_here`, `open_on` |
| POST | `/api/v1/browser/start` | `{ "profile_id": "...", "force": false, "headless": false, "pin": "1234" }` | `ws_endpoint`, `debug_port`, `protocol` (`cdp` para DiceCore, `webDriverBiDi` para DiceFox); `already_open: true` si la API ya lo había iniciado |
| POST | `/api/v1/browser/stop` | `{ "profile_id": "..." }` | `stopped` |
| GET | `/api/v1/browser/status` | `?profile_id=...` | `running`, `ws_endpoint`, `protocol` |

**Crear, cambiar y eliminar**: se pasan a DiceLogin con tu cuenta, así que se aplican tu rol en el equipo y los límites del plan. Los cuerpos son los mismos que en la [API en la nube](/docs/api).

| Método | Ruta |
|---|---|
| POST | `/api/v1/profiles` |
| GET, PATCH, DELETE | `/api/v1/profiles/{id}` |
| GET | `/api/v1/profiles/{id}/activity` |
| GET, POST | `/api/v1/groups` |
| PATCH, DELETE | `/api/v1/groups/{id}` |
| GET, POST | `/api/v1/proxies` |
| PATCH | `/api/v1/proxies/{id}` |
| POST | `/api/v1/proxies/bulk-delete` |

**Headless:** `"headless": true` abre el perfil sin ventana. Su user-agent, proxy, zona horaria y demás ajustes son los mismos que con ventana. Un perfil headless aparece como *En ejecución (headless)* en la app.

Las respuestas son `{ "success": true, "data": ... }` o `{ "success": false, "error": { "code", "message" } }`.

| Estado | Código | Significado |
|---|---|---|
| 401 | `UNAUTHORIZED` | falta la clave de API o es incorrecta |
| 403 | `FORBIDDEN` | llamada desde una página web, o con un host distinto de 127.0.0.1 / localhost |
| 409 | `OPEN_ON_ANOTHER_COMPUTER` | alguien tiene abierto este perfil; reintenta con `"force": true` para tomarlo |
| 409 | `OPEN_WITHOUT_AUTOMATION` | el perfil se abrió a mano en DiceLogin; detenlo primero |
| 423 | `PIN_REQUIRED` | el perfil tiene PIN; envíalo como `"pin": "1234"` en la solicitud de inicio |
| 403 | `WRONG_PIN` | el PIN no es correcto |
| 429 | `PIN_LOCKED` | 5 PIN incorrectos; espera 15 minutos |
| 422 | `LAUNCH_FAILED` | el navegador no pudo iniciarse (por ejemplo, el proxy no funciona) |
| 503 | `APP_NOT_READY` | DiceLogin no está abierto o no tiene la sesión iniciada |

## Iniciar un perfil

Al iniciar un perfil obtienes `ws_endpoint` (y `debug_port`) para conectar tu script:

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

## Contrólalo con tu script

Conéctate al perfil que ya está en marcha; no abras un navegador nuevo. Sus cookies, sesiones, proxy y huella ya están en su sitio.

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

## Detener un perfil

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

## Perfiles DiceFox (Firefox)

DiceFox se controla con **WebDriver BiDi**: `protocol` es `webDriverBiDi` y `ws_endpoint` tiene la forma `ws://127.0.0.1:PORT/session`.

```js [Puppeteer]
import puppeteer from "puppeteer-core";

const browser = await puppeteer.connect({ browserWSEndpoint: data.ws_endpoint, protocol: "webDriverBiDi" });
```

Selenium 4 puede usar el mismo endpoint con su soporte de BiDi. Playwright no puede controlar DiceFox: solo funciona con su propio Firefox parcheado. Usa perfiles DiceCore con Playwright.

## Límites

- El puerto de automatización que abre el navegador está ligado a 127.0.0.1 y solo existe mientras ese perfil está en marcha.
- Para abrir perfiles desde otra máquina, usa la [API en la nube](/docs/api) con el control remoto activado. Los scripts que controlan el navegador siguen ejecutándose en este ordenador.
