---
title: Облачный API и вебхуки
description: Управляйте профилями со своих серверов, открывайте их на своих компьютерах и получайте уведомления о событиях.
section: Автоматизация
order: 9
---

Облачный API предназначен для программ, работающих где угодно: на вашем сервере, в задаче по расписанию, в сценарии n8n или Zapier. С ним можно создавать и изменять профили, прокси и группы, читать статистику использования, а также открывать и закрывать профили на компьютерах с DiceLogin.

[Локальный API](/docs/local-api) работает только на компьютере, где открыт DiceLogin, и именно им вы управляете самим браузером (Puppeteer, Playwright, Selenium).

API есть в каждом тарифе, включая Free. Старшие тарифы могут делать больше запросов в минуту.

## Быстрый старт

1. Создайте ключ в **Аккаунт → API и вебхуки** с правами `profiles:read` и `profiles:write`.
2. Создайте 50 профилей, у каждого свой отпечаток и прокси из вашего списка:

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

3. Получите их список через `GET /profiles`.

Выберите язык один раз — и все примеры на странице переключатся на него.

Чтобы открывать профили и управлять ими через Puppeteer, Playwright или Selenium, используйте [локальный API](/docs/local-api) на компьютере, где работает DiceLogin.

## API-ключи

В **Аккаунт → API и вебхуки** владелец команды или админ создаёт ключ и выбирает его права. Ключ показывается один раз. Отправляйте его с каждым запросом:

```http
Authorization: Bearer dl_live_…
```

Ключ работает в своей команде, с доступом владельца и только в пределах своих прав:

| Право | Разрешает |
|---|---|
| `profiles:read` | список профилей, чтение одного (с его cookie и паролями), активность, статистику |
| `profiles:write` | создание, изменение, дублирование, удаление профилей и шаблонов |
| `proxies:read` / `proxies:write` | сохранённые прокси (чтение, проверка несохранённого прокси / добавление, изменение, проверка, удаление) |
| `groups:read` / `groups:write` | группы |
| `launch` | открытие и закрытие профилей на ваших компьютерах; запуски, сценарии и расписания |
| `webhooks` | управление вебхуками |

Удалите ключ — и он сразу перестанет работать. Каждое изменение, сделанное ключом, отображается в журнале аудита как `owner@example.com (API key "name")`.

**Лимиты:** Free 30, Pro 120, Business 300 запросов в минуту на ключ; у тарифа Custom может быть больше. `X-RateLimit-Limit` всегда показывает ваш лимит. Каждый ответ содержит `X-RateLimit-Limit`, `X-RateLimit-Remaining` и `X-RateLimit-Reset`. При превышении лимита вы получите `429` с `Retry-After`. Кроме того, один IP-адрес может сделать всего 600 запросов в минуту (заголовки `RateLimit-*`) — если один сервер использует несколько ключей, действует именно этот лимит.

## Эндпоинты

