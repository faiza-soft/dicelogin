---
title: API en la nube y webhooks
description: Gestiona perfiles desde tus propios servidores, ábrelos en tus ordenadores y recibe avisos cuando pasen cosas.
section: Automatización
order: 9
---

La API en la nube es para programas que se ejecutan en cualquier parte: tu servidor, una tarea programada, un flujo de n8n o Zapier. Con ella puedes crear y cambiar perfiles, proxies y grupos, leer el uso, y abrir o cerrar perfiles en ordenadores que ejecutan DiceLogin.

La [API local](/docs/local-api) solo funciona en el ordenador donde DiceLogin está abierto, y es la que usas para controlar el propio navegador (Puppeteer, Playwright, Selenium).

La API está en todos los planes, también en el Free. Los planes mayores pueden hacer más solicitudes por minuto.

## Inicio rápido

1. Crea una clave en **Cuenta → API y webhooks** con los permisos `profiles:read` y `profiles:write`.
2. Crea 50 perfiles, cada uno con su propia huella y un proxy de tu lista:

::: code-group

```bash [cURL]
curl https://api.dicelogin.com/api/v1/profiles/bulk-create \
  -H "Authorization: Bearer $DICELOGIN_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "count": 50,
    "namePattern": "Shop {n}",
    "settings": { "tags": ["shop"] },
    "proxies": { "mode": "list", "list": "203.0.113.10:1080:user:pass\n203.0.113.11:1080:user:pass" }
  }'
```

```js [Node.js]
const res = await fetch("https://api.dicelogin.com/api/v1/profiles/bulk-create", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.DICELOGIN_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    count: 50,
    namePattern: "Shop {n}",
    settings: { tags: ["shop"] },
    proxies: { mode: "list", list: "203.0.113.10:1080:user:pass\n203.0.113.11:1080:user:pass" },
  }),
});
const { created, failed } = await res.json();
for (const p of created) console.log(p.id, p.name);
```

```python [Python]
import os, requests

r = requests.post(
    "https://api.dicelogin.com/api/v1/profiles/bulk-create",
    headers={"Authorization": f"Bearer {os.environ['DICELOGIN_KEY']}"},
    json={
        "count": 50,
        "namePattern": "Shop {n}",
        "settings": {"tags": ["shop"]},
        "proxies": {"mode": "list", "list": "203.0.113.10:1080:user:pass\n203.0.113.11:1080:user:pass"},
    },
)
r.raise_for_status()
for p in r.json()["created"]:
    print(p["id"], p["name"])
```

```php [PHP]
<?php
$ch = curl_init("https://api.dicelogin.com/api/v1/profiles/bulk-create");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        "Authorization: Bearer " . getenv("DICELOGIN_KEY"),
        "Content-Type: application/json",
    ],
    CURLOPT_POSTFIELDS => json_encode([
        "count" => 50,
        "namePattern" => "Shop {n}",
        "settings" => ["tags" => ["shop"]],
        "proxies" => ["mode" => "list", "list" => "203.0.113.10:1080:user:pass\n203.0.113.11:1080:user:pass"],
    ]),
]);
$result = json_decode(curl_exec($ch), true);
foreach ($result["created"] as $p) {
    echo $p["id"], " ", $p["name"], "\n";
}
```

:::

3. Lístalos con `GET /profiles`.

Elige un lenguaje una vez y todos los ejemplos de la página cambian a él.

Para abrir los perfiles y controlarlos con Puppeteer, Playwright o Selenium, usa la [API local](/docs/local-api) en el ordenador donde se ejecuta DiceLogin.

## Claves de API

En **Cuenta → API y webhooks**, el propietario del equipo o un administrador crea una clave y elige sus permisos. La clave se muestra una sola vez. Envíala con cada solicitud:

```http
Authorization: Bearer dl_live_…
```

Una clave funciona en su equipo, con el acceso del propietario, y solo dentro de sus permisos:

| Permiso | Permite |
|---|---|
| `profiles:read` | listar perfiles, leer uno (con sus cookies y contraseñas), actividad, uso |
| `profiles:write` | crear, editar, duplicar y eliminar perfiles y plantillas |
| `proxies:read` / `proxies:write` | proxies guardados (leer, comprobar un proxy no guardado / añadir, cambiar, comprobar, eliminar) |
| `groups:read` / `groups:write` | grupos |
| `launch` | abrir y cerrar perfiles en tus ordenadores; ejecuciones, flujos y programaciones |
| `webhooks` | gestionar webhooks |

