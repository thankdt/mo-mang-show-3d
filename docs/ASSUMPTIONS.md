# GIẢ ĐỊNH KỸ THUẬT & PHÂN ĐỊNH DỮ LIỆU (ASSUMPTIONS.md)

Tài liệu này tuân thủ Mục 2, Mục 9, Mục 14 và Mục 28 của Master Specification V2.0: **phân biệt minh bạch giữa dữ liệu đã đối chiếu từ tài liệu tham chiếu và các thông số ước lượng/mô phỏng kỹ thuật chưa được đo đạc thực địa.**

---

## 1. Dữ liệu đã đối chiếu trực tiếp từ tài liệu thực tế cung cấp

| Hạng mục | Nguồn đối chiếu | Nội dung xác nhận |
|---|---|---|
| Kiến trúc đa tầng & phân vùng ghế | `references/momang-venue-tour.mp4` (57 giây, có gắn nhãn khu trực tiếp) | Khẳng định địa hình nhiều tầng rõ rệt: A1–A2 ghế nhựa cam sát sân khấu; Khu lưới & A3 lưới võng + gối lười nhiều màu; A4–A5, B1–B3, B5–B12, E1–E5 ghế sắt/nhựa trắng hoa văn; B4 ghế băng gỗ cong nhiều cấp có đệm hoa văn chàm và LED gầm bậc; A7–A9 ghế xếp khung tối tay gỗ; D1–D10 & E7–E12 khán đài bậc thang ghế cam kèm bàn nước tròn nhỏ & mái bạt xếp cam; E0 ghế cam sát mép gờ. |
| Phong cách ánh sáng, sân khấu & giao diện mục tiêu | `references/target-ui-night.png` | Sân khấu gỗ cong nhiều bậc LED vàng, cây thông lớn quấn đèn dây vàng mọc ngay cạnh/trong sân khấu, biển `Mơ Màng Show` phát sáng, đèn sân khấu xanh tím, hoa trang trí cẩm tú cầu/hồng, quầy bar gỗ đèn vàng bên phải phía trước, khán đài mái che tầng C phía trên cùng, bố cục UI tối sang trọng màu vàng champagne `#E8B951`, thanh công cụ trái, thanh thumbnail 9 góc bên dưới, sơ đồ 2D màu xanh đậm bên phải. |
| 44 nhóm ghế & hạng vé | Master Spec V2.0 Mục 9 & sơ đồ 2D trong ảnh mục tiêu | Đủ đúng 44 nhóm: `A1–A9` (9), `B1–B12` (12), `C` (1), `D1–D10` (10), `E0–E5` (6), `E7–E12` (6). 4 hạng vé màu: VVIP (`#EC008C`), VIP (`#E72D35`), Standard (`#244DFF`), Economy (`#FFA51F`). |

---

## 2. Thông số mô phỏng / ước lượng chưa đo đạc thực địa (Cần xác minh khi triển khai thương mại)

> [!IMPORTANT]
> Mọi thông số dưới đây **KHÔNG** được tuyên bố là kích thước đo đạc thực tế hay sức chứa chính thức. Tất cả đều được tách ra tệp cấu hình (`src/config/venueConfig.ts` và `src/data/seatsData.ts`) để hiệu chỉnh nhanh khi có bản vẽ CAD / LiDAR thực địa.

1. **Kích thước tổng thể & cao độ các tầng (đơn vị mét mô phỏng):**
   - Tâm sân khấu quy ước: `(-7.2, 0.92, -2.4)`, bán kính sàn sân khấu `4.95m`, 5 bậc thang cong bước cao `0.184m`.
   - Cao độ mô phỏng các khu:
     - `A1–A2`: `+0.08m → +0.24m`
     - `A7–A9`: `+0.42m → +0.78m`
     - `A4–A5`: `+0.64m → +0.84m`
     - `A3 (Lưới võng)`: `+1.15m`; `A6`: `+2.55m`
     - `B1–B3`: `+1.56m → +1.92m`; `B4 (Ghế băng)`: `+2.26m`
     - `B5–B6`: `+2.88m → +3.06m`; `B7–B12`: `+2.65m → +3.50m`
     - `E0–E5`: `+3.30m → +4.35m`; `E7–E12`: `+5.05m → +6.70m`
     - `D1–D10`: `+4.40m → +7.46m`
     - `C (Tầng trên mái che)`: `+7.95m → +8.81m`
2. **Số lượng 868 mã ghế chi tiết từng hàng:**
   - Do chưa nhận được tệp bản vẽ CAD mặt bằng số ghế chính thức độ phân giải vector từ bản V1, tổng 868 ghế được phân bổ cân đối trên đúng 44 nhóm ghế (`A: 166`, `B: 236`, `C: 42`, `D: 200`, `E0–E5: 114`, `E7–E12: 110`) để đồng bộ hoàn toàn 2D & 3D.
3. **Thông số tầm nhìn & vật cản (Seat View):**
   - Khoảng cách mét tới sân khấu, góc lệch trục sân khấu và cảnh báo giao tia với thân cây thông / cột thép được tính toán tự động trên mô hình 3D hiện tại.
   - Giao diện luôn hiển thị nhãn **"thông số mô phỏng"** và **không đưa ra cam kết pháp lý** rằng vị trí ghế không bị che khuất ngoài thực tế.
4. **Hợp nhất nhẹ giữa ảnh UI mục tiêu và video thực tế ở khu C & A7–A9:**
   - Trong video thực tế (`00:44`), Khu C nằm trên sàn mở nhìn ra thung lũng nối tiếp A7–A9; trong ảnh giao diện 3D mục tiêu (`target-ui-night.png`), Khu C là khán đài mái che tầng cao nhất phía trên Khu D.
   - Mô hình hiện tại ưu tiên bố cục tổng thể của ảnh thiết kế 3D mục tiêu cho khối tầng C (đáp ứng yêu cầu tham chiếu bố cục bắt buộc) đồng thời giữ nguyên cấu trúc ghế xếp A7–A9, ghế băng B4, đèn lồng B1–B3, bàn nước & mái bạt cam D1–D10 và mái vòm trắng E1–E5 theo video thực tế.
5. **Dữ liệu chương trình, bảng giá, voucher & trạng thái bán sẵn:**
   - 3 chương trình biểu diễn (mặc định `Minishow Thành Đạt • Thứ 7, 19/12/2026`), giá vé theo hạng, mã giảm giá (`MOMANG10`, `TAMDAO50K`, `VVIP2026`) và trạng thái ghế đã bán ban đầu đều là **dữ liệu mẫu demo**.
6. **Hệ màu thương hiệu:**
   - Bảng màu tối vàng champagne (`#070B10`, `#101820`, `#E8B951`, `#F9DE91`) là bảng màu thiết kế đề xuất theo Master Spec Mục 16, chưa phải quy chuẩn nhận diện thương hiệu chính thức đã đăng ký.
