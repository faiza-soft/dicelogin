---
title: 云端 API 和 Webhook
description: 从你自己的服务器管理配置文件，在你的电脑上打开它们，并在事情发生时收到通知。
section: 自动化
order: 9
---

云端 API 适用于在任何地方运行的程序：你的服务器、定时任务、n8n 或 Zapier 流程。通过它可以创建和修改配置文件、代理和分组，读取使用情况，以及在运行 DiceLogin 的电脑上打开或关闭配置文件。

[本地 API](/docs/local-api) 只在打开 DiceLogin 的电脑上运行，用于直接控制浏览器本身（Puppeteer、Playwright、Selenium）。

每个套餐都包含 API，免费版也不例外。更高的套餐每分钟可以发出更多请求。

## 快速开始

1. 在**账号 → API 和 Webhook** 中创建一个带有 `profiles:read` 和 `profiles:write` 权限的密钥。
2. 创建 50 个配置文件，每个都有自己的指纹和来自你列表的代理：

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

3. 用 `GET /profiles` 列出它们。

选择一次语言，页面上的所有示例都会切换到该语言。

要打开配置文件并用 Puppeteer、Playwright 或 Selenium 控制它们，请在运行 DiceLogin 的电脑上使用[本地 API](/docs/local-api)。

## API 密钥

在**账号 → API 和 Webhook** 中，团队所有者或管理员创建密钥并选择其权限。密钥只显示一次。每个请求都要带上它：

```http
Authorization: Bearer dl_live_…
```

密钥在其所属团队中生效，拥有所有者的访问权限，且仅限于其权限范围：

| 权限 | 允许 |
|---|---|
| `profiles:read` | 列出配置文件、读取单个配置文件（含 Cookie 和密码）、活动记录、使用情况 |
| `profiles:write` | 创建、编辑、复制、删除配置文件和模板 |
| `proxies:read` / `proxies:write` | 已保存的代理（读取、检测未保存的代理 / 添加、修改、检测、删除） |
| `groups:read` / `groups:write` | 分组 |
| `launch` | 在你的电脑上打开和关闭配置文件；运行、流程和计划 |
| `webhooks` | 管理 Webhook |

删除密钥后它会立即失效。用密钥做出的每项更改都会在审计日志中显示为 `owner@example.com (API key "name")`。

**限额：**每个密钥每分钟请求数为 Free 30、Pro 120、Business 300；Custom 套餐可以更多。`X-RateLimit-Limit` 始终显示你自己的限额。每个响应都带有 `X-RateLimit-Limit`、`X-RateLimit-Remaining` 和 `X-RateLimit-Reset`。超出限额会收到带 `Retry-After` 的 `429`。此外，单个 IP 地址每分钟总共可发出 600 个请求（`RateLimit-*` 头）——如果一台服务器使用多个密钥，以这个限额为准。

## 接口