Elimina una clave y deja de funcionar al instante. Cada cambio hecho con una clave aparece en el registro de auditoría como `owner@example.com (API key "name")`.

**Límites:** Free 30, Pro 120, Business 300 solicitudes por minuto por clave; un plan Custom puede tener más. `X-RateLimit-Limit` siempre muestra el tuyo. Cada respuesta lleva `X-RateLimit-Limit`, `X-RateLimit-Remaining` y `X-RateLimit-Reset`. Por encima del límite recibes `429` con `Retry-After`. Además, una dirección IP puede hacer 600 solicitudes por minuto en total (cabeceras `RateLimit-*`): si un servidor usa varias claves, ese es el límite que cuenta.

## Endpoints

URL base: `https://api.dicelogin.com/api/v1`. La descripción completa, para Postman, Insomnia o generadores de código, está en [`/api/v1/openapi.json`](https://api.dicelogin.com/api/v1/openapi.json).

| Método | Ruta | |
|---|---|---|
| GET | `/profiles` | todos los perfiles (sin contraseñas ni cookies) |
| POST | `/profiles` | crear un perfil |
| GET | `/profiles/{id}` | un perfil con sus secretos |
| PATCH | `/profiles/{id}` | cambiarlo: solo los campos que envíes |
| DELETE | `/profiles/{id}` | mover a la papelera |
| POST | `/profiles/{id}/clone` | duplicar |
| POST | `/profiles/bulk-create` | crear hasta 500 a la vez, a partir de ajustes o de una plantilla |
| POST | `/profiles/bulk-edit` | cambiar algunos ajustes de muchos |
| POST | `/profiles/bulk-update` | mover muchos a un grupo, definir su estado, añadir o quitar etiquetas |
| POST | `/profiles/bulk-delete` | mover muchos a la papelera (`{ "ids": [...] }`) |
| GET | `/profiles/trash` | perfiles en la papelera |
| POST | `/profiles/trash/restore` | recuperar perfiles de la papelera (`{ "ids": [...] }`): vuelven a contar para el límite del plan |
| POST | `/profiles/trash/purge` | eliminar para siempre: `{ "ids": [...] }`, o `{ "all": true }` para vaciar la papelera. No se puede deshacer |
| GET | `/profiles/{id}/revisions` | versiones anteriores de los ajustes de un perfil: quién cambió qué y cuándo |
| POST | `/profiles/{id}/revisions/{revisionId}/restore` | volver a una versión anterior (las cookies quedan como están ahora) |
| GET | `/profiles/tags` | todas las etiquetas en uso |
| GET | `/profiles/{id}/activity` | aperturas, cierres y aperturas fallidas |
| POST | `/profiles/{id}/pin/verify` | desbloquear un perfil con PIN |
| GET, POST | `/templates` | plantillas de perfil |
| POST | `/profiles/{id}/launch` | abrirlo en un ordenador |
| POST | `/profiles/{id}/stop` | cerrarlo |
| GET | `/devices` | ordenadores en los que puedes abrir perfiles |
| GET, POST | `/groups` | grupos |
| GET, POST | `/statuses` | estados de perfil (Nuevo, Activo, …); crea uno con `name` y `color` |
| PATCH, DELETE | `/statuses/{id}` | renombrar, cambiar el color o eliminar un estado (sus perfiles se quedan) |
| PATCH, DELETE | `/groups/{id}` | renombrar, cambiar el color o eliminar un grupo (sus perfiles se quedan) |
| GET, POST | `/proxies` | proxies guardados |
| GET, PATCH | `/proxies/{id}` | un proxy guardado (con su contraseña) / cambiarlo: todos los perfiles que lo usan lo siguen |
| POST | `/proxies/{id}/assign` | usar un proxy guardado en hasta 500 perfiles (`{ "profileIds": [...] }`) |
| POST | `/proxies/import` | guardar una lista de proxies, uno por línea |
| POST | `/proxies/bulk-delete` | eliminar proxies guardados |
| POST | `/proxies/check` | comprobar proxies guardados |
| POST | `/proxy/check-proxy` | comprobar un proxy que no está guardado |
| GET | `/usage?days=30` | estadísticas de uso |
| GET, POST | `/webhooks` | webhooks |
| PATCH, DELETE | `/webhooks/{id}` | cambiar (url, eventos, activo) o eliminar |
| POST | `/webhooks/{id}/test` | enviar ahora un ping de prueba |
| GET | `/webhooks/{id}/deliveries` | las últimas 50 entregas |
| GET, POST | `/runs` | ejecuciones: un flujo, un script, Cookie Robot, abrir o cerrar muchos perfiles ([Automatización](/docs/automation)) |
| GET | `/runs/{id}` | una ejecución con el resultado de cada perfil |
| POST | `/runs/{id}/cancel` | detener lo que no ha empezado |
| GET, POST, PATCH, DELETE | `/flows` | flujos |
| GET, POST, PUT, DELETE | `/schedules` | programaciones |

## Crear perfiles

Envía solo lo que quieras elegir: el resto se rellena. `{ "name": "Shop 12" }` crea un perfil de Windows 11 con DiceCore y un user agent acorde.

| Campo | Si se omite |
|---|---|
| `os.type` | `windows` (o `mac`, `linux`, `android`, `ios`) |
| `os.version` | la habitual de ese sistema (Windows 11, macOS 15 …) |
| `browser.type` | `chromium` (DiceCore); `firefox` es DiceFox |
| `browser.version` | una de las 10 versiones más nuevas de DiceCore o DiceFox (la lista avanza sola); si se omite: una de las 3 más nuevas |
| `userAgent` | se genera acorde al sistema y al navegador |
| `proxy` | sin proxy |
| `groupId`, `tags`, `remark`, `tabs`, `cookie`, `fingerprint` | ninguno, o los valores por defecto de la app |

::: code-group

```bash [cURL]
curl https://api.dicelogin.com/api/v1/profiles \
  -H "Authorization: Bearer $DICELOGIN_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Shop 12",
    "os": { "type": "windows" },
    "browser": { "type": "chromium" },
    "tags": ["shop"],
    "tabs": ["https://example.com"],
    "proxy": { "setting": "custom", "type": "socks5", "host": "203.0.113.10", "port": 1080, "username": "u", "password": "p" }
  }'
```

```js [Node.js]
const res = await fetch("https://api.dicelogin.com/api/v1/profiles", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.DICELOGIN_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    name: "Shop 12",
    os: { type: "windows" },
    browser: { type: "chromium" },
    tags: ["shop"],
    tabs: ["https://example.com"],
    proxy: { setting: "custom", type: "socks5", host: "203.0.113.10", port: 1080, username: "u", password: "p" },
  }),
});
const { profile } = await res.json();
console.log(profile.id, profile.userAgent);
```

```python [Python]
import os, requests

r = requests.post(
    "https://api.dicelogin.com/api/v1/profiles",
    headers={"Authorization": f"Bearer {os.environ['DICELOGIN_KEY']}"},
    json={
        "name": "Shop 12",
        "os": {"type": "windows"},
        "browser": {"type": "chromium"},
        "tags": ["shop"],
        "tabs": ["https://example.com"],
        "proxy": {"setting": "custom", "type": "socks5", "host": "203.0.113.10", "port": 1080, "username": "u", "password": "p"},
    },
)
r.raise_for_status()
profile = r.json()["profile"]
print(profile["id"], profile["userAgent"])
```

```php [PHP]
<?php
$ch = curl_init("https://api.dicelogin.com/api/v1/profiles");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        "Authorization: Bearer " . getenv("DICELOGIN_KEY"),
        "Content-Type: application/json",
    ],
    CURLOPT_POSTFIELDS => json_encode([
        "name" => "Shop 12",
        "os" => ["type" => "windows"],
        "browser" => ["type" => "chromium"],
        "tags" => ["shop"],
        "tabs" => ["https://example.com"],
        "proxy" => ["setting" => "custom", "type" => "socks5", "host" => "203.0.113.10", "port" => 1080, "username" => "u", "password" => "p"],
    ]),
]);
$profile = json_decode(curl_exec($ch), true)["profile"];
echo $profile["id"], " ", $profile["userAgent"], "\n";
```

:::

**Muchos a la vez:** `POST /profiles/bulk-create` con `count` (1–500), `namePattern` (`{n}` pasa a ser 1, 2, 3 …), `settings` (los mismos campos de arriba) o un `templateId`, y `proxies`:

| `proxies.mode` | Cada perfil recibe |
|---|---|
| `none` | sin proxy |
| `base` | el proxy de `settings` |
| `saved` | los proxies guardados de `savedProxyIds`, por turnos |
| `list` | los proxies de `list`, por turnos, uno por línea: `host:port`, `host:port:user:pass` o `socks5://user:pass@host:port` |

Cuando `settings` no tiene `userAgent`, cada perfil nuevo recibe el suyo. La respuesta lista `created` y `failed` (con el motivo) y se detiene en el límite de perfiles del plan.

## Cambiar perfiles

`PATCH /profiles/{id}` cambia solo los campos que envíes; el resto se queda como está. Envía `null` para vaciar uno (`"proxy": null` quita el proxy).

- `fingerprint` se cambia campo a campo: `{ "fingerprint": { "webrtc": "protect" } }` no toca la zona horaria, el idioma ni lo demás.
- `os`, `browser`, `proxy`, `tabs`, `tags` y `platforms` se reemplazan enteros: envía la lista completa.
- Cambia `os` o `browser` sin un `userAgent` y el perfil recibe un user agent nuevo acorde.

```bash
curl -X PATCH https://api.dicelogin.com/api/v1/profiles/$ID   -H "Authorization: Bearer $DICELOGIN_KEY"   -H "Content-Type: application/json"   -d '{ "remark": "Ready for checkout", "tags": ["shop", "paid"] }'
```

**Muchos a la vez:** `POST /profiles/bulk-edit` con `ids` (hasta 500) y cualquiera de:

| Campo | Ejemplo |
|---|---|
| `remark` | `{ "mode": "replace", "text": "…" }` o `"mode": "append"` |
| `proxy` | `{ "mode": "none" }` o `{ "mode": "saved", "savedProxyId": "…" }` |
| `fingerprint` | `{ "webrtc": "protect", "timezone": "proxy", "language": "proxy", "location": "proxy" }`: solo los campos enviados |
| `tabs` | `{ "mode": "append", "urls": ["https://example.com"] }` o `"mode": "replace"` |
| `protection` | `true` o `false`: activa la protección extra (solo perfiles de DiceCore) o la desactiva; el resto de sus opciones de protección se mantiene |

**Grupo, estado y etiquetas de muchos:** `POST /profiles/bulk-update` con `ids` y cualquiera de `groupId` (`null` los saca de su grupo), `statusId` (de `GET /statuses`; `null` lo vacía), `addTags`, `removeTags`.

**Los perfiles con PIN** responden `423 PIN_REQUIRED`. Desbloquea uno con `POST /profiles/{id}/pin/verify { "pin": "1234" }` y envía el token devuelto como `X-Profile-Unlock` durante las 8 horas siguientes.

## Abrir perfiles en tus ordenadores

El navegador se ejecuta en un ordenador con DiceLogin, nunca en nuestros servidores. Para que la API pueda abrir perfiles en un ordenador, activa **Ajustes → Automatización → Permitir el control remoto** en la app DiceLogin de ese ordenador. Mientras la app esté abierta y con la sesión iniciada, aparece en `GET /devices`.

::: code-group

```bash [cURL]
curl -X POST https://api.dicelogin.com/api/v1/profiles/$ID/launch \
  -H "Authorization: Bearer $DICELOGIN_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "device_id": "DEVICE_ID", "headless": false }'
```

```js [Node.js]
const res = await fetch(`https://api.dicelogin.com/api/v1/profiles/${profileId}/launch`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.DICELOGIN_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ device_id: "DEVICE_ID", headless: false }),
});
console.log(res.status); // 202: the command was sent
```

```python [Python]
import os, requests

