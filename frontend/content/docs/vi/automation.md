---
title: Lượt chạy, luồng, lịch và script
description: Để DiceLogin mở hồ sơ và làm cùng các bước trên nhiều hồ sơ, ngay bây giờ hoặc theo lịch.
section: Tự động hóa
order: 7
---

Trang **Tự động hóa** trong ứng dụng máy tính thực hiện công việc trên nhiều hồ sơ: mở chúng trong một lúc, chạy một *luồng* (các bước bạn dựng không cần code), hoặc chạy *script* của riêng bạn. Bạn có thể bắt đầu một lượt chạy ngay, hoặc đặt lịch.

## Tác vụ chạy ở đâu

Trình duyệt luôn chạy trên máy tính của bạn, không phải trên máy chủ của chúng tôi. Một máy chỉ nhận tác vụ khi **Chạy tác vụ trên máy này** được bật (trang Tự động hóa hoặc Cài đặt → Tự động hóa) và DiceLogin đang mở ở đó.

- **Tối đa … hồ sơ cùng lúc** đặt số hồ sơ máy đó xử lý cùng lúc.
- Máy còn trống dưới 1,5 GB bộ nhớ sẽ không nhận tác vụ mới cho đến khi bộ nhớ được giải phóng.
- Một lượt chạy có thể dành cho một máy, hoặc cho *bất kỳ máy nào của đội có chạy tác vụ*.

## Chạy trên nhiều hồ sơ

Trên trang **Hồ sơ**, chọn hồ sơ và chọn **Chạy…**:

- **Chạy luồng** hoặc **Chạy script**: mỗi hồ sơ mở ra, làm việc rồi đóng lại, trừ khi bạn bỏ chọn *Đóng mỗi hồ sơ khi xong*.
- **Cookie Robot**: mỗi hồ sơ ghé thăm một danh sách trang (xem bên dưới).
- **Mở hồ sơ**: chúng vẫn mở, hoặc đóng sau số phút bạn chọn.
- **Đóng hồ sơ**.

Theo dõi tiến độ trong **Tự động hóa → Lượt chạy**. Mỗi hồ sơ hiện *xong*, *lỗi* kèm lý do, *đang chạy*, *đang chờ* hoặc *bỏ lỡ*. Nhấn vào hồ sơ để xem nhật ký từng bước và các giá trị luồng đã đọc. **Hủy phần còn lại** dừng các hồ sơ chưa bắt đầu; các hồ sơ đang chạy dừng ở bước tiếp theo.

## Cookie Robot

Cookie Robot cho hồ sơ một chút lướt web bình thường: cookie và lịch sử từ các trang bạn chọn. Chọn hồ sơ, chọn **Cookie Robot** và nhập các trang, mỗi dòng một trang (tối đa 100). *Thêm trang phổ biến* sẽ điền các trang nổi tiếng.

- Nó mở từng trang, cuộn và đọc trong một khoảng thời gian ngẫu nhiên giữa hai giá trị bạn đặt, và có thể mở 1–5 trang con trên mỗi trang.
- Nó chỉ theo các liên kết cùng trang. Nó không điền gì, không bấm nút nào, và tránh các liên kết đăng xuất, xóa, mua hoặc tải xuống.
- Nó không trả lời câu hỏi về cookie ("Chấp nhận tất cả"), nên một số trang đặt ít cookie hơn.
- Trang không mở được sẽ bị bỏ qua. Kết quả cho thấy các trang đã ghé và cookie trước và sau.

Nó hoạt động trong hồ sơ DiceCore, và cả trong **Lịch**. Máy cần DiceLogin 0.2.0 trở lên để chạy nó.

## Luồng

Một luồng là danh sách các bước:

| Bước | Làm gì |
|---|---|
| Mở trang | đi tới một địa chỉ |
| Chờ phần tử | chờ đến khi có thứ gì đó trên trang |
| Nhấp | nhấp vào nó như chuột, tại vị trí của nó |
| Gõ chữ | nhấp vào ô và gõ từng phím một |
| Nhấn phím | Enter, Tab, Escape, mũi tên… |
| Cuộn | cuộn trang, hoặc cuộn tới một phần tử |
| Chờ (ngẫu nhiên) | tạm dừng một khoảng ngẫu nhiên giữa hai giá trị |
| Chụp màn hình | lưu ảnh trang trên máy đó |
| Đọc chữ | lưu chữ của một phần tử (hoặc một thuộc tính) làm giá trị |
| Nếu phần tử tồn tại | chạy một danh sách bước nếu có, danh sách khác nếu không |
| Lặp lại | chạy các bước nhiều lần (`{{i}}` là 1, 2, 3…) |
| Dừng | kết thúc luồng |

Phần tử được tìm bằng CSS selector, như `#login`, `button[type=submit]` hoặc `.price`. Văn bản có thể dùng biến:

- `{{profile.name}}` và `{{profile.id}}`
- các giá trị bạn truyền cho lượt chạy, dưới dạng dòng `name=value`
- các giá trị mà bước **Đọc chữ** đã lưu trước đó trong luồng

**Ghi lại thay vì gõ các bước:** trong trình soạn luồng, chọn một hồ sơ DiceCore đang mở và nhấn **Ghi**. Dùng trình duyệt như bình thường, rồi nhấn **Dừng và thêm bước**. Các trang bạn mở, cú nhấp, chữ bạn gõ và phím Enter sẽ thành các bước. Ô mật khẩu được lưu là `{{password}}`, không bao giờ là những gì bạn đã gõ; hãy nhập giá trị thật khi bắt đầu lượt chạy.

Luồng chạy trong hồ sơ DiceCore (Chrome). Chúng dùng cơ chế nhập liệu riêng của trình duyệt, nên trang chỉ thấy các cú nhấp và phím bấm bình thường. Ảnh chụp màn hình được lưu trong thư mục DiceLogin trên máy đó.

Chỉ dùng luồng trên những trang và tài khoản bạn được phép tự động hóa. Luồng không giải CAPTCHA.

## Lịch

**Tự động hóa → Lịch** mở hồ sơ, hoặc chạy một luồng, script hay Cookie Robot, vào các thời điểm đã đặt. Ví dụ: mỗi ngày trong tuần lúc 09:00 và 18:30, hoặc mỗi 6 giờ.

- Chọn hồ sơ, hoặc mọi hồ sơ trong một nhóm.
- Chọn múi giờ và máy sẽ chạy nó.
- Nếu vào giờ đó máy không chạy DiceLogin với tác vụ đã bật, sau 30 phút lượt chạy được đánh dấu **bỏ lỡ**. Nó không chạy muộn.

## Script

Script là các chương trình Node.js của riêng bạn, ví dụ với Puppeteer hoặc Playwright. Chúng nằm trong một thư mục trên mỗi máy (**Tự động hóa → Script → Mở thư mục script**) và không bao giờ được tải lên, nên một script chỉ chạy trên máy bạn đặt nó vào. `example.js` cho thấy những điều cơ bản. Cài `puppeteer-core` vào thư mục đó bằng `npm install puppeteer-core`.

Một script nhận được:

| | |
|---|---|
| `DICELOGIN_WS_ENDPOINT` | địa chỉ tự động hóa của hồ sơ đang mở |
| `DICELOGIN_PROTOCOL` | `cdp` (DiceCore) hoặc `webDriverBiDi` (DiceFox) |
| `DICELOGIN_PROFILE` | `{ "id", "name" }` |
| `DICELOGIN_VARS` | các giá trị của lượt chạy |
| `DICELOGIN_OUTPUT_DIR` | một thư mục cho các tệp nó tạo ra |

In ra một dòng `DICELOGIN_RESULT {"orders": 3}` để hiện kết quả trong lượt chạy.

Vì an toàn, script chỉ đọc và ghi được thư mục script, không thể khởi động chương trình khác, và bị dừng khi hết thời gian (10 phút trừ khi lượt chạy đặt khác).

## Từ API

Với khóa API có quyền **launch**, `POST /api/v1/runs` bắt đầu một lượt chạy, còn `/api/v1/flows` và `/api/v1/schedules` quản lý luồng và lịch (xem [API đám mây](/docs/api)). Webhook `run.finished` báo cho bạn khi mọi hồ sơ của một lượt chạy đã xong.
