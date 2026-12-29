---
title: Bắt đầu
description: Cài DiceLogin, đăng nhập và mở hồ sơ đầu tiên của bạn.
section: Cơ bản
order: 1
---

## Cài đặt

Tải trình cài đặt cho máy của bạn tại [trang tải về](/download) — trang sẽ tự chọn đúng bản cho bạn.

**Windows**

1. Chạy `DiceLogin-Setup-….exe`. Nếu Windows SmartScreen hiện cảnh báo, chọn **More info → Run anyway**.
2. DiceLogin tự mở khi cài xong.

**macOS**

1. Chọn tệp cho máy Mac của bạn: **Apple silicon** (M1 trở lên) hoặc **Intel**. Không chắc? Menu Apple → **Giới thiệu về máy Mac này** sẽ cho biết chip.
2. Mở tệp `.dmg` và kéo **DiceLogin** vào **Applications**.
3. Mở DiceLogin từ Applications. Lần đầu, nếu macOS báo không thể kiểm tra ứng dụng, hãy mở **Cài đặt hệ thống → Quyền riêng tư & Bảo mật** và chọn **Vẫn mở**.

**Linux**

- **AppImage** (mọi bản phân phối): cấp quyền chạy bằng `chmod +x DiceLogin-*.AppImage`, rồi chạy nó. Nó tự cập nhật.
- **Debian / Ubuntu**: `sudo apt install ./DiceLogin-*-amd64.deb`, rồi mở DiceLogin từ danh sách ứng dụng.

Bạn không cần cài trình duyệt. DiceLogin tự tải các engine của mình — DiceCore (Chromium) và DiceFox (Firefox) — vào lần đầu một hồ sơ cần đến, và cập nhật chúng trong nền. Bạn có thể xem chúng ở **Cài đặt → Engine trình duyệt**.

## Đăng nhập

Đăng nhập bằng tài khoản DiceLogin. Chưa có tài khoản? Chọn **Đăng ký**, nhập email, rồi nhập mã 6 chữ số chúng tôi gửi cho bạn.

> Mỗi lần đăng nhập sẽ hiện thành một thiết bị trong tài khoản của bạn. Bạn có thể đăng xuất các thiết bị lạ ở **Tài khoản → Thiết bị**.

## Tạo hồ sơ đầu tiên

1. Chọn **Hồ sơ mới**.
2. Đặt một cái tên dễ nhận ra, ví dụ theo tài khoản hoặc khách hàng.
3. Chọn engine trình duyệt — **DiceCore** (Chromium) hoặc **DiceFox** (Firefox).
4. Thêm proxy nếu bạn dùng. Xem [Proxy](/docs/proxies).
5. Lưu, rồi chọn **Mở**.

Hồ sơ mở ra trong một cửa sổ trình duyệt riêng. Đăng nhập vào các trang bạn cần — lần sau mở hồ sơ, bạn vẫn đang đăng nhập.

## Tiếp theo

- Sắp xếp hồ sơ gọn gàng bằng [nhóm và thẻ](/docs/groups-and-tags).
- Mời đội của bạn: [Đội và vai trò](/docs/team).
- Tự động hóa bằng [Local API](/docs/local-api).
