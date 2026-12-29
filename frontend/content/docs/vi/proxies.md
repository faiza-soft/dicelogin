---
title: Proxy
description: Cho mỗi hồ sơ một đường mạng riêng.
section: Cơ bản
order: 3
---

DiceLogin dùng được các proxy bạn đang có. Hỗ trợ **HTTP**, **HTTPS**, **SOCKS5**, **SOCKS4** và **SSH**, có hoặc không có tên đăng nhập và mật khẩu (SOCKS4 không có mật khẩu — chỉ có user id).

## Đặt proxy cho một hồ sơ

Trong cài đặt của hồ sơ, mở **Proxy**, chọn loại, rồi nhập host, cổng và — nếu cần — tên đăng nhập và mật khẩu. Dùng **Kiểm tra** để xem proxy có phản hồi không và các trang sẽ thấy địa chỉ IP nào.

## Proxy đã lưu

Trang **Proxy** giữ một danh sách để dùng lại:

- **Thêm** một proxy, hoặc **Nhập** nhiều proxy cùng lúc bằng cách dán danh sách.
- **Kiểm tra** proxy để xem cái nào hoạt động. Kết quả cho thấy IP thoát, thành phố và quốc gia, tốc độ phản hồi, nhà cung cấp (ISP) và địa chỉ trông giống dân cư, di động hay trung tâm dữ liệu. Nó cũng hỏi các danh sách spam nổi tiếng (SpamCop, Barracuda, UCEPROTECT, PSBL, Spamhaus) về IP đó và cho biết nó có bị biết là proxy hoặc VPN không — nhiều trang không tin IP nằm trong danh sách spam, nên hãy chọn IP khác cho tài khoản quan trọng.
- **Đổi IP**: nếu nhà cung cấp cho bạn liên kết xoay IP, hãy thêm nó vào proxy dưới dạng *Liên kết đổi IP*. Nút xoay sẽ gọi nó từ máy bạn và kiểm tra lại proxy để bạn thấy địa chỉ mới.
- **Gán** một proxy đã lưu cho nhiều hồ sơ trong một bước.

Danh sách dán vào có thể dùng các định dạng sau, mỗi dòng một proxy:

```
host:port
host:port:username:password
username:password@host:port
socks5://username:password@host:port
socks4://host:port
ssh://username:password@host:22
```

## Proxy SSH

Bất kỳ máy chủ nào bạn đăng nhập được bằng SSH đều dùng được làm proxy — một VPS rẻ là đủ. Chọn **SSH**, nhập máy chủ, cổng (thường là 22), tên người dùng và mật khẩu. Để đăng nhập bằng khóa, dán khóa riêng (toàn bộ đoạn `-----BEGIN … PRIVATE KEY-----`) vào ô mật khẩu; khóa có passphrase không được hỗ trợ. Máy chủ phải cho phép chuyển tiếp TCP (`AllowTcpForwarding yes`, mặc định).

Khi hồ sơ mở, DiceLogin giữ một kết nối SSH cho nó và cho lưu lượng của trình duyệt đi qua đó, giống như `ssh -D`. Nếu kết nối bị ngắt, hồ sơ mất internet chứ không quay về mạng của bạn.

## Proxy dự phòng

Trong cài đặt **Mạng** của hồ sơ, bạn có thể thêm tối đa năm proxy đã lưu làm **dự phòng**. Khi hồ sơ mở, DiceLogin kiểm tra proxy của nó trước; nếu không phản hồi, proxy dự phòng đầu tiên phản hồi sẽ được dùng, và bạn được báo là cái nào. Nếu không cái nào phản hồi, hồ sơ không mở — nó không bao giờ quay về kết nối của chính bạn.

## Khi hồ sơ đang mở

- **Dữ liệu đã dùng** — danh sách hồ sơ cho thấy mỗi hồ sơ đang mở đã gửi và nhận bao nhiêu dữ liệu qua proxy. Hữu ích với proxy dân cư tính theo lưu lượng.
- **IP thay đổi** — cứ hai phút DiceLogin hỏi proxy đang thoát ở đâu. Nếu địa chỉ đổi (proxy xoay, hoặc nhà cung cấp kết nối lại), bạn sẽ nhận cảnh báo kèm nút đóng hồ sơ.

## Nên biết

- Mật khẩu proxy được lưu ở dạng mã hóa. Trình duyệt không bao giờ thấy chúng — DiceLogin kết nối proxy thay cho nó.
- Hồ sơ không có proxy dùng kết nối internet bình thường của bạn.
- Với *Khớp với proxy*, múi giờ, vị trí và ngôn ngữ lấy theo nơi đặt proxy. DiceLogin hỏi một dịch vụ định vị qua proxy khi hồ sơ mở; nếu không được, bạn thấy cảnh báo và lần đó dùng giá trị của máy tính.
- Để **WebRTC** ở chế độ *Bảo vệ* để WebRTC không thể lộ IP thật của bạn bên cạnh proxy.
- **DNS**: khi có proxy, tên trang được proxy phân giải, không phải máy bạn. DiceLogin cũng chặn phân giải cục bộ trong trình duyệt, nên một sơ suất cũng không làm lộ các trang bạn truy cập.
- **IPv6**: mọi lưu lượng trang đi qua proxy, nên địa chỉ IPv6 của bạn không được dùng. Nếu proxy chỉ có IPv4, các trang chỉ thấy IPv4.
