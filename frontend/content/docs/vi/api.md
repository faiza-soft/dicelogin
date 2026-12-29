---
title: API đám mây và webhook
description: Quản lý hồ sơ từ máy chủ của bạn, mở chúng trên máy tính của bạn, và nhận thông báo khi có sự kiện.
section: Tự động hóa
order: 9
---

API đám mây dành cho các chương trình chạy ở bất cứ đâu: máy chủ của bạn, một tác vụ định kỳ, một luồng n8n hoặc Zapier. Với nó bạn có thể tạo và sửa hồ sơ, proxy và nhóm, đọc mức sử dụng, và mở hoặc đóng hồ sơ trên các máy chạy DiceLogin.

[Local API](/docs/local-api) chỉ chạy trên máy đang mở DiceLogin, và là thứ bạn dùng để điều khiển chính trình duyệt (Puppeteer, Playwright, Selenium).

Thích terminal hơn? [Dòng lệnh](/docs/cli) (`npm install -g dicelogin`) thực hiện các lệnh gọi phổ biến chỉ trong một dòng.

API có trong mọi gói, kể cả gói Free. Các gói lớn hơn có thể gửi nhiều yêu cầu hơn mỗi phút.

## Bắt đầu nhanh

1. Tạo một khóa trong **Tài khoản → API và webhook** với các quyền `profiles:read` và `profiles:write`.
2. Tạo 50 hồ sơ, mỗi hồ sơ có dấu vân tay riêng và một proxy từ danh sách của bạn:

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

3. Liệt kê chúng bằng `GET /profiles`.

Chọn ngôn ngữ một lần và mọi ví dụ trên trang sẽ chuyển sang ngôn ngữ đó.

Để mở hồ sơ và điều khiển chúng bằng Puppeteer, Playwright hoặc Selenium, hãy dùng [Local API](/docs/local-api) trên máy chạy DiceLogin.

## Khóa API

Trong **Tài khoản → API và webhook**, chủ đội hoặc quản trị viên tạo khóa và chọn quyền cho nó. Khóa chỉ hiển thị một lần. Gửi nó kèm mọi yêu cầu:

```http
Authorization: Bearer dl_live_…
```

Khóa hoạt động trong đội của nó, với quyền truy cập của chủ sở hữu, và chỉ trong phạm vi quyền của nó:

| Quyền | Cho phép |
|---|---|
| `profiles:read` | liệt kê hồ sơ, đọc một hồ sơ (kèm cookie và mật khẩu), hoạt động, mức sử dụng |
| `profiles:write` | tạo, sửa, nhân bản, xóa hồ sơ và mẫu |
| `proxies:read` / `proxies:write` | proxy đã lưu (đọc, kiểm tra proxy chưa lưu / thêm, sửa, kiểm tra, xóa) |
| `groups:read` / `groups:write` | nhóm |
| `launch` | mở và đóng hồ sơ trên máy của bạn; lượt chạy, luồng và lịch |
| `webhooks` | quản lý webhook |

Xóa một khóa thì nó ngừng hoạt động ngay. Mọi thay đổi thực hiện bằng khóa hiển thị trong nhật ký kiểm tra là `owner@example.com (API key "name")`.

**Giới hạn:** Free 30, Pro 120, Business 300 yêu cầu mỗi phút cho mỗi khóa; gói Custom có thể nhiều hơn. `X-RateLimit-Limit` luôn cho biết giới hạn của bạn. Mọi phản hồi đều có `X-RateLimit-Limit`, `X-RateLimit-Remaining` và `X-RateLimit-Reset`. Vượt giới hạn bạn nhận `429` kèm `Retry-After`. Ngoài ra, một địa chỉ IP được gửi tổng cộng 600 yêu cầu mỗi phút (header `RateLimit-*`) — nếu một máy chủ dùng nhiều khóa, đó là giới hạn được tính.

## Endpoint

