---
title: Local API
description: Khởi động và dừng hồ sơ từ script của bạn với Puppeteer, Playwright hoặc Selenium.
section: Tự động hóa
order: 8
---

## Bật lên

Ứng dụng DiceLogin trên máy tính → **Cài đặt → Tự động hóa → Local API**. Mặc định nó tắt. Khi bật, nó lắng nghe tại `http://127.0.0.1:17900` (có thể đổi cổng) và chỉ các chương trình trên cùng máy tính mới truy cập được.

Mỗi yêu cầu cần khóa API trên trang đó:

```http
Authorization: Bearer <API key>
```

DiceLogin phải đang mở và đã đăng nhập. Yêu cầu chạy trong đội đang được chọn trong ứng dụng, với vai trò và quyền truy cập nhóm của bạn, và dùng cùng cơ chế khóa hồ sơ như ứng dụng (hồ sơ đang mở trên máy khác sẽ trả về `409` trừ khi bạn gửi `"force": true`).

## Endpoint

| Phương thức | Đường dẫn | Body / query | Trả về |
|---|---|---|---|
| GET | `/api/v1/status` | — | `version`, `signedIn` |
| GET | `/api/v1/profiles` | `?group=<name or id>&q=<text>` | `profile_id`, `name`, `browser`, `os`, `group`, `tags`, `proxy`, `running_here`, `open_on` |
| POST | `/api/v1/browser/start` | `{ "profile_id": "...", "force": false, "headless": false, "pin": "1234" }` | `ws_endpoint`, `debug_port`, `protocol` (`cdp` cho DiceCore, `webDriverBiDi` cho DiceFox); `already_open: true` nếu API đã khởi động nó |
| POST | `/api/v1/browser/stop` | `{ "profile_id": "..." }` | `stopped` |
| GET | `/api/v1/browser/status` | `?profile_id=...` | `running`, `ws_endpoint`, `protocol` |

**Tạo, sửa và xóa** — được chuyển tới DiceLogin bằng tài khoản của bạn, nên vai trò của bạn trong đội và giới hạn của gói đều được áp dụng. Body giống như [API đám mây](/docs/api).

| Phương thức | Đường dẫn |
|---|---|
| POST | `/api/v1/profiles` |
| GET, PATCH, DELETE | `/api/v1/profiles/{id}` |
| GET | `/api/v1/profiles/{id}/activity` |
| GET, POST | `/api/v1/groups` |
| PATCH, DELETE | `/api/v1/groups/{id}` |
| GET, POST | `/api/v1/proxies` |
| PATCH | `/api/v1/proxies/{id}` |
| POST | `/api/v1/proxies/bulk-delete` |

**Headless:** `"headless": true` mở hồ sơ không có cửa sổ. User-agent, proxy, múi giờ và các cài đặt khác giống như khi có cửa sổ. Hồ sơ headless hiển thị là *Đang chạy (headless)* trong ứng dụng.

Phản hồi có dạng `{ "success": true, "data": ... }` hoặc `{ "success": false, "error": { "code", "message" } }`.

| Trạng thái | Mã | Ý nghĩa |
|---|---|---|
| 401 | `UNAUTHORIZED` | thiếu hoặc sai khóa API |
| 403 | `FORBIDDEN` | gọi từ một trang web, hoặc với host khác 127.0.0.1 / localhost |
| 409 | `OPEN_ON_ANOTHER_COMPUTER` | có người đang mở hồ sơ này; thử lại với `"force": true` để giành lấy |
| 409 | `OPEN_WITHOUT_AUTOMATION` | hồ sơ được mở thủ công trong DiceLogin; hãy dừng nó trước |
| 423 | `PIN_REQUIRED` | hồ sơ có PIN; gửi nó dưới dạng `"pin": "1234"` trong yêu cầu khởi động |
| 403 | `WRONG_PIN` | PIN không đúng |
| 429 | `PIN_LOCKED` | sai PIN 5 lần; chờ 15 phút |
| 422 | `LAUNCH_FAILED` | không khởi động được trình duyệt (ví dụ proxy không hoạt động) |
| 503 | `APP_NOT_READY` | DiceLogin chưa mở hoặc chưa đăng nhập |

## Khởi động hồ sơ

Khởi động hồ sơ trả về `ws_endpoint` (và `debug_port`) để script của bạn kết nối:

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

## Điều khiển bằng script

Kết nối tới hồ sơ đang chạy — đừng khởi chạy trình duyệt mới. Cookie, phiên đăng nhập, proxy và dấu vân tay của nó đã sẵn sàng.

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

## Dừng hồ sơ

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

## Hồ sơ DiceFox (Firefox)

DiceFox được điều khiển bằng **WebDriver BiDi**: `protocol` là `webDriverBiDi` và `ws_endpoint` có dạng `ws://127.0.0.1:PORT/session`.

```js [Puppeteer]
import puppeteer from "puppeteer-core";

const browser = await puppeteer.connect({ browserWSEndpoint: data.ws_endpoint, protocol: "webDriverBiDi" });
```

Selenium 4 có thể dùng cùng endpoint qua hỗ trợ BiDi. Playwright không điều khiển được DiceFox: nó chỉ chạy với Firefox đã vá riêng của nó. Hãy dùng hồ sơ DiceCore với Playwright.

## Giới hạn

- Cổng tự động hóa mà trình duyệt mở được gắn với 127.0.0.1 và chỉ tồn tại khi hồ sơ đó đang chạy.
- Để mở hồ sơ từ máy khác, hãy dùng [API đám mây](/docs/api) khi đã bật điều khiển từ xa. Script điều khiển trình duyệt vẫn chạy trên máy này.
