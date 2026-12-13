# ASSUMPTIONS & DATA VERIFICATION LOG (V3.1)

Tài liệu này phân tách minh bạch giữa **dữ liệu đã xác minh từ nguồn chính thức / thực địa** và **thông số ước lượng mô phỏng** trong hệ thống **Mơ Màng Show Tam Đảo — Digital Twin 3D Experience (V3.1)**.

---

## 1. Dữ liệu ĐÃ XÁC MINH (Verified Official & On-Site Sources)

1. **Lịch diễn & Thông tin thương hiệu chính thức từ `https://momangshow.vn/` & `https://api.momangshow.vn/api/shows`:**
   - **5 đêm nhạc sắp diễn ra** kèm poster độ phân giải cao:
     1. Thành Vá — Minishow *"Bên Em Mùa Giáng Sinh"* (19/12/2026)
     2. Khắc Việt & Nam Em — *"Chạy Về Nơi Phía Anh"* (01/01/2027)
     3. Phương Linh & Dương Hùng Band — Minishow *"Mùa Yêu Đầu"* (02/01/2027)
     4. Quốc Thiên — Minishow *"Kẻ Say Tình"* (11/02/2027 — Mùng 6 Tết)
     5. Ưng Hoàng Phúc — *"Chàng Khờ Thủy Chung"* (13/02/2027 — Mùng 8 Tết)
   - Địa chỉ chính thức: **Mơ Màng Coffee & Show — Thôn 2, Xã Tam Đảo, Tỉnh Phú Thọ**.
   - Khung giờ: **Check-in 18:00 – 20:00**; **Biểu diễn 20:00 – 22:30**.
   - Hotline / Zalo: **092 900 9999 - 096 331 0889** • Email: **momangshow@gmail.com**.
   - Quyền lợi & quy định: Giá vé đã bao gồm 01 đồ uống; âm thanh L-Acoustics; trẻ em dưới 6 tuổi miễn phí khi ngồi cùng ghế phụ huynh; BTC hỗ trợ ô/bạt che khi thời tiết có mưa.
   - 8 ảnh thực tế không gian chính thức lấy trực tiếp từ thư viện sự kiện `momangshow.vn`.

2. **Sơ đồ phân khu & 868 mã ghế từ bản đồ gốc `2778.png`:**
   - Số hóa 1-1 đủ **868 mã ghế duy nhất thuộc 44 nhóm**: `A1–A9` (158), `B1–B12` (214), `C` (32), `D1–D10` (185), `E0–E5` (192), `E7–E12` (87).
   - Bố trí 3 cánh hình chữ U xoay quanh sân khấu tròn hướng Bắc (`-Z`) nhìn ra thung lũng Tam Đảo.

3. **Kiến trúc thực tế hiệu chỉnh từ 53 ảnh/video thực địa + 28 ảnh thư viện `momangshow.vn`:**
   - Sân khấu gỗ tròn hở lưng hướng thung lũng, 5 bậc gỗ uốn sóng S phát sáng LED vàng, mái kính tròn trong suốt treo đèn mây phát sáng & loa treo L-Acoustics, thân thông quấn đèn LED trung tâm, cỏ đèn bồ công anh & đèn sen hai bên, 2 cột đèn gỗ trắng chao men cổ điển, lối đi đá bước dạo.
   - Khu `B1–B4` trần cao có đèn lồng giấy, rèm đèn thác vàng và bàn mixer FOH; khu `Lưới Võng` gối lười trung tâm & `A3` lưới vách núi; quầy bar `Mơ Màng Coffee & Acoustic` dưới `B5–B6`; dãy bậc thang ghế cam `D3–D10`, `E0–E5`, `E7–E12` & `C` mở thoáng dưới bầu trời.

---

## 2. Thông số MÔ PHỎNG / ƯỚC LƯỢNG (Simulated — Chưa đo đạc Laser/CAD)

1. **Kích thước vật lý theo mét (X, Y, Z) & độ dốc bậc thang:**
   - Toàn bộ tọa độ mét, cao độ tầng (`0.25m` đến `8.25m`), khoảng cách đến sân khấu (`~7m – ~21m`) và độ dốc tối ưu tầm nhìn của các hàng ghế sau (`B/C/D/E`) là **thông số mô phỏng tham khảo** dựng từ đối chiếu ảnh phối cảnh, chưa thay thế bản vẽ khảo sát địa hình/CAD đo laser thực tế.
   - Tán lá cây thông phía trên không gian và mái bạt mưa tạm thời được lược bỏ có chủ đích trong chế độ 3D mở thoáng (V3.1) để người dùng dễ xoay 360°, kéo nhìn từ trên cao và quan sát trọn vẹn vị trí ghế.

2. **Đánh giá vật cản tầm nhìn (Sightline Approximation):**
   - Thuật toán raycast kiểm tra thân thông trung tâm và cột đỡ tầng 2 chỉ mang tính tham khảo trực quan trong mô hình 3D; không phải cam kết pháp lý về tầm nhìn thực tế khi có khán giả ngồi trước hoặc thay đổi bố trí thiết bị sân khấu theo từng đêm nhạc.

3. **Giá vé & Quy trình thanh toán Demo:**
   - Do API công khai của `momangshow.vn` hiện trả về placeholder (`100`) và bán vé trực tiếp qua Zalo/Hotline, bảng giá VNĐ theo 4 hạng (`VVIP`, `VIP`, `Standard`, `Economy`) và luồng đặt vé/giữ chỗ QR trong ứng dụng là **dữ liệu mẫu tham khảo (Demo)** — không thu tiền thật và không lưu thông tin thẻ thanh toán.