URL gốc: `https://api.dicelogin.com/api/v1`. Mô tả đầy đủ, cho Postman, Insomnia hoặc trình sinh mã, có tại [`/api/v1/openapi.json`](https://api.dicelogin.com/api/v1/openapi.json).

| Phương thức | Đường dẫn | |
|---|---|---|
| GET | `/profiles` | mọi hồ sơ (không có mật khẩu hay cookie) |
| POST | `/profiles` | tạo một hồ sơ |
| GET | `/profiles/{id}` | một hồ sơ kèm thông tin bí mật |
| PATCH | `/profiles/{id}` | sửa — chỉ các trường bạn gửi |
| DELETE | `/profiles/{id}` | chuyển vào thùng rác |
| POST | `/profiles/{id}/clone` | nhân bản |
| POST | `/profiles/bulk-create` | tạo tối đa 500 cùng lúc, từ cài đặt hoặc mẫu |
| POST | `/profiles/bulk-edit` | sửa một số cài đặt của nhiều hồ sơ |
| POST | `/profiles/bulk-update` | chuyển nhiều hồ sơ vào nhóm, đặt trạng thái, thêm hoặc bỏ thẻ |
| POST | `/profiles/bulk-delete` | chuyển nhiều hồ sơ vào thùng rác (`{ "ids": [...] }`) |
| GET | `/profiles/trash` | hồ sơ trong thùng rác |
| POST | `/profiles/trash/restore` | khôi phục hồ sơ từ thùng rác (`{ "ids": [...] }`) — chúng lại được tính vào giới hạn của gói |
| POST | `/profiles/trash/purge` | xóa vĩnh viễn: `{ "ids": [...] }`, hoặc `{ "all": true }` để dọn sạch thùng rác. Không thể hoàn tác |
| GET | `/profiles/{id}/revisions` | các phiên bản cũ của cài đặt hồ sơ: ai đã đổi gì, và khi nào |
| POST | `/profiles/{id}/revisions/{revisionId}/restore` | quay về một phiên bản cũ (cookie giữ như hiện tại) |
| GET | `/profiles/tags` | mọi thẻ đang dùng |
| GET | `/profiles/{id}/activity` | các lần mở, đóng và mở thất bại |
| POST | `/profiles/{id}/pin/verify` | mở khóa hồ sơ bằng PIN |
| GET, POST | `/templates` | mẫu hồ sơ |
| POST | `/profiles/{id}/launch` | mở nó trên một máy |
| POST | `/profiles/{id}/stop` | đóng nó |
| GET | `/devices` | các máy bạn có thể mở hồ sơ |
| GET, POST | `/groups` | nhóm |
| GET, POST | `/statuses` | trạng thái hồ sơ (Mới, Hoạt động, …); tạo một trạng thái với `name` và `color` |
| PATCH, DELETE | `/statuses/{id}` | đổi tên, đổi màu hoặc xóa trạng thái (hồ sơ của nó vẫn còn) |
| PATCH, DELETE | `/groups/{id}` | đổi tên, đổi màu hoặc xóa nhóm (hồ sơ của nó vẫn còn) |
| GET, POST | `/proxies` | proxy đã lưu |
| GET, PATCH | `/proxies/{id}` | một proxy đã lưu (kèm mật khẩu) / sửa nó — mọi hồ sơ dùng nó đều theo |
| POST | `/proxies/{id}/assign` | dùng một proxy đã lưu cho tối đa 500 hồ sơ (`{ "profileIds": [...] }`) |
| POST | `/proxies/import` | lưu một danh sách proxy, mỗi dòng một proxy |
| POST | `/proxies/bulk-delete` | xóa proxy đã lưu |
| POST | `/proxies/check` | kiểm tra proxy đã lưu |
| POST | `/proxy/check-proxy` | kiểm tra một proxy chưa lưu |
| GET | `/usage?days=30` | thống kê sử dụng |
| GET, POST | `/webhooks` | webhook |
| PATCH, DELETE | `/webhooks/{id}` | sửa (url, sự kiện, bật/tắt) hoặc xóa |
| POST | `/webhooks/{id}/test` | gửi một ping thử ngay |
| GET | `/webhooks/{id}/deliveries` | 50 lần gửi gần nhất |
| GET, POST | `/runs` | lượt chạy: luồng, script, Cookie Robot, mở hoặc đóng trên nhiều hồ sơ ([Tự động hóa](/docs/automation)) |
| GET | `/runs/{id}` | một lượt chạy kèm kết quả của từng hồ sơ |
| POST | `/runs/{id}/cancel` | dừng những gì chưa bắt đầu |
| GET, POST, PATCH, DELETE | `/flows` | luồng |
| GET, POST, PUT, DELETE | `/schedules` | lịch |

## Tạo hồ sơ

Chỉ gửi những gì bạn muốn chọn — phần còn lại được điền tự động. `{ "name": "Shop 12" }` tạo một hồ sơ Windows 11 với DiceCore và user agent phù hợp.

| Trường | Khi bỏ trống |
|---|---|
| `os.type` | `windows` (hoặc `mac`, `linux`, `android`, `ios`) |
| `os.version` | phiên bản thường gặp của hệ thống đó (Windows 11, macOS 15 …) |
| `browser.type` | `chromium` (DiceCore); `firefox` là DiceFox |
| `browser.version` | một trong 10 phiên bản mới nhất của DiceCore hoặc DiceFox (danh sách tự cập nhật); bỏ trống: một trong 3 bản mới nhất |
| `userAgent` | được tạo khớp với hệ thống và trình duyệt |
| `proxy` | không có proxy |
| `groupId`, `tags`, `remark`, `tabs`, `cookie`, `fingerprint` | không có, hoặc mặc định của ứng dụng |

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

**Nhiều hồ sơ cùng lúc:** `POST /profiles/bulk-create` với `count` (1–500), `namePattern` (`{n}` thành 1, 2, 3 …), `settings` (các trường như trên) hoặc `templateId`, và `proxies`:

| `proxies.mode` | Mỗi hồ sơ nhận |
|---|---|
| `none` | không có proxy |
| `base` | proxy trong `settings` |
| `saved` | các proxy đã lưu trong `savedProxyIds`, lần lượt |
| `list` | các proxy trong `list`, lần lượt — mỗi dòng một: `host:port`, `host:port:user:pass` hoặc `socks5://user:pass@host:port` |

Khi `settings` không có `userAgent`, mỗi hồ sơ mới nhận một user agent riêng. Phản hồi liệt kê `created` và `failed` (kèm lý do), và dừng ở giới hạn hồ sơ của gói.

## Sửa hồ sơ

`PATCH /profiles/{id}` chỉ đổi các trường bạn gửi; phần còn lại giữ nguyên. Gửi `null` để xóa một trường (`"proxy": null` bỏ proxy).

- `fingerprint` được đổi theo từng trường: `{ "fingerprint": { "webrtc": "protect" } }` không đụng tới múi giờ, ngôn ngữ và phần còn lại.
- `os`, `browser`, `proxy`, `tabs`, `tags` và `platforms` được thay thế toàn bộ — hãy gửi danh sách đầy đủ.
- Đổi `os` hoặc `browser` mà không có `userAgent` thì hồ sơ nhận một user agent mới phù hợp.

```bash
curl -X PATCH https://api.dicelogin.com/api/v1/profiles/$ID   -H "Authorization: Bearer $DICELOGIN_KEY"   -H "Content-Type: application/json"   -d '{ "remark": "Ready for checkout", "tags": ["shop", "paid"] }'
```

**Nhiều hồ sơ cùng lúc:** `POST /profiles/bulk-edit` với `ids` (tối đa 500) và bất kỳ trường nào sau:

| Trường | Ví dụ |
|---|---|
| `remark` | `{ "mode": "replace", "text": "…" }` hoặc `"mode": "append"` |
| `proxy` | `{ "mode": "none" }` hoặc `{ "mode": "saved", "savedProxyId": "…" }` |
| `fingerprint` | `{ "webrtc": "protect", "timezone": "proxy", "language": "proxy", "location": "proxy" }` — chỉ các trường đã gửi |
| `tabs` | `{ "mode": "append", "urls": ["https://example.com"] }` hoặc `"mode": "replace"` |

**Nhóm, trạng thái và thẻ của nhiều hồ sơ:** `POST /profiles/bulk-update` với `ids` và bất kỳ trường nào trong `groupId` (`null` đưa chúng ra khỏi nhóm), `statusId` (từ `GET /statuses`; `null` xóa nó), `addTags`, `removeTags`.

**Hồ sơ có PIN** trả về `423 PIN_REQUIRED`. Mở khóa bằng `POST /profiles/{id}/pin/verify { "pin": "1234" }`, rồi gửi token nhận được dưới dạng `X-Profile-Unlock` trong 8 giờ tiếp theo.

## Mở hồ sơ trên máy của bạn

Trình duyệt chạy trên máy có DiceLogin, không bao giờ trên máy chủ của chúng tôi. Để API mở được hồ sơ trên một máy, hãy bật **Cài đặt → Tự động hóa → Cho phép điều khiển từ xa** trong ứng dụng DiceLogin ở máy đó. Khi ứng dụng đang mở và đã đăng nhập, máy sẽ xuất hiện trong `GET /devices`.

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

- Không có `device_id`, DiceLogin chọn máy mà hồ sơ đang mở hoặc được mở lần cuối. Nếu máy đó không kết nối và chỉ có một máy đang kết nối, nó dùng máy đó. Nếu không, bạn nhận `409 CHOOSE_DEVICE` kèm danh sách.
- Phản hồi là `202`: lệnh đã được gửi. Hồ sơ có mở được hay không sẽ hiện trong hoạt động của nó, và trong webhook `profile.opened` hoặc `launch.failed`.
- Cổng tự động hóa ở lại trên máy đó (`127.0.0.1`). Để điều khiển trình duyệt bằng script, hãy chạy script trên máy đó với [Local API](/docs/local-api).

## Webhook

Thêm webhook trong **Tài khoản → API và webhook** (hoặc `POST /webhooks`) với một URL https và các sự kiện bạn muốn:

| Sự kiện | Khi nào |
|---|---|
| `profile.created` / `profile.deleted` | một hồ sơ được tạo (kể cả bằng nhân bản hoặc tạo nhiều) hoặc chuyển vào thùng rác |
| `profile.opened` / `profile.closed` | một hồ sơ mở hoặc đóng trên bất kỳ máy nào (`data.source`: app, local-api, remote) |
| `launch.failed` | một hồ sơ không mở được (`data.error`) |
| `proxy.ip_changed` | proxy của một hồ sơ đang mở bắt đầu dùng IP khác |
| `snapshot.created` | một bản sao lưu đám mây của hồ sơ đã được lưu |
| `invoice.paid` | một hóa đơn đã được thanh toán |
| `run.finished` | mọi hồ sơ của một lượt chạy đã xong, lỗi hoặc bị hủy (`data.counts`) |

Mỗi lần gửi là một `POST` kèm JSON:

```json
{
  "id": "evt_…",
  "event": "profile.opened",
  "createdAt": "2026-12-02T10:15:00.000Z",
  "workspaceId": "…",
  "data": { "profileId": "…", "profileName": "Shop 12", "source": "remote", "device": "OFFICE-PC", "by": "you@example.com" }
}
```

**Kiểm tra chữ ký.** Header `X-DiceLogin-Signature` có dạng `t=1764670500,v1=5f2c…`. Đó là HMAC-SHA256 của `<t>.<raw body>`, dùng secret của webhook làm khóa:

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

Hãy kiểm tra body thô đúng như khi nó đến — không phải JSON bạn đã phân tích rồi ghi lại.

Trả về bất kỳ `2xx` nào trong vòng 10 giây. Nếu không, DiceLogin thử lại sau 30 giây và một lần nữa sau 5 phút. Webhook thất bại 20 lần liên tiếp sẽ bị tắt; hãy bật lại khi máy chủ của bạn đã được sửa. 50 lần gửi gần nhất của mỗi webhook được liệt kê trong cổng thông tin.

## Lỗi

| Trạng thái | Mã | Ý nghĩa |
|---|---|---|
| 401 | `API_KEY_REQUIRED`, `INVALID_API_KEY`, `API_KEY_EXPIRED` | không có khóa, sai khóa, hoặc khóa đã bị xóa hay hết hạn |
| 403 | `MISSING_SCOPE` | khóa thiếu quyền đó |
| 402 | `PLAN_REQUIRED` | gói không có hồ sơ — mở hồ sơ cần một gói có hồ sơ |
| 403 | `PLAN_NO_API` | gói của đội không bao gồm API |
| 403 | `PLAN_LIMIT_PROFILES` | đã đạt giới hạn hồ sơ của gói |
| 404 | `PROFILE_NOT_FOUND` | không có hồ sơ này trong đội |
| 409 | `NO_DEVICE`, `CHOOSE_DEVICE`, `DEVICE_NOT_CONNECTED` | mở từ xa: không có máy nào, hoặc hãy chỉ rõ máy nào |
| 423 | `PIN_REQUIRED` | hồ sơ có PIN |
| 429 | `RATE_LIMITED` | hãy chậm lại (xem `Retry-After`) |

`POST /proxy/check-proxy` luôn trả về `200`: proxy không hoạt động cho ra `{ "success": false, "error": "…why…" }`.
