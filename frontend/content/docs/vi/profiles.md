---
title: Hồ sơ trình duyệt
description: Những gì một hồ sơ giữ riêng, và các cài đặt bạn có thể thay đổi.
section: Cơ bản
order: 2
---

Một hồ sơ là một trình duyệt riêng. Nó có cookie, bộ nhớ cục bộ, bộ nhớ đệm, lịch sử, trang đã lưu và tiện ích mở rộng của riêng mình. Hai hồ sơ không dùng chung bất cứ thứ gì.

## Engine trình duyệt

| Engine | Dựa trên | Phù hợp cho |
|---|---|---|
| DiceCore | Chromium | Hầu hết các trang; tự động hóa với Local API |
| DiceFox | Firefox | Khi bạn muốn một trình duyệt Firefox |

Engine được chọn khi tạo hồ sơ. DiceCore là engine Chromium và DiceFox là engine Firefox. DiceLogin tự tải cả hai và giữ chúng luôn mới; mỗi hồ sơ vẫn có dữ liệu hoàn toàn riêng. Để phiên bản ở **Tự động** để luôn dùng bản mới nhất, hoặc chọn một phiên bản cố định.

### Phiên bản trình duyệt (engine DiceCore)

Hồ sơ ở **Tự động** dùng engine DiceCore mới nhất trên máy mà nó được mở; nếu chưa có, DiceLogin sẽ tải bản ổn định trước. Engine được cập nhật ở chế độ nền. Để dùng Chrome đã cài trên máy, hãy bật *Dùng Chrome và Firefox đã cài trên máy này* trong **Cài đặt → Engine trình duyệt**. Để chạy một phiên bản chính xác, hãy tải nó trong **Cài đặt → Engine trình duyệt** (bản dựng Chrome for Testing chính thức của Google) và chọn nó ở mục *Phiên bản* của hồ sơ. User-agent luôn hiển thị phiên bản thực sự đang chạy, nên chúng không bao giờ lệch nhau.

> Hồ sơ đã mở một lần bằng Chrome mới hơn không thể quay về bản cũ — Chrome từ chối dữ liệu của mình khi chạy phiên bản cũ hơn.

### Engine ẩn danh của DiceFox {#dicefoxs-stealth-engine}

Hồ sơ DiceFox Windows, macOS hoặc Linux ở **Tự động** sẽ mở bằng engine ẩn danh của DiceFox. Đó là một Firefox đặt dấu vân tay ngay bên trong trình duyệt, không phải bằng script mà trang web có thể tìm thấy:

- múi giờ, vị trí và ngôn ngữ khớp với proxy
- màn hình, số nhân CPU, card đồ họa (kèm các chi tiết WebGL thuộc về nó), phông chữ, giọng đọc, danh sách camera và micro
- địa chỉ WebRTC hiển thị: địa chỉ của proxy

Trang, khung và worker đều thấy cùng giá trị. Thiết bị được lấy từ máy tính thật, nên các bộ phận của nó khớp với nhau, và hồ sơ giữ nguyên nó mỗi lần mở. Nó chỉ thay đổi khi bạn đổi hệ thống, CPU hoặc màn hình của hồ sơ.