r = requests.post(
    f"https://api.dicelogin.com/api/v1/profiles/{profile_id}/launch",
    headers={"Authorization": f"Bearer {os.environ['DICELOGIN_KEY']}"},
    json={"device_id": "DEVICE_ID", "headless": False},
)
print(r.status_code)  # 202: the command was sent
```

```php [PHP]
<?php
$ch = curl_init("https://api.dicelogin.com/api/v1/profiles/$profileId/launch");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        "Authorization: Bearer " . getenv("DICELOGIN_KEY"),
        "Content-Type: application/json",
    ],
    CURLOPT_POSTFIELDS => json_encode(["device_id" => "DEVICE_ID", "headless" => false]),
]);
curl_exec($ch);
echo curl_getinfo($ch, CURLINFO_HTTP_CODE), "\n"; // 202: the command was sent
```

:::

- Sin `device_id`, DiceLogin elige el ordenador en el que el perfil está abierto o se abrió por última vez. Si ese ordenador no está conectado y solo hay uno conectado, usa ese. Si no, recibes `409 CHOOSE_DEVICE` con la lista.
- La respuesta es `202`: el comando se envió. Si el perfil se abrió se ve en su actividad y en los webhooks `profile.opened` o `launch.failed`.
- El puerto de automatización se queda en ese ordenador (`127.0.0.1`). Para controlar el navegador con un script, ejecuta el script en ese ordenador con la [API local](/docs/local-api).

## Webhooks

Añade un webhook en **Cuenta → API y webhooks** (o `POST /webhooks`) con una URL https y los eventos que quieras:

| Evento | Cuándo |
|---|---|
| `profile.created` / `profile.deleted` | se crea un perfil (también al duplicar o crear muchos) o se mueve a la papelera |
| `profile.opened` / `profile.closed` | un perfil se abre o se cierra en cualquier ordenador (`data.source`: app, local-api, remote) |
| `launch.failed` | un perfil no se pudo abrir (`data.error`) |
| `proxy.ip_changed` | el proxy de un perfil abierto empezó a usar otra IP |
| `snapshot.created` | se guardó una copia de seguridad en la nube de un perfil |
| `invoice.paid` | se pagó una factura |
| `run.finished` | todos los perfiles de una ejecución han terminado, fallado o se han cancelado (`data.counts`) |

Cada entrega es un `POST` con JSON:

```json
{
  "id": "evt_…",
  "event": "profile.opened",
  "createdAt": "2026-12-02T10:15:00.000Z",
  "workspaceId": "…",
  "data": { "profileId": "…", "profileName": "Shop 12", "source": "remote", "device": "OFFICE-PC", "by": "you@example.com" }
}
```

**Comprueba la firma.** La cabecera `X-DiceLogin-Signature` tiene la forma `t=1764670500,v1=5f2c…`. Es un HMAC-SHA256 de `<t>.<raw body>`, con el secreto del webhook como clave:

::: code-group

```js [Node.js]
import crypto from "node:crypto";

