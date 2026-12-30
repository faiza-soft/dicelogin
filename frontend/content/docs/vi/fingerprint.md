---
title: Thông số dấu vân tay và cập nhật engine
description: Mọi giá trị một trang web có thể đọc, DiceLogin đặt gì trong từng engine, và engine được cập nhật nhanh thế nào.
section: Cơ bản
order: 2.5
---

Một trang web nhận ra trình duyệt qua nhiều giá trị nhỏ cùng lúc: user-agent, màn hình, múi giờ, card đồ họa, cách nó vẽ hình. Một hồ sơ trông như một máy tính thật, riêng biệt khi các giá trị này **khớp với nhau và với proxy**. Một giá trị bịa ra không hợp với phần còn lại còn tệ hơn giá trị thật, nên DiceLogin chỉ đổi một giá trị khi có thể giữ mọi thứ nhất quán.

## Mỗi engine đặt gì

**DiceCore** là Chromium. **DiceFox** là Firefox; trên Windows, macOS và Linux, hồ sơ ở chế độ *Tự động* dùng [engine ẩn danh](/docs/profiles#dicefoxs-stealth-engine) của nó, đặt các giá trị ngay bên trong trình duyệt. *DiceFox tiêu chuẩn* là bản dùng cho phiên bản cố định và hồ sơ điện thoại.

| Giá trị | DiceCore | DiceFox ẩn danh | DiceFox tiêu chuẩn |
|---|---|---|---|
| User-agent và `navigator.platform` | Hệ thống của hồ sơ, phiên bản engine thật | Như vậy | Như vậy |
| Client Hints (`Sec-CH-UA`, `userAgentData`) | Khớp user-agent, đủ danh sách phiên bản | — (Firefox không có) | — |
| Múi giờ | Của proxy (hoặc đã chọn) | Của proxy (hoặc đã chọn) | Của máy này |
| Ngôn ngữ và `Accept-Language` | Quốc gia của proxy (hoặc đã chọn) | Như vậy | Như vậy |
| Vị trí (định vị) | Của proxy, bị chặn, hoặc của máy này | Như vậy | Như vậy |
| Địa chỉ WebRTC | Chỉ qua proxy (*Bảo vệ IP của tôi*) | Của proxy | Chỉ qua proxy |
| Màn hình và tỉ lệ điểm ảnh | Của hồ sơ (hoặc thật) | Từ một thiết bị thật | Của máy này |
| Số nhân CPU | Của hồ sơ | Của hồ sơ | Chỉ có thể giảm |
| Dung lượng bộ nhớ | Khi bật Bảo vệ | Từ một thiết bị thật | Firefox ẩn nó |
| Card đồ họa (nhà sản xuất và renderer WebGL) | Khi bật Bảo vệ: loại phổ biến cho hệ thống | Từ một thiết bị thật, kèm chi tiết WebGL | Thật |
| Canvas, hình WebGL, âm thanh | Khi bật Bảo vệ: thay đổi nhỏ, ổn định | Cách xử lý riêng của Firefox | Khi bật Bảo vệ: chế độ chống dò của Firefox |
| Phông chữ | Thật | Phông chữ của hệ thống trong hồ sơ | *Chỉ phông chữ chuẩn* ẩn các phông bạn đã cài |
| Giọng đọc | Khi bật Bảo vệ: giọng thường có của hệ thống | Từ một thiết bị thật | Thật |
| Camera và micro (trước khi trang yêu cầu) | Khi bật Bảo vệ: số lượng bạn chọn | Từ một thiết bị thật | Thật |
| Bắt tay TLS / HTTP2 | Của Chrome thật | Của Firefox thật | Của Firefox thật |
| `navigator.webdriver` | `false` | `false` | `false` |

Trang, khung và worker đều thấy cùng giá trị. Các giá trị tạo riêng cho hồ sơ giữ nguyên ở mọi lần truy cập; hồ sơ nhân bản sẽ có giá trị mới. Một ngoại lệ: giá trị canvas của engine ẩn danh DiceFox thay đổi mỗi lần mở hồ sơ.

Bắt tay TLS không bao giờ bị giả mạo: DiceCore *chính là* Chrome và DiceFox *chính là* Firefox, nên dấu vân tay mạng của chúng là thật với phiên bản trong user-agent.

## Cập nhật engine

Phiên bản trình duyệt cũ là một trong những điều dễ bị trang web nhận ra nhất, nên DiceLogin tự giữ engine luôn mới:

- **DiceCore** kiểm tra Chrome ổn định mới ngay sau khi DiceLogin khởi động và sau đó mỗi 12 giờ. Nó dùng bản dựng Chrome for Testing chính thức của Google, ra cùng mỗi bản Chrome ổn định, nên phiên bản mới thường đến máy bạn ngay trong ngày. Bản vá bảo mật cho các phiên bản cũ bạn vẫn dùng cũng được tải về.
- **DiceFox** được cập nhật theo cùng cách sau khi đã được dùng trên máy, và engine ẩn danh của nó theo sát mỗi bản phát hành mới của [Camoucat](https://github.com/daijro/camoucat).
- Hồ sơ ở chế độ **Tự động** mở bằng engine mới nhất ở lần khởi động tới. Hồ sơ có phiên bản cố định thì giữ nguyên.
- Engine không được dùng trong 30 ngày sẽ bị gỡ, trừ bản mới nhất.

DiceLogin hỏi trước khi tải một phiên bản chính mới; các bản sửa lỗi cho phiên bản bạn đang có được tải tự động. Trong **Cài đặt → Engine trình duyệt**, bạn có thể chọn cập nhật hoàn toàn tự động hoặc không cập nhật trong nền.

## Kết quả kiểm thử

Mỗi thay đổi của DiceLogin, và mỗi thứ Hai với Chrome và Firefox mới nhất, đều chạy trình duyệt DiceCore và DiceFox thật trên Windows, macOS và Linux và kiểm tra những gì một trang, một Worker và một iframe mới báo về: user-agent và Client Hints, nền tảng, ngôn ngữ, màn hình, CPU và bộ nhớ, múi giờ sau proxy, và `navigator.webdriver` đã tắt. Kết quả mỗi lần chạy, kèm ngày và từng mục kiểm tra, được công khai trong phần tóm tắt job của [CI của DiceLogin](https://github.com/faiza-soft/dicelogin/actions/workflows/ci.yml), còn bản thân bài kiểm thử nằm trong [`desktop/e2e/launcher.e2e.ts`](https://github.com/faiza-soft/dicelogin/blob/main/desktop/e2e/launcher.e2e.ts). [Báo cáo dấu vân tay hằng tháng](/fingerprint-report) (tiếng Anh) tóm tắt các kết quả này và thêm các trang kiểm tra công khai.

## Tự kiểm tra

Mở [kiểm tra dấu vân tay](/check) trong một hồ sơ để xem các trang đọc được gì. Các bài kiểm tra công khai như BrowserLeaks, CreepJS và Pixelscan cũng dùng được; hãy so sánh với cùng một proxy, vì múi giờ, ngôn ngữ và địa chỉ WebRTC phụ thuộc vào nó.
