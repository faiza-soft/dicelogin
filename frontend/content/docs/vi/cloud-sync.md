---
title: Đồng bộ đám mây và sao lưu
description: Mở hồ sơ trên bất kỳ máy nào của đội mà vẫn đang đăng nhập.
section: Đội nhóm
order: 6.5
---

Khi một hồ sơ đóng, DiceLogin lưu phiên đăng nhập và dữ liệu trang của nó lên đám mây. Khi bất kỳ ai trong đội mở nó trên máy khác, bản sao đó được tải về trước — nên hồ sơ luôn mở ra ở trạng thái đã đăng nhập, dù mở ở đâu.

## Những gì được chuyển

| Có | Không |
|---|---|
| Cookie (phiên đăng nhập) | Bộ nhớ đệm (trình duyệt tự tạo lại) |
| Local storage, session storage, IndexedDB | Mật khẩu lưu trong trình duyệt — hãy dùng **Tài khoản** của hồ sơ |
| Bộ nhớ của tiện ích | Tệp tải về |
| Dấu trang và lịch sử | |

## Riêng tư ngay từ thiết kế

Mọi thứ được **mã hóa trên máy của bạn** bằng khóa riêng của đội trước khi tải lên. Máy chủ của chúng tôi chỉ giữ dữ liệu đã bị xáo trộn.

## Cách hoạt động

1. Bạn mở một hồ sơ. Nếu đám mây có bản mới hơn, DiceLogin tải về, kiểm tra và đặt nó vào đúng chỗ.
2. Bạn làm việc như bình thường.
3. Bạn đóng hồ sơ. DiceLogin lưu lại lên đám mây, rồi giải phóng hồ sơ cho đồng đội.

Nếu việc lưu không hoàn tất (ví dụ mất internet), DiceLogin sẽ thử lại vào lần tới hồ sơ được mở trên máy này.

## Sao lưu

Mở **⋯ → Sao lưu đám mây** để xem các lần lưu gần đây (thời gian, máy, người, dung lượng).

- **Sao lưu ngay** tạo một bản sao lưu được giữ cho đến khi bạn xóa.
- **Khôi phục** đặt một bản cũ hơn làm bản hiện tại — lần tới hồ sơ sẽ mở bằng bản đó, trên bất kỳ máy nào.
- Các lần lưu tự động được giữ theo gói của bạn; bản cũ hơn sẽ bị xóa.

## Tắt đồng bộ

*Quyền riêng tư → Đồng bộ đám mây → Chỉ trên máy này* giữ dữ liệu của hồ sơ trên một máy. Các hồ sơ được đặt xóa cookie khi đóng sẽ không được đồng bộ.

## Dung lượng

Mọi gói đều có dung lượng đám mây cho cả đội, kể cả gói Miễn phí (500 MB); dung lượng hiện trong **Sao lưu đám mây**, và trang [Bảng giá](/pricing) liệt kê mỗi gói được bao nhiêu. Trong thời gian ưu đãi ra mắt, mọi tài khoản đều có dung lượng của gói lớn nhất.

## Chuyển hồ sơ giữa các tài khoản

**Xuất** (chọn hồ sơ, hoặc ⋯ → *Xuất ra tệp*) lưu cài đặt, proxy và mật khẩu tài khoản — và tùy chọn cả cookie đã nhập — vào một tệp `.dicelogin` có mật khẩu. **Nhập** ở đầu danh sách hồ sơ sẽ thêm chúng vào đội bạn đang làm việc.

## Lịch sử

**⋯ → Lịch sử** liệt kê mọi thay đổi trong cài đặt của hồ sơ. *Khôi phục* đưa cài đặt cũ trở lại; cookie và dữ liệu duyệt web giữ nguyên.
