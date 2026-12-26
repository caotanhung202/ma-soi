# Ma Sói: Đêm Huyết Nguyệt

Game Ma Sói online, phong cách pixel gothic trung cổ. Chơi 5 đến 30 người, mỗi người một thiết bị (điện thoại hoặc máy tính).

## Chạy trên máy bạn

Chỉ cần Python 3.9 trở lên (không cần cài thêm thư viện nào):

```powershell
python server.py
```

Mở `http://localhost:3000`. Máy khác trong cùng Wi-Fi vào địa chỉ "Cùng mạng LAN" mà máy chủ in ra.
Đổi cổng bằng biến môi trường: `$env:PORT=8080; python server.py`.

**Chơi thử một mình:** lập làng, bấm "Đủ 10 người" để thêm bot, rồi "Bắt đầu!".

## Cho bạn bè ở xa cùng chơi

Máy chủ phải chạy liên tục và truy cập được từ Internet. Có hai cách:

1. **Tạm thời, ngay trên máy bạn:** dùng đường hầm, ví dụ Cloudflare Tunnel
   (`cloudflared tunnel --url http://localhost:3000`) hoặc ngrok. Gửi link công khai nó in ra cho bạn bè.
2. **Lâu dài:** đưa thư mục này lên một dịch vụ chạy được ứng dụng Python liên tục
   (Render, Railway, Fly.io, VPS...). Lệnh khởi động: `python server.py`; dịch vụ sẽ tự đặt biến `PORT`.

> Netlify **không phù hợp** với phiên bản này: máy chủ giữ trạng thái trong bộ nhớ và đẩy dữ liệu bằng kết nối mở lâu (SSE),
> điều mà Netlify Functions không làm được. Netlify chỉ host được phần giao diện tĩnh, không đủ để chơi.

Nếu chạy sau proxy, hãy tắt bộ đệm cho đường dẫn `/api/stream` (máy chủ đã gửi sẵn `X-Accel-Buffering: no`).
Trạng thái nằm trong bộ nhớ: khởi động lại máy chủ sẽ xóa các phòng đang chơi.

## Chế độ Quản Trò (chơi như ngoài đời)

Trong phòng chờ, chủ làng bật công tắc **"Chế độ Quản Trò"**. Khi đó chủ làng không chơi mà dẫn ván từ đầu đến cuối:

- Thấy vai của mọi người và những gì đang diễn ra ban đêm (Sói nhắm ai, Hộ Vệ bảo vệ ai...).
- **Không có đồng hồ tự chạy, không tự chuyển pha.** Quản Trò bấm nút lớn để sang bước kế tiếp (nhận vai, kết thúc đêm, thảo luận, bỏ phiếu, kiểm phiếu...) hoặc nhảy thẳng tới Đêm / Ngày / Bỏ phiếu.
- Bất cứ lúc nào cũng có thể: **giết** (Sói cắn, đầu độc, treo cổ, phán quyết), **hồi sinh**, **đổi vai**, **ghép cặp đôi**, cho Thợ Săn bắn, đặt đồng hồ tham khảo 60s/120s, và **kết thúc ván** cho phe thắng. Các thao tác này không phụ thuộc vào bộ bài đã chọn lúc đầu.
- Ô chat của Quản Trò là loa thông báo cho cả làng.
- Người chơi vẫn dùng điện thoại để nhận vai, soi, cắn, bỏ phiếu như thường. Quản Trò quyết định lúc nào chốt kết quả. Nếu Sói chưa chọn ai thì khi hết đêm không ai chết; Quản Trò tự giết bằng nút nếu muốn.
- Lưu ý: ở chế độ này ván không tự kết thúc khi đủ điều kiện thắng, chỉ có gợi ý; Quản Trò bấm kết thúc.

## Luật chơi tóm tắt

Luồng ván: phòng chờ, nhận vai, đêm, bình minh, thảo luận, bỏ phiếu, phán xử, rồi đêm kế tiếp.

- **Dân Làng** thắng khi hết Ma Sói. **Ma Sói** thắng khi số Sói bằng hoặc hơn số người còn lại.
- Cặp đôi của Thần Tình Yêu (khác phe, chỉ còn hai người) cùng thắng. **Kẻ Chán Đời** thắng một mình nếu bị treo cổ.
- Bỏ phiếu: người nhiều phiếu nhất và hơn số phiếu "bỏ qua" bị treo cổ; hòa thì không ai chết.
- Đêm: tất cả vai hành động cùng lúc, riêng Phù Thủy hành động sau khi biết nạn nhân của Sói. Đêm luôn kéo dài ít nhất 10 giây để không lộ ai đã chết hay vắng mặt.
- Người chết chỉ trò chuyện với người chết, nhưng xem được mọi thứ.
- Hết giờ mà chưa chọn: Sói tự chọn ngẫu nhiên, Thợ Săn bắn ngẫu nhiên, người chưa bỏ phiếu coi như bỏ qua.

### 13 vai trò
Dân Làng, Tiên Tri, Hiệp Sĩ Hộ Vệ, Thợ Săn, Phù Thủy, Thần Tình Yêu, Cô Bé Khăn Đỏ, Già Làng, Chú Hề,
Ma Sói, Sói Đầu Đàn, Sói Con, Kẻ Chán Đời. Mô tả đầy đủ có trong game (nút "Sách vai").

### 6 bộ bài (tự co giãn theo số người)
Cổ Điển, Đêm Phép Thuật, Hỗn Mang, Bầy Sói Đói, Làng Yên Bình, Tuỳ Chọn (chủ làng tự chọn vai).
Số Sói khoảng 24% số người, tối thiểu 1.

## Cấu trúc

| Tệp | Việc |
|---|---|
| `server.py` | Máy chủ HTTP + SSE, lưu phòng trong bộ nhớ |
| `engine.py` | Toàn bộ luật chơi, bot, và `view()` giấu thông tin theo từng người |
| `roles.py` | 13 vai, 6 bộ bài, hàm `build_deck()` |
| `public/js/sprites.js` | Toàn bộ hình pixel (vẽ bằng code, không có tệp ảnh) |
| `public/js/scene.js` | Cảnh nền động: trăng, lâu đài, rừng, dơi, mưa, sấm sét |
| `public/js/audio.js` | Âm thanh và nhạc nền tổng hợp bằng WebAudio |
| `public/js/fx.js` | Mưa máu, pháo giấy, rung màn hình |
| `public/js/app.js` | Giao diện và kết nối thời gian thực |
| `test/simulate.py` | Kiểm thử luật từng vai và mô phỏng hàng nghìn ván |

## Kiểm thử

```powershell
python test/simulate.py            # 7 bài kiểm tra vai + 1500 ván toàn bot
$env:GAMES=300; python test/simulate.py   # chạy nhanh
```

## Chưa làm / cần lưu ý

- Chưa thử với nhiều người thật chơi trọn một ván. Kiểm thử mới dùng bot và trình duyệt đơn lẻ.
- Chưa cân bằng phe. Trong mô phỏng toàn bot (bỏ phiếu gần như ngẫu nhiên) Sói thắng khoảng 80%, con số này không phản ánh người thật.
- Không có gọi thoại (dùng Zalo, Discord, Messenger song song).
- Chưa có tài khoản: danh tính chỉ là phiên lưu trong trình duyệt (xóa dữ liệu trình duyệt là mất chỗ ngồi).
- Chỉ giới hạn tạo phòng 8 lần/phút mỗi địa chỉ IP; chưa có biện pháp chống lạm dụng nào khác.