function verify(rawBody, header, secret) {
  const { t, v1 } = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false; // older than 5 minutes
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return v1?.length === expected.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
}
```

```python [Python]
import hashlib, hmac, time

def verify(raw_body: bytes, header: str, secret: str) -> bool:
    parts = dict(p.split("=", 1) for p in header.split(","))
    t, v1 = parts.get("t", "0"), parts.get("v1", "")
    if abs(time.time() - int(t)) > 300:  # older than 5 minutes
        return False
    expected = hmac.new(secret.encode(), f"{t}.".encode() + raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, v1)
```

```php [PHP]
<?php
function verify(string $rawBody, string $header, string $secret): bool {
    parse_str(str_replace(",", "&", $header), $parts);
    $t = $parts["t"] ?? "0";
    $v1 = $parts["v1"] ?? "";
    if (abs(time() - (int) $t) > 300) return false; // older than 5 minutes
    $expected = hash_hmac("sha256", "$t.$rawBody", $secret);
    return hash_equals($expected, $v1);
}
```

:::

Comprueba el cuerpo en bruto tal como llegó, no un JSON que hayas interpretado y vuelto a escribir.

Responde con cualquier `2xx` en 10 segundos. Si no, DiceLogin lo reintenta a los 30 segundos y otra vez a los 5 minutos. Un webhook que falla 20 veces seguidas se desactiva; vuelve a activarlo cuando tu servidor esté arreglado. Las últimas 50 entregas de cada webhook aparecen en el portal.

## Errores

| Estado | Código | Significado |
|---|---|---|
| 401 | `API_KEY_REQUIRED`, `INVALID_API_KEY`, `API_KEY_EXPIRED` | sin clave, clave incorrecta, o una clave eliminada o caducada |
| 403 | `MISSING_SCOPE` | a la clave le falta ese permiso |
| 402 | `PLAN_REQUIRED` | el plan no incluye perfiles: abrir uno requiere un plan que los tenga |
| 403 | `PLAN_NO_API` | el plan del equipo no incluye la API |
| 403 | `PLAN_LIMIT_PROFILES` | se alcanzó el límite de perfiles del plan |
| 404 | `PROFILE_NOT_FOUND` | no existe ese perfil en este equipo |
| 409 | `NO_DEVICE`, `CHOOSE_DEVICE`, `DEVICE_NOT_CONNECTED` | apertura remota: no hay ordenador, o indica cuál |
| 423 | `PIN_REQUIRED` | el perfil tiene PIN |
| 429 | `RATE_LIMITED` | ve más despacio (ver `Retry-After`) |

`POST /proxy/check-proxy` siempre responde `200`: un proxy que no funciona da `{ "success": false, "error": "…why…" }`.