Engine này là [Camoucat](https://github.com/daijro/camoucat), một Firefox mã nguồn mở (MPL-2.0). Nó nặng khoảng 1,3 GB vì mang theo phông chữ của cả ba hệ thống. Nó được tải về lần đầu khi một hồ sơ cần; trong lúc chưa sẵn sàng, hồ sơ sẽ mở bằng DiceFox tiêu chuẩn. Hồ sơ có phiên bản cố định, cùng hồ sơ Android và iOS, dùng DiceFox tiêu chuẩn. Để luôn dùng bản tiêu chuẩn, tắt *Engine DiceFox ẩn danh* trong **Cài đặt → Engine trình duyệt**.

## Thiết bị

*Thiết bị* đặt những gì trang web có thể đọc về phần cứng: kích thước màn hình và tỉ lệ điểm ảnh, số nhân CPU, Do Not Track, và việc trang có được xin quyền camera và micro hay không. *Thật* giữ giá trị của máy này. User-agent, `navigator.platform` và Client Hints luôn khớp với hệ điều hành bạn chọn. Trên DiceFox tiêu chuẩn không đổi được màn hình; *Chỉ phông chữ chuẩn* ẩn các phông bạn tự cài. Engine ẩn danh đặt cả hai.

### Hồ sơ Android và iOS

Các trang hiển thị phiên bản di động cho những hồ sơ này. Trong DiceCore, trang được hiển thị như một chiếc điện thoại ở giữa cửa sổ, dưới một thanh ghi kích thước, và trang nhận màn hình, tỉ lệ điểm ảnh và cảm ứng của điện thoại. Cú nhấp chuột hoạt động như chạm, và con lăn chuột vẫn cuộn được. *Thật* nghĩa là kích thước thường gặp của loại điện thoại đó; chọn *Tùy chọn* để dùng kích thước khác. Cửa sổ mở đủ lớn cho cả chiếc điện thoại; trên màn hình nhỏ, phần đáy bị cắt. Các hồ sơ này không có công cụ nhà phát triển (F12).

Hồ sơ được mở để tự động hóa (Local API, API đám mây) thì mở trong một cửa sổ hẹp và cao; trang được vẽ to hoặc nhỏ hơn để lấp đầy nó.

Để mở như một cửa sổ bình thường, hãy tắt *Giao diện di động* trong *Thiết bị*. Trang web vẫn nhận user-agent của điện thoại (và cảm ứng, trong DiceCore), nhưng nhận màn hình của máy này (hoặc kích thước bạn chọn), nên nhiều trang sẽ hiện phiên bản máy tính.

DiceFox hiển thị điện thoại theo cùng cách, với thanh công cụ riêng của Firefox ở trên, trên DiceFox mà DiceLogin tải về (Firefox bạn tự chọn sẽ nhận một cửa sổ hẹp thay vào đó). Tỉ lệ điểm ảnh của nó là số nguyên (2,625 của Android thành 3), và tab mới mở ra trống, vì trang Tab mới của Firefox được làm cho máy tính.

Đây vẫn là một trình duyệt máy tính tự nhận là điện thoại, nên các trang cẩn thận có thể nhận ra. Trong DiceFox, trang web vẫn có thể thấy kích thước màn hình của máy này.

Kiểm tra bất kỳ hồ sơ nào bằng [kiểm tra dấu vân tay](/check) — mở nó bên trong hồ sơ.

## Cài đặt

- **User agent** — những gì trình duyệt báo về chính nó. DiceLogin điền một giá trị hợp lý cho engine và phiên bản.
- **Múi giờ** — *Khớp với proxy* (mặc định) tra xem proxy ở đâu mỗi lần hồ sơ mở và dùng múi giờ đó. Hoặc dùng múi giờ của máy này, hoặc tự chọn. DiceFox tiêu chuẩn (Firefox) luôn dùng múi giờ của máy; engine ẩn danh của nó theo cài đặt này.
- **Vị trí** — những gì trang nhận được khi hỏi vị trí của bạn: *Khớp với proxy*, *Chặn*, hoặc vị trí của máy này. Trang vẫn phải hỏi bạn trước.
- **Ngôn ngữ** — ngôn ngữ chính của quốc gia proxy, ngôn ngữ của máy, hoặc ngôn ngữ bạn chọn như `en-US` hoặc `de-DE`.
- **WebRTC** — chọn liệu WebRTC có thể để lộ địa chỉ IP thật của bạn hay không. *Bảo vệ* là mặc định và nên dùng khi có proxy.
- **Proxy** — xem [Proxy](/docs/proxies).
- **Trang khởi động và tài khoản** — các trang mở khi hồ sơ khởi động.
- **Nhóm, thẻ và ghi chú** — để tìm lại hồ sơ sau này.

## Bảo vệ (thử nghiệm)

Hồ sơ DiceCore mới có sẵn **Bảo vệ** được bật; bạn có thể tắt. Hồ sơ DiceFox, mẫu và các hồ sơ bạn đã có giữ nguyên, còn hồ sơ tạo qua API chỉ có khi bạn yêu cầu. Khi bật:

- **DiceCore** thay đổi những giá trị mà trang web dùng để nhận ra máy tính:
  - hình vẽ (canvas; thay đổi trên hình WebGL ban đầu được tắt, vì một số trang nhận ra)
  - âm thanh đã xử lý (audio)
  - kích thước phần tử đo được
  - tùy chọn: tên card đồ họa (loại phổ biến cho hệ thống của hồ sơ, đồng thời ẩn WebGPU để hai thứ không mâu thuẫn), dung lượng bộ nhớ, pin, loại kết nối, giọng đọc, và số camera và micro mà trang thấy trước khi hỏi.
- **DiceFox** thay vào đó bật tính năng chống dò dấu vân tay riêng của Firefox.

Mỗi hồ sơ có giá trị riêng. Chúng giữ nguyên ở mọi lần truy cập, vì giá trị thay đổi mỗi lần tự nó đã là dấu hiệu đáng ngờ. Hồ sơ nhân bản có giá trị mới của riêng nó.

Những thay đổi này được thực hiện bằng script trang, trước khi bất kỳ mã nào của trang chạy, trong mọi tab, khung và worker. Hầu hết các trang sẽ không nhận ra, nhưng các trang cẩn thận thì có thể. Hãy giữ nguyên những hồ sơ vốn đã hoạt động tốt.

## Tùy chỉnh

Phần **Tùy chỉnh** của hồ sơ thiết lập trình duyệt như một người sẽ làm bằng tay. Đây là các cài đặt riêng của trình duyệt, nên trang web không thấy gì bất thường.

- **Dấu trang.** Hiển thị trên thanh dấu trang, có thể trong thư mục. DiceLogin cập nhật chúng mỗi lần hồ sơ mở. Dấu trang bạn tự thêm trong trình duyệt vẫn được giữ. Trong DiceFox, dấu trang bạn thêm vào bên trong một thư mục DiceLogin sẽ bị thay thế ở lần mở hồ sơ tiếp theo.
- **Khi mở.** *Trang khởi động* mở trang khởi động DiceLogin và các trang của hồ sơ. *Tiếp tục từ chỗ đã dừng* mở lại các tab của lần trước.
- **Trang chủ.** DiceFox dùng nó cho nút Trang chủ. Trong DiceCore, nó mở như trang khởi động đầu tiên, vì Chrome khóa cài đặt nút Trang chủ.
- **Màu.** Tô màu trình duyệt DiceCore và trang khởi động, để bạn phân biệt được cửa sổ của các hồ sơ.
- **Tải xuống.** Thư mục tải xuống của hồ sơ, và có hỏi nơi lưu từng tệp hay không. Thư mục được tạo khi hồ sơ mở. Nếu ổ đĩa của nó không có trên một máy, máy đó dùng thư mục Tải xuống thông thường.
- **Cookie bên thứ ba, thông báo, cửa sổ bật lên, lưu mật khẩu, dịch.**

## Mở và đóng

Chọn **Mở** để khởi động hồ sơ, và **Dừng** (hoặc đóng cửa sổ của nó) để kết thúc. Khi hồ sơ đang mở, nó bị khóa cho bạn: đồng đội thấy nó đang được dùng và không thể mở cùng lúc.

Bên cạnh **Đang chạy**, danh sách hồ sơ cho thấy trình duyệt của hồ sơ dùng bao nhiêu tài nguyên máy: CPU (phần trăm của cả máy) và bộ nhớ, cho trình duyệt và mọi tab của nó cộng lại. Nếu máy còn trống dưới 1,5 GB bộ nhớ khi bạn mở thêm một hồ sơ, DiceLogin sẽ cảnh báo.

Hồ sơ có biểu tượng ổ khóa có PIN — xem [PIN của hồ sơ](/docs/team#profile-pin).

## Hồ sơ nhanh

**Hồ sơ nhanh** (trên cùng danh sách hồ sơ) mở một trình duyệt tạm thời chỉ với một cú nhấp. Khi bạn đóng nó, cookie, lịch sử và trang đã lưu của nó bị xóa vĩnh viễn: nó không vào Thùng rác và không bao giờ được lưu lên đám mây. Tệp bạn đã tải về vẫn nằm trong thư mục Tải xuống.

Mũi tên bên cạnh nút đặt trình duyệt, một proxy đã lưu và trang khởi động. DiceLogin ghi nhớ chúng trên máy này. Không có proxy, trang web thấy địa chỉ IP thật của bạn. Hồ sơ nhanh được tính là một hồ sơ trong gói của bạn khi nó đang mở.

## Trạng thái và yêu thích

- **Trạng thái** cho biết hồ sơ đang ở đâu: *Mới*, *Hoạt động*, *Nuôi* hoặc *Bị cấm*. Nhấp vào nó trong danh sách để đổi, hoặc chọn nhiều hồ sơ và chọn **Nhóm, trạng thái và thẻ**. Lọc danh sách theo trạng thái ở trên cùng.
- Danh sách trạng thái do bạn quyết định: **Sửa trạng thái…** trong cùng menu thêm, đổi tên, đổi màu hoặc xóa chúng (chủ sở hữu và quản trị viên). Mọi người trong đội thấy cùng một danh sách.
- **Yêu thích** — nhấp vào ngôi sao cạnh tên. Hồ sơ gắn sao đứng đầu danh sách, và tab *Yêu thích* chỉ hiện chúng. Ngôi sao của bạn là của riêng bạn; đồng đội có ngôi sao của họ.

## Nhiều hồ sơ cùng lúc

- **Nhân bản** (⋯ → Nhân bản) sao chép cài đặt của một hồ sơ sang tối đa 50 hồ sơ mới. Cookie đã nhập chỉ được sao chép nếu bạn đánh dấu ô.
- **Mẫu** — ⋯ → *Lưu làm mẫu*, hoặc *Lưu các cài đặt này làm mẫu* trong biểu mẫu hồ sơ. Hồ sơ mới có thể *Bắt đầu từ* một mẫu. Mẫu không bao giờ giữ cookie hay mật khẩu.
- **Tạo nhiều** (trên cùng danh sách hồ sơ) tạo tối đa 500 hồ sơ từ một mẫu, với tên đánh số như `Shop {n}`, và chia cho mỗi hồ sơ một proxy — từ danh sách Proxy của bạn hoặc một danh sách dán vào.
- **Sửa cài đặt** (chọn hồ sơ trước) đổi proxy, múi giờ, vị trí, ngôn ngữ, WebRTC, bảo vệ thêm, trang khởi động, ghi chú hoặc *Khi đóng* cho tất cả. Mọi thứ bạn để ở *Giữ nguyên* sẽ không đổi. Bật hoặc tắt bảo vệ thêm sẽ đổi dấu vân tay của hồ sơ ở lần mở tới.

## Cửa sổ và bộ đồng bộ

Khi có hồ sơ đang mở, **Cửa sổ** (trên cùng danh sách hồ sơ) có:

- **Sắp xếp** — *Cạnh nhau* cho mỗi cửa sổ đang mở một phần màn hình nơi cửa sổ DiceLogin đang hiển thị; *Xếp chồng* đặt chúng chồng lên nhau, mỗi cửa sổ thấp hơn một chút.
- **Bộ đồng bộ** — chọn một cửa sổ **chính** và các cửa sổ **theo** nó, rồi nhấn **Bắt đầu**. Các cú nhấp, cuộn, gõ chữ, phím và địa chỉ bạn truy cập (gõ trên thanh địa chỉ, lùi và tiến) trong cửa sổ chính sẽ được thực hiện ở các cửa sổ khác, trong tab mà mỗi cửa sổ đang hiển thị. Hãy sắp xếp các cửa sổ cạnh nhau trước: cú nhấp rơi vào cùng vị trí tương đối trên mỗi trang, nên các trang nên trông giống nhau. Dừng nó ở cùng chỗ; nó cũng dừng khi cửa sổ chính đóng.

Trang web không thấy được bộ đồng bộ: các cửa sổ theo nhận được thao tác nhập bình thường, và trang của cửa sổ chính không thấy thứ gì đang lắng nghe chúng. Cả hai đều dùng được với hồ sơ DiceCore và DiceFox, và có thể trộn lẫn: cửa sổ chính DiceCore có thể dẫn các cửa sổ DiceFox và ngược lại. DiceFox cần engine Firefox mà DiceLogin tải về; Firefox bạn tự chọn trong **Cài đặt → Engine trình duyệt** không thể sắp xếp hay đồng bộ.

## Khi hồ sơ đóng

*Quyền riêng tư → Khi đóng* có thể xóa bộ nhớ đệm, cookie (đăng xuất bạn khỏi các trang), hoặc mọi thứ mỗi lần hồ sơ đóng. Cookie đã nhập sẽ được thêm lại ở lần mở tiếp theo.

## Dung lượng ổ đĩa

Mỗi hồ sơ giữ tối đa khoảng 100 MB tệp của trang (hình ảnh, script); trình duyệt tự bỏ những tệp cũ nhất. Để giải phóng thêm, bấm **Xóa bộ nhớ đệm** ở đầu ứng dụng (hiện dung lượng, có ở mọi trang), hoặc chọn hồ sơ ở trang Hồ sơ rồi chọn **Xóa bộ nhớ đệm**. Chỉ bộ nhớ đệm bị xóa: cookie, đăng nhập, lịch sử và dữ liệu riêng của các trang vẫn còn. Hồ sơ đang mở được giữ nguyên. Lần sau các trang tải chậm hơn một chút vì phải tải lại tệp. DiceLogin cảnh báo khi ổ đĩa còn trống dưới 5 GB.

## Xóa

Hồ sơ đã xóa vào **Thùng rác**, nơi bạn có thể khôi phục. Xóa khỏi Thùng rác sẽ gỡ hồ sơ vĩnh viễn. Dữ liệu trình duyệt của nó trên máy bạn dùng để xóa cũng bị xóa; hồ sơ chỉ mới ở trong Thùng rác vẫn giữ dữ liệu này.
