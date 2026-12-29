---
title: Đội và vai trò
description: Mời mọi người và quyết định mỗi người được làm gì.
section: Đội nhóm
order: 6
---

Tài khoản của bạn chính là đội của bạn. Mời mọi người qua email; họ đăng nhập bằng tài khoản DiceLogin của mình và chấp nhận lời mời.

## Vai trò

| Vai trò | Được làm |
|---|---|
| Owner | Mọi thứ, kể cả thanh toán. Đó là bạn. |
| Admin | Quản lý mọi hồ sơ, nhóm, proxy, tiện ích và thành viên (trừ các admin khác) |
| Manager | Tạo, sửa và mở hồ sơ trong nhóm của mình |
| Member | Mở hồ sơ trong nhóm của mình |

## Quyền truy cập nhóm

Khi mời một Manager hoặc Member, hãy chọn những nhóm họ được thấy. Owner và Admin luôn thấy mọi thứ.

## Giới hạn hồ sơ cho một thành viên

Để một người không tạo quá nhiều hồ sơ, mở **Sửa** ở một Manager hoặc Admin trong **Đội** và đặt **Giới hạn hồ sơ**. Khi đó họ chỉ tạo (hoặc sao chép) được chừng đó hồ sơ trong đội của bạn. Hồ sơ trong thùng rác không được tính, và bạn là Owner thì không bao giờ bị giới hạn. Để trống nếu không đặt giới hạn riêng; giới hạn của gói vẫn áp dụng cho cả đội. Danh sách thành viên cho thấy mỗi người đã tạo bao nhiêu. Hồ sơ khôi phục từ thùng rác cũng được tính: nếu việc đó khiến ai vượt giới hạn, hãy nâng giới hạn trước.

## Thành viên được làm gì

Trong cùng cửa sổ **Sửa**, mục **Họ được phép** có hai công tắc cho Manager hoặc Admin:

- **Xóa hồ sơ**: chuyển hồ sơ vào thùng rác, và (với Admin) dọn thùng rác.
- **Xuất hồ sơ và cookie**: xuất hồ sơ ra tệp, xuất hoặc sao chép cookie, và gửi hồ sơ sang tài khoản DiceLogin khác.

Với thành viên mới, cả hai đều bật. Tắt một công tắc thì các nút tương ứng biến mất với họ, và DiceLogin từ chối nếu họ thử cách khác. Admin không thể trao cho Manager quyền mà chính họ không có. Không thể ẩn mật khẩu proxy khỏi thành viên: ứng dụng cần chúng để mở hồ sơ.

## Địa chỉ IP được phép

Để thành viên chỉ làm việc từ văn phòng hoặc VPN của bạn, thêm địa chỉ ở **Đội → Địa chỉ IP được phép**: mỗi dòng một địa chỉ (`203.0.113.7`) hoặc một dải (`203.0.113.0/24`). **Thêm IP của tôi** sẽ thêm địa chỉ bạn đang dùng. Từ bất kỳ nơi nào khác, thành viên không thể mở hay thấy hồ sơ của đội, và ứng dụng chuyển họ về không gian làm việc của riêng họ kèm lời giải thích. Để trống danh sách để cho phép mọi địa chỉ.

Chỉ Owner mới đổi được danh sách này, và Owner không bao giờ bị nó chặn.

## Làm việc ở nhiều đội

Nếu bạn được mời vào các đội khác, hãy chuyển giữa chúng bằng bộ chuyển đội. Mỗi đội có hồ sơ riêng, và vai trò của bạn ở mỗi đội có thể khác nhau.

## Khóa hồ sơ

Hồ sơ đang mở được khóa cho người đã mở nó. Người khác thấy ai đang dùng. Nếu máy tính bị tắt mà không đóng DiceLogin, khóa tự gỡ sau khoảng một phút rưỡi.

## PIN của hồ sơ {#profile-pin}

Owner, Admin và Manager có thể bảo vệ hồ sơ bằng mã PIN 4 đến 8 chữ số: trong danh sách hồ sơ, mở menu **⋯** của hồ sơ và chọn **Bảo vệ bằng PIN**. Sau đó, bất kỳ ai mở, xuất, nhân bản hồ sơ hoặc đọc cookie của nó đều phải nhập PIN trước — trên mọi máy tính. PIN đúng được ghi nhớ 8 giờ trong ứng dụng đó. Sau 5 lần nhập sai, người đó phải đợi 15 phút.

Manager cần PIN hiện tại để đổi hoặc gỡ nó. **Owner** và **Admin** của đội có thể đổi hoặc gỡ PIN mà không cần biết nó, nên quên PIN không bao giờ là ngõ cụt.

PIN quyết định ai được mở hồ sơ. Nó không mã hóa dữ liệu của hồ sơ.

## Mức sử dụng

Owner và Admin xem được **Tài khoản → Mức sử dụng**: hồ sơ được mở bao lâu mỗi ngày, những hồ sơ dùng nhiều nhất và ai đã mở chúng, trong 7, 30 hoặc 90 ngày gần nhất. **CSV** tải về mọi phiên (hồ sơ, người, máy tính, giờ mở, giờ đóng, số phút).

## Nhật ký hoạt động

Owner và Admin có thể xem ai đã tạo, mở, đổi hoặc xóa gì — và khi nào — ở trang **Nhật ký hoạt động**.