基础 URL：`https://api.dicelogin.com/api/v1`。供 Postman、Insomnia 或代码生成器使用的完整描述位于 [`/api/v1/openapi.json`](https://api.dicelogin.com/api/v1/openapi.json)。

| 方法 | 路径 | |
|---|---|---|
| GET | `/profiles` | 所有配置文件（不含密码和 Cookie） |
| POST | `/profiles` | 创建配置文件 |
| GET | `/profiles/{id}` | 单个配置文件及其机密信息 |
| PATCH | `/profiles/{id}` | 修改——只改你发送的字段 |
| DELETE | `/profiles/{id}` | 移到回收站 |
| POST | `/profiles/{id}/clone` | 复制 |
| POST | `/profiles/bulk-create` | 一次最多创建 500 个，基于设置或模板 |
| POST | `/profiles/bulk-edit` | 修改多个配置文件的部分设置 |
| POST | `/profiles/bulk-update` | 将多个移到分组、设置状态、添加或移除标签 |
| POST | `/profiles/bulk-delete` | 将多个移到回收站（`{ "ids": [...] }`） |
| GET | `/profiles/trash` | 回收站中的配置文件 |
| POST | `/profiles/trash/restore` | 从回收站恢复配置文件（`{ "ids": [...] }`）——它们会重新计入套餐限额 |
| POST | `/profiles/trash/purge` | 永久删除：`{ "ids": [...] }`，或 `{ "all": true }` 清空回收站。此操作无法撤销 |
| GET | `/profiles/{id}/revisions` | 配置文件设置的历史版本：谁在何时改了什么 |
| POST | `/profiles/{id}/revisions/{revisionId}/restore` | 回到某个历史版本（Cookie 保持现状） |
| GET | `/profiles/tags` | 所有在用的标签 |
| GET | `/profiles/{id}/activity` | 打开、关闭和打开失败记录 |
| POST | `/profiles/{id}/pin/verify` | 用 PIN 码解锁配置文件 |
| GET, POST | `/templates` | 配置文件模板 |
| POST | `/profiles/{id}/launch` | 在某台电脑上打开 |
| POST | `/profiles/{id}/stop` | 关闭 |
| GET | `/devices` | 可以打开配置文件的电脑 |
| GET, POST | `/groups` | 分组 |
| GET, POST | `/statuses` | 配置文件状态（新建、活跃……）；用 `name` 和 `color` 创建 |
| PATCH, DELETE | `/statuses/{id}` | 重命名、改色或删除状态（其配置文件保留） |
| PATCH, DELETE | `/groups/{id}` | 重命名、改色或删除分组（其配置文件保留） |
| GET, POST | `/proxies` | 已保存的代理 |
| GET, PATCH | `/proxies/{id}` | 单个已保存代理（含密码）/ 修改它——所有使用它的配置文件随之更新 |
| POST | `/proxies/{id}/assign` | 在最多 500 个配置文件中使用某个已保存代理（`{ "profileIds": [...] }`） |
| POST | `/proxies/import` | 保存代理列表，每行一个 |
| POST | `/proxies/bulk-delete` | 删除已保存的代理 |
| POST | `/proxies/check` | 检测已保存的代理 |
| POST | `/proxy/check-proxy` | 检测未保存的代理 |
| GET | `/usage?days=30` | 使用统计 |
| GET, POST | `/webhooks` | Webhook |
| PATCH, DELETE | `/webhooks/{id}` | 修改（url、事件、启用状态）或删除 |
| POST | `/webhooks/{id}/test` | 立即发送测试 ping |
| GET | `/webhooks/{id}/deliveries` | 最近 50 次投递 |
| GET, POST | `/runs` | 运行：在多个配置文件上执行流程、脚本、Cookie Robot、打开或关闭（[自动化](/docs/automation)） |
| GET | `/runs/{id}` | 一次运行及每个配置文件的结果 |
| POST | `/runs/{id}/cancel` | 停止尚未开始的部分 |
| GET, POST, PATCH, DELETE | `/flows` | 流程 |
| GET, POST, PUT, DELETE | `/schedules` | 计划 |

## 创建配置文件

只发送你想指定的内容——其余会自动填充。`{ "name": "Shop 12" }` 会创建一个使用 DiceCore、带匹配 user agent 的 Windows 11 配置文件。

| 字段 | 省略时 |
|---|---|
| `os.type` | `windows`（或 `mac`、`linux`、`android`、`ios`） |
| `os.version` | 该系统的常见版本（Windows 11、macOS 15 …） |
| `browser.type` | `chromium`（DiceCore）；`firefox` 即 DiceFox |
| `browser.version` | DiceCore 或 DiceFox 最新的 10 个版本之一（列表会自动更新）；省略时：最新 3 个之一 |
| `userAgent` | 按系统和浏览器生成 |
| `proxy` | 无代理 |
| `groupId`、`tags`、`remark`、`tabs`、`cookie`、`fingerprint` | 无，或应用的默认值 |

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

**一次创建多个：**`POST /profiles/bulk-create`，带上 `count`（1–500）、`namePattern`（`{n}` 变为 1、2、3 …）、`settings`（字段同上）或 `templateId`，以及 `proxies`：

| `proxies.mode` | 每个配置文件得到 |
|---|---|
| `none` | 无代理 |
| `base` | `settings` 中的代理 |
| `saved` | `savedProxyIds` 中的已保存代理，依次分配 |
| `list` | `list` 中的代理，依次分配——每行一个：`host:port`、`host:port:user:pass` 或 `socks5://user:pass@host:port` |

当 `settings` 中没有 `userAgent` 时，每个新配置文件都会得到自己的 user agent。响应会列出 `created` 和 `failed`（附原因），并在达到套餐的配置文件限额时停止。

## 修改配置文件

`PATCH /profiles/{id}` 只修改你发送的字段；其余保持不变。发送 `null` 可清空某个字段（`"proxy": null` 会移除代理）。

- `fingerprint` 按字段修改：`{ "fingerprint": { "webrtc": "protect" } }` 不会影响时区、语言等其他内容。
- `os`、`browser`、`proxy`、`tabs`、`tags` 和 `platforms` 会整体替换——请发送完整列表。
- 修改 `os` 或 `browser` 而不带 `userAgent` 时，配置文件会获得一个新的匹配 user agent。

```bash
curl -X PATCH https://api.dicelogin.com/api/v1/profiles/$ID   -H "Authorization: Bearer $DICELOGIN_KEY"   -H "Content-Type: application/json"   -d '{ "remark": "Ready for checkout", "tags": ["shop", "paid"] }'
```

**一次修改多个：**`POST /profiles/bulk-edit`，带上 `ids`（最多 500 个）以及以下任意字段：

| 字段 | 示例 |
|---|---|
| `remark` | `{ "mode": "replace", "text": "…" }` 或 `"mode": "append"` |
| `proxy` | `{ "mode": "none" }` 或 `{ "mode": "saved", "savedProxyId": "…" }` |
| `fingerprint` | `{ "webrtc": "protect", "timezone": "proxy", "language": "proxy", "location": "proxy" }`——只改发送的字段 |
| `tabs` | `{ "mode": "append", "urls": ["https://example.com"] }` 或 `"mode": "replace"` |
| `protection` | `true` 或 `false`：开启额外防护（仅限 DiceCore 配置文件）或关闭；其他防护选项保持不变 |

**多个配置文件的分组、状态和标签：**`POST /profiles/bulk-update`，带上 `ids` 以及 `groupId`（`null` 将它们移出分组）、`statusId`（来自 `GET /statuses`；`null` 清除）、`addTags`、`removeTags` 中的任意项。

**设有 PIN 码的配置文件**会返回 `423 PIN_REQUIRED`。用 `POST /profiles/{id}/pin/verify { "pin": "1234" }` 解锁，然后在接下来 8 小时内以 `X-Profile-Unlock` 发送返回的令牌。

## 在你的电脑上打开配置文件

浏览器在装有 DiceLogin 的电脑上运行，从不在我们的服务器上运行。要让 API 在某台电脑上打开配置文件，请在那台电脑的 DiceLogin 应用中开启**设置 → 自动化 → 允许远程控制**。只要应用打开并已登录，它就会出现在 `GET /devices` 中。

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

- 不带 `device_id` 时，DiceLogin 会选择配置文件当前打开或上次打开所在的电脑。如果那台电脑未连接，而只有一台电脑已连接，则使用那一台。否则你会收到带列表的 `409 CHOOSE_DEVICE`。
- 响应为 `202`：命令已发送。配置文件是否打开会显示在其活动记录中，以及 `profile.opened` 或 `launch.failed` webhook 中。
- 自动化端口留在那台电脑上（`127.0.0.1`）。要用脚本控制浏览器，请在那台电脑上配合[本地 API](/docs/local-api) 运行脚本。

## Webhook

在**账号 → API 和 Webhook**（或 `POST /webhooks`）中添加 webhook，填写 https URL 和你需要的事件：

| 事件 | 触发时机 |
|---|---|
| `profile.created` / `profile.deleted` | 创建了配置文件（包括复制或批量创建），或将其移到回收站 |
| `profile.opened` / `profile.closed` | 配置文件在任意电脑上打开或关闭（`data.source`：app、local-api、remote） |
| `launch.failed` | 配置文件无法打开（`data.error`） |
| `proxy.ip_changed` | 已打开配置文件的代理开始使用另一个 IP |
| `snapshot.created` | 保存了配置文件的云端备份 |
| `invoice.paid` | 账单已支付 |
| `run.finished` | 一次运行的每个配置文件都已完成、失败或取消（`data.counts`） |

每次投递都是一个带 JSON 的 `POST`：

```json
{
  "id": "evt_…",
  "event": "profile.opened",
  "createdAt": "2026-12-02T10:15:00.000Z",
  "workspaceId": "…",
  "data": { "profileId": "…", "profileName": "Shop 12", "source": "remote", "device": "OFFICE-PC", "by": "you@example.com" }
}
```

**校验签名。**`X-DiceLogin-Signature` 头形如 `t=1764670500,v1=5f2c…`。它是以 webhook 密钥为键、对 `<t>.<raw body>` 计算的 HMAC-SHA256：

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

请校验收到时的原始请求体——而不是你解析后重新序列化的 JSON。

在 10 秒内返回任意 `2xx`。否则，DiceLogin 会在 30 秒后重试，5 分钟后再重试一次。连续失败 20 次的 webhook 会被关闭；服务器修好后请重新开启。每个 webhook 最近 50 次投递都列在门户中。

## 错误

| 状态 | 代码 | 含义 |
|---|---|---|
| 401 | `API_KEY_REQUIRED`、`INVALID_API_KEY`、`API_KEY_EXPIRED` | 没有密钥、密钥错误，或密钥已删除或过期 |
| 403 | `MISSING_SCOPE` | 密钥缺少该权限 |
| 402 | `PLAN_REQUIRED` | 套餐不含配置文件——打开配置文件需要包含它们的套餐 |
| 403 | `PLAN_NO_API` | 团队的套餐不包含 API |
| 403 | `PLAN_LIMIT_PROFILES` | 已达到套餐的配置文件限额 |
| 404 | `PROFILE_NOT_FOUND` | 此团队中没有该配置文件 |
| 409 | `NO_DEVICE`、`CHOOSE_DEVICE`、`DEVICE_NOT_CONNECTED` | 远程启动：没有电脑，或需要指定是哪一台 |
| 423 | `PIN_REQUIRED` | 配置文件设有 PIN 码 |
| 429 | `RATE_LIMITED` | 请放慢速度（见 `Retry-After`） |

`POST /proxy/check-proxy` 始终返回 `200`：不可用的代理会得到 `{ "success": false, "error": "…why…" }`。