Базовый URL: `https://api.dicelogin.com/api/v1`. Полное описание для Postman, Insomnia или генераторов кода лежит в [`/api/v1/openapi.json`](https://api.dicelogin.com/api/v1/openapi.json).

| Метод | Путь | |
|---|---|---|
| GET | `/profiles` | все профили (без паролей и cookie) |
| POST | `/profiles` | создать профиль |
| GET | `/profiles/{id}` | один профиль с его секретами |
| PATCH | `/profiles/{id}` | изменить — только отправленные поля |
| DELETE | `/profiles/{id}` | переместить в корзину |
| POST | `/profiles/{id}/clone` | дублировать |
| POST | `/profiles/bulk-create` | создать до 500 сразу, из настроек или шаблона |
| POST | `/profiles/bulk-edit` | изменить некоторые настройки многих профилей |
| POST | `/profiles/bulk-update` | переместить многие в группу, задать статус, добавить или убрать теги |
| POST | `/profiles/bulk-delete` | переместить многие в корзину (`{ "ids": [...] }`) |
| GET | `/profiles/trash` | профили в корзине |
| POST | `/profiles/trash/restore` | вернуть профили из корзины (`{ "ids": [...] }`) — они снова учитываются в лимите тарифа |
| POST | `/profiles/trash/purge` | удалить навсегда: `{ "ids": [...] }` или `{ "all": true }`, чтобы очистить корзину. Отменить нельзя |
| GET | `/profiles/{id}/revisions` | прежние версии настроек профиля: кто что изменил и когда |
| POST | `/profiles/{id}/revisions/{revisionId}/restore` | вернуться к прежней версии (cookie остаются текущими) |
| GET | `/profiles/tags` | все используемые теги |
| GET | `/profiles/{id}/activity` | открытия, закрытия и неудачные открытия |
| POST | `/profiles/{id}/pin/verify` | разблокировать профиль PIN-кодом |
| GET, POST | `/templates` | шаблоны профилей |
| POST | `/profiles/{id}/launch` | открыть на компьютере |
| POST | `/profiles/{id}/stop` | закрыть |
| GET | `/devices` | компьютеры, на которых можно открывать профили |
| GET, POST | `/groups` | группы |
| GET, POST | `/statuses` | статусы профилей (Новый, Активный, …); создайте статус с `name` и `color` |
| PATCH, DELETE | `/statuses/{id}` | переименовать, перекрасить или удалить статус (его профили остаются) |
| PATCH, DELETE | `/groups/{id}` | переименовать, перекрасить или удалить группу (её профили остаются) |
| GET, POST | `/proxies` | сохранённые прокси |
| GET, PATCH | `/proxies/{id}` | один сохранённый прокси (с паролем) / изменить его — все профили с ним следуют изменению |
| POST | `/proxies/{id}/assign` | использовать сохранённый прокси в 500 профилях максимум (`{ "profileIds": [...] }`) |
| POST | `/proxies/import` | сохранить список прокси, по одному на строку |
| POST | `/proxies/bulk-delete` | удалить сохранённые прокси |
| POST | `/proxies/check` | проверить сохранённые прокси |
| POST | `/proxy/check-proxy` | проверить несохранённый прокси |
| GET | `/usage?days=30` | статистика использования |
| GET, POST | `/webhooks` | вебхуки |
| PATCH, DELETE | `/webhooks/{id}` | изменить (url, события, активность) или удалить |
| POST | `/webhooks/{id}/test` | отправить тестовый пинг сейчас |
| GET | `/webhooks/{id}/deliveries` | последние 50 доставок |
| GET, POST | `/runs` | запуски: сценарий, скрипт, Cookie Robot, открытие или закрытие многих профилей ([Автоматизация](/docs/automation)) |
| GET | `/runs/{id}` | запуск с результатом каждого профиля |
| POST | `/runs/{id}/cancel` | остановить то, что ещё не началось |
| GET, POST, PATCH, DELETE | `/flows` | сценарии |
| GET, POST, PUT, DELETE | `/schedules` | расписания |

## Создание профилей

Отправляйте только то, что хотите выбрать, — остальное заполнится само. `{ "name": "Shop 12" }` создаёт профиль Windows 11 с DiceCore и подходящим user agent.

| Поле | Если не указано |
|---|---|
| `os.type` | `windows` (или `mac`, `linux`, `android`, `ios`) |
| `os.version` | обычная для этой системы (Windows 11, macOS 15 …) |
| `browser.type` | `chromium` (DiceCore); `firefox` — это DiceFox |
| `browser.version` | одна из 10 новейших версий DiceCore или DiceFox (список обновляется сам); если не указано: одна из 3 новейших |
| `userAgent` | собирается под систему и браузер |
| `proxy` | без прокси |
| `groupId`, `tags`, `remark`, `tabs`, `cookie`, `fingerprint` | пусто или значения приложения по умолчанию |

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

**Много сразу:** `POST /profiles/bulk-create` с `count` (1–500), `namePattern` (`{n}` становится 1, 2, 3 …), `settings` (те же поля, что выше) или `templateId`, и `proxies`:

| `proxies.mode` | Каждый профиль получает |
|---|---|
| `none` | без прокси |
| `base` | прокси из `settings` |
| `saved` | сохранённые прокси из `savedProxyIds`, по очереди |
| `list` | прокси из `list`, по очереди — по одному на строку: `host:port`, `host:port:user:pass` или `socks5://user:pass@host:port` |

Если в `settings` нет `userAgent`, каждый новый профиль получает свой. Ответ содержит `created` и `failed` (с причиной) и останавливается на лимите профилей тарифа.

## Изменение профилей

`PATCH /profiles/{id}` меняет только отправленные поля; остальные остаются как есть. Отправьте `null`, чтобы очистить поле (`"proxy": null` убирает прокси).

- `fingerprint` меняется по полям: `{ "fingerprint": { "webrtc": "protect" } }` не трогает часовой пояс, язык и остальное.
- `os`, `browser`, `proxy`, `tabs`, `tags` и `platforms` заменяются целиком — отправляйте полный список.
- Измените `os` или `browser` без `userAgent` — и профиль получит новый подходящий user agent.

```bash
curl -X PATCH https://api.dicelogin.com/api/v1/profiles/$ID   -H "Authorization: Bearer $DICELOGIN_KEY"   -H "Content-Type: application/json"   -d '{ "remark": "Ready for checkout", "tags": ["shop", "paid"] }'
```

**Много сразу:** `POST /profiles/bulk-edit` с `ids` (до 500) и любым из:

| Поле | Пример |
|---|---|
| `remark` | `{ "mode": "replace", "text": "…" }` или `"mode": "append"` |
| `proxy` | `{ "mode": "none" }` или `{ "mode": "saved", "savedProxyId": "…" }` |
| `fingerprint` | `{ "webrtc": "protect", "timezone": "proxy", "language": "proxy", "location": "proxy" }` — только отправленные поля |
| `tabs` | `{ "mode": "append", "urls": ["https://example.com"] }` или `"mode": "replace"` |
| `protection` | `true` или `false` — включить дополнительную защиту (только профили DiceCore) или выключить; остальные настройки защиты сохраняются |

**Группа, статус и теги многих профилей:** `POST /profiles/bulk-update` с `ids` и любым из `groupId` (`null` убирает их из группы), `statusId` (из `GET /statuses`; `null` очищает), `addTags`, `removeTags`.

**Профили с PIN** отвечают `423 PIN_REQUIRED`. Разблокируйте профиль через `POST /profiles/{id}/pin/verify { "pin": "1234" }`, затем отправляйте полученный токен как `X-Profile-Unlock` в течение следующих 8 часов.

## Открытие профилей на ваших компьютерах

Браузер работает на компьютере с DiceLogin, а не на наших серверах. Чтобы API мог открывать профили на компьютере, включите **Настройки → Автоматизация → Разрешить удалённое управление** в приложении DiceLogin на нём. Пока приложение открыто и вход выполнен, компьютер виден в `GET /devices`.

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

- Без `device_id` DiceLogin выбирает компьютер, на котором профиль открыт или был открыт последним. Если такой компьютер не подключён, а подключён только один, используется он. Иначе вы получите `409 CHOOSE_DEVICE` со списком.
- Ответ — `202`: команда отправлена. Открылся ли профиль, видно в его активности и в вебхуках `profile.opened` или `launch.failed`.
- Порт автоматизации остаётся на том компьютере (`127.0.0.1`). Чтобы управлять браузером из скрипта, запустите скрипт на том компьютере с [локальным API](/docs/local-api).

## Вебхуки

Добавьте вебхук в **Аккаунт → API и вебхуки** (или `POST /webhooks`) с https-адресом и нужными событиями:

| Событие | Когда |
|---|---|
| `profile.created` / `profile.deleted` | профиль создан (в том числе дублированием или массовым созданием) или перемещён в корзину |
| `profile.opened` / `profile.closed` | профиль открылся или закрылся на любом компьютере (`data.source`: app, local-api, remote) |
| `launch.failed` | профиль не удалось открыть (`data.error`) |
| `proxy.ip_changed` | прокси открытого профиля стал использовать другой IP |
| `snapshot.created` | сохранена облачная резервная копия профиля |
| `invoice.paid` | счёт оплачен |
| `run.finished` | каждый профиль запуска завершён, с ошибкой или отменён (`data.counts`) |

Каждая доставка — это `POST` с JSON:

```json
{
  "id": "evt_…",
  "event": "profile.opened",
  "createdAt": "2026-12-02T10:15:00.000Z",
  "workspaceId": "…",
  "data": { "profileId": "…", "profileName": "Shop 12", "source": "remote", "device": "OFFICE-PC", "by": "you@example.com" }
}
```

**Проверяйте подпись.** Заголовок `X-DiceLogin-Signature` выглядит как `t=1764670500,v1=5f2c…`. Это HMAC-SHA256 от `<t>.<raw body>` с секретом вебхука в качестве ключа:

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

Проверяйте сырое тело именно в том виде, в каком оно пришло, — а не JSON, который вы разобрали и записали заново.

Ответьте любым `2xx` в течение 10 секунд. Если нет, DiceLogin повторит попытку через 30 секунд и ещё раз через 5 минут. Вебхук, который не сработал 20 раз подряд, выключается; включите его снова, когда сервер исправлен. Последние 50 доставок каждого вебхука видны в портале.

## Ошибки

| Статус | Код | Значение |
|---|---|---|
| 401 | `API_KEY_REQUIRED`, `INVALID_API_KEY`, `API_KEY_EXPIRED` | нет ключа, неверный ключ или ключ удалён либо истёк |
| 403 | `MISSING_SCOPE` | у ключа нет этого права |
| 402 | `PLAN_REQUIRED` | в тарифе нет профилей — для открытия нужен тариф с ними |
| 403 | `PLAN_NO_API` | тариф команды не включает API |
| 403 | `PLAN_LIMIT_PROFILES` | достигнут лимит профилей тарифа |
| 404 | `PROFILE_NOT_FOUND` | такого профиля в этой команде нет |
| 409 | `NO_DEVICE`, `CHOOSE_DEVICE`, `DEVICE_NOT_CONNECTED` | удалённый запуск: нет компьютера, или укажите, какой |
| 423 | `PIN_REQUIRED` | у профиля есть PIN |
| 429 | `RATE_LIMITED` | снизьте частоту (см. `Retry-After`) |

`POST /proxy/check-proxy` всегда отвечает `200`: неработающий прокси даёт `{ "success": false, "error": "…why…" }`.
