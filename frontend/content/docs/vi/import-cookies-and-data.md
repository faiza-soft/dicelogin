---
title: Nhập hồ sơ, cookie và dữ liệu trình duyệt
description: Chuyển hồ sơ từ AdsPower, Dolphin Anty, GoLogin và các công cụ khác, cùng phiên đăng nhập sẵn có vào một hồ sơ.
section: Cơ bản
order: 4
---

## Hồ sơ từ công cụ khác

Chuyển từ AdsPower, Dolphin Anty, GoLogin, Multilogin hay một trình duyệt antidetect khác? Hãy xuất danh sách hồ sơ ở đó ra Excel (`.xlsx`), CSV hoặc TXT, rồi trong DiceLogin vào **Hồ sơ → Nhập → Từ AdsPower, Dolphin Anty, GoLogin hoặc công cụ khác**.

Dòng đầu phải là tên cột. DiceLogin nhận ra các tên quen thuộc mà mỗi công cụ dùng (`name`, `remark`, `group`, `proxy`, `proxy_host`, `proxy_port`, `domain_name`, `username`, `fakey`, `cookie`, `user_agent` và nhiều tên khác). Nó đọc:

| Cột | Trở thành |
|---|---|
| Tên, Ghi chú, Nhóm, Thẻ | Tên, ghi chú, nhóm (tạo mới nếu chưa có) và thẻ của hồ sơ |
| OS / Hệ thống, Trình duyệt | Windows, macOS, Linux, Android hoặc iOS; DiceCore, hoặc DiceFox cho hồ sơ dựa trên Firefox |
| Proxy (`socks5://user:pass@host:port`, `host:port:user:pass`), hoặc loại / host / cổng / user / mật khẩu proxy | Proxy của hồ sơ |
| Trang tài khoản, Tên đăng nhập, Mật khẩu, Khóa 2FA | Một tài khoản đã lưu, và trang đó làm trang khởi động |
| Trang khởi động, Cookie, User-agent | Giữ nguyên trong hồ sơ. Định dạng cookie nào bên dưới cũng được |

Trước khi nhập, bạn thấy từng dòng, và các dòng có vấn đề (như proxy thiếu cổng) bị bỏ qua kèm lý do. Mọi thứ tệp không nêu — dấu vân tay, màn hình, phông chữ — dùng cài đặt riêng của DiceLogin. Tối đa 1.000 hồ sơ mỗi tệp. **Mẫu** lưu một tệp CSV đủ mọi cột, sẵn để điền.

Không đọc được tệp Excel cũ (`.xls`): hãy lưu chúng thành `.xlsx` hoặc CSV trước.

### Trực tiếp từ GoLogin hoặc AdsPower

Hai công cụ này không cần tệp: trong cùng cửa sổ Nhập, ở mục **Hoặc trực tiếp từ ứng dụng**, chọn công cụ và nhấn **Tải**. Hồ sơ sẽ vào cùng bản xem trước như khi nhập tệp.

- **GoLogin**: dán API token (GoLogin → Settings → API). Tên, ghi chú, thẻ, thư mục, hệ thống, user-agent và proxy sẽ được đọc. Không mang theo được proxy riêng của GoLogin.
- **AdsPower**: AdsPower phải đang mở trên máy này. Chỉ thêm khóa API nếu Local API của AdsPower yêu cầu. Tên, ghi chú, nhóm, proxy và tài khoản đã lưu (trang, tên đăng nhập, mật khẩu, khóa 2FA) sẽ được đọc.

Đánh dấu **Cả cookie** để mang theo cookie của từng hồ sơ. AdsPower trả cookie mỗi giây một hồ sơ, nên danh sách dài sẽ mất chút thời gian. Không có gì bị thay đổi trong công cụ kia, và token không được lưu lại. Với Dolphin Anty, Multilogin và các công cụ khác, hãy xuất tệp như trên.

## Cookie

Dán hoặc tải lên cookie khi tạo hoặc sửa hồ sơ. DiceLogin đọc các định dạng xuất phổ biến:

| Định dạng | Đến từ |
|---|---|
| Danh sách JSON | Cookie-Editor, EditThisCookie, Puppeteer |
| JSON có `cookies` | Playwright storage state |
| Base64 JSON | Một trong các JSON trên, viết dạng base64 |
| `cookies.txt` | Định dạng Netscape, nhiều công cụ |

Cookie được thêm vào hồ sơ ở lần mở tới. Tối đa 3.000 cookie mỗi hồ sơ.

> Cookie là chìa khóa đăng nhập. Chỉ nhập cookie của tài khoản thuộc về bạn hoặc bạn được phép dùng.

## Xem, sửa và xuất cookie

Trong danh sách hồ sơ, mở **⋯ → Cookie**. Bạn thấy cookie của hồ sơ trên máy này, nhóm theo trang. Bạn có thể:

- đổi giá trị hoặc ngày hết hạn, xóa một cookie hoặc cả một trang, hoặc thêm cookie
- **Xuất** chúng dưới dạng JSON (Cookie-Editor), Base64 JSON, `cookies.txt` (Netscape) hoặc Playwright storage state — hoặc **Sao chép** cùng nội dung đó để dán ở nơi khác. Tìm một trang trước (như `facebook.com`) để chỉ xuất hoặc sao chép cookie của nó: danh sách ngắn hơn nhiều

Cách này dùng được khi hồ sơ đang mở hay đã đóng. Với hồ sơ DiceFox, hãy đóng hồ sơ trước khi lưu thay đổi. Mọi lần xuất và sao chép đều được ghi vào nhật ký hoạt động của đội.

### Nhiều hồ sơ cùng lúc

Chọn hồ sơ trong danh sách và nhấn **Cookie** trên thanh phía trên.

- **Xuất** lưu một tệp JSON chứa cookie của từng hồ sơ. Gõ một trang (như `facebook.com`) để chỉ lấy cookie của trang đó.
- **Nhập** nhận lại tệp đó, và mỗi hồ sơ lại có cookie của riêng mình. Hoặc dán bất kỳ danh sách cookie nào (hay mở một tệp JSON), và nó được thêm vào mọi hồ sơ đã chọn. Cookie sẵn có vẫn được giữ; cookie trùng trang, đường dẫn và tên sẽ bị thay thế.

Hồ sơ có PIN sẽ hỏi PIN. Hồ sơ DiceFox phải được đóng khi nhập. Nếu một hồ sơ không đọc hoặc ghi được, cửa sổ sẽ cho biết hồ sơ nào và vì sao, còn các hồ sơ khác vẫn tiếp tục.

## Dữ liệu từ thư mục của trình duyệt khác

Bạn có thể sao chép thư mục dữ liệu của một hồ sơ trình duyệt sẵn có vào một hồ sơ DiceLogin. Hãy đóng hồ sơ trước, rồi chọn thư mục để nhập. DiceLogin cho thấy những gì đã sao chép và những gì bỏ qua.
