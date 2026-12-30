---
title: Dòng lệnh (CLI)
description: Quản lý hồ sơ, proxy và lượt chạy từ terminal hoặc shell script.
section: Tự động hóa
order: 8.5
---

`dicelogin` là một công cụ dòng lệnh nhỏ cho [API đám mây](/docs/api) và [Local API](/docs/local-api). Dùng nó trong terminal, shell script, cron job hoặc CI. Nó chỉ cần Node.js 18 trở lên.

> **Chưa phát hành.** Công cụ dòng lệnh chưa có trên npm nên hiện chưa thể cài đặt. Trang này cho thấy cách nó sẽ hoạt động. Trong lúc chờ, hãy dùng [API đám mây](/docs/api) hoặc [Local API](/docs/local-api).

## Đăng nhập

```bash
dicelogin login
```

`login` hỏi khóa API: hãy tạo một khóa trong **Tài khoản → API và webhook** với các quyền bạn cần. Khóa được kiểm tra, rồi lưu trong `~/.dicelogin/cli.json`, chỉ bạn mới đọc được. `dicelogin logout` sẽ quên nó.

Trong script và CI, hãy đặt khóa trong biến môi trường:

```bash
export DICELOGIN_KEY=dl_live_...
dicelogin profiles
```

## Hồ sơ

Một hồ sơ được gọi bằng id hoặc số của nó, như `#12`.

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

`--browser` là `dicecore` (Chromium) hoặc `dicefox` (Firefox); `--os` là `windows`, `mac`, `linux`, `android` hoặc `ios`. Mọi thứ bạn bỏ trống nhận giá trị mặc định của DiceLogin, như trong ứng dụng. `--proxy` nhận `type://user:pass@host:port`, `host:port` hoặc `host:port:user:pass`; `--saved-proxy <id>` dùng một proxy trong danh sách của bạn.

## Mở và đóng hồ sơ

Trên **máy này** (ứng dụng máy tính đang mở, **Cài đặt → Local API** đã bật):

```bash
dicelogin profiles start '#12' --local
# Started — DevTools: ws://127.0.0.1:9333/devtools/browser/...
dicelogin profiles stop '#12' --local
```

Địa chỉ nó in ra là nơi Puppeteer, Playwright hoặc Selenium kết nối tới; xem [Local API](/docs/local-api). Local API có khóa riêng trong ứng dụng; hãy truyền nó bằng `--local-key` hoặc `DICELOGIN_LOCAL_KEY` nếu nó khác khóa đám mây của bạn.

Trên **máy khác** đang chạy DiceLogin với *Cho phép điều khiển từ xa* đã bật:

```bash
dicelogin devices                                    # connected computers
dicelogin profiles start '#12' --device <device id> --headless
dicelogin profiles stop '#12'
```

## Proxy, nhóm và tự động hóa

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

## Mọi lệnh gọi khác

`dicelogin api` gửi bất kỳ yêu cầu nào tới API đám mây, hoặc với `--local` tới Local API, và in ra câu trả lời JSON:

```bash
dicelogin api GET /templates
dicelogin api PATCH /profiles/<id> --data '{"remark":"checked"}'
dicelogin api POST /groups --data @group.json
```

[Tài liệu tham khảo API](/docs/api) liệt kê mọi đường dẫn.

## Tùy chọn và mã thoát

| Tùy chọn | Biến môi trường | |
|---|---|---|
| `--json` | | In JSON thay vì bảng |
| `--key` | `DICELOGIN_KEY` | Khóa API đám mây |
| `--local-key` | `DICELOGIN_LOCAL_KEY` | Khóa Local API, nếu khác |
| `--api-url` | `DICELOGIN_API_URL` | Mặc định `https://api.dicelogin.com/api/v1` |
| `--local-url` | `DICELOGIN_LOCAL_URL` | Mặc định `http://127.0.0.1:17900/api/v1` |

Lệnh kết thúc với `0` khi thành công, `1` khi API từ chối hoặc không kết nối được (thông báo cho biết lý do), và `2` khi bản thân lệnh sai. Mỗi lệnh gọi được tính vào số yêu cầu mỗi phút của khóa, như mọi lệnh gọi API.
