# ĐÁNH GIÁ PHOTOGRAMMETRY & GAUSSIAN SPLATTING

Theo yêu cầu Mục 22 của Master Specification V2.0, đội ngũ đã kiểm tra dữ liệu video thực tế `references/momang-venue-tour.mp4` và đánh giá môi trường thực thi trước khi quyết định chiến lược dựng 3D.

## 1. Kết quả kiểm tra dữ liệu đầu vào (`momang-venue-tour.mp4`)

- **Thời lượng & định dạng:** ~57 giây, video dựng ghép quảng bá (tỉ lệ dọc 9:16, gắn chữ chuyển động chú thích từng khu vực & hiệu ứng chuyển cảnh cắt nhanh).
- **Phân tích tính phù hợp cho COLMAP / 3D Gaussian Splatting:**
  1. **Thiếu chuyển động camera liên tục có độ chồng lấp (overlap) cao:** Video cắt cảnh nhảy cóc giữa 12 phân đoạn rời rạc (từ sân khấu → A1-2 → A3/A4-5 → D3-10 → E7-12 → E0-E5 → B4 → B1-3 → B5-6 → A7-9/C → B7-12 → D1-2), không đủ góc giao hội (parallax) liên tục để COLMAP khôi phục đám mây điểm đồng nhất toàn không gian.
  2. **Điều kiện ánh sáng đêm & nhiễu hạt + vật thể chuyển động:** Quay ban đêm ở góc nhìn hẹp, có khán giả di chuyển, đèn dây nhấp nháy và chữ overlay phủ cố định lên khung hình gây sai lệch đặc trưng SIFT/SuperPoint.
  3. **Ràng buộc phần cứng máy trạm hiện tại:** Máy chủ triển khai chạy Intel Iris Xe (không có GPU NVIDIA CUDA, chưa cài đặt Python/OpenCV/COLMAP/Nerfstudio/Postshot).

## 2. Kết luận minh bạch & Phương án triển khai

- **Không tuyên bố đã quét 3D / Gaussian Splatting thành công** từ video trên.
- Áp dụng **Phương án thay thế chuẩn Digital Twin kiến trúc (High-Detail Modular PBR + Binary GLB Assets)** được cân chỉnh trực tiếp theo cấu trúc nhiều tầng, chủng loại ghế, hệ đèn và vật liệu quan sát thực tế từ từng giây trong video và ảnh thiết kế mục tiêu.
- Bàn giao sẵn script trích xuất & chấm điểm độ nét/trùng lặp khung hình tại [scripts/reconstruction/evaluate_video_frames.py](../scripts/reconstruction/evaluate_video_frames.py) để sẵn sàng kích hoạt pipeline lai (Hybrid 3DGS + Interactive Seat/Collision Mesh) khi dự án thực hiện buổi quay khảo sát ban ngày bằng flycam/máy ảnh 360° chuyên dụng (gợi ý: 400–600 ảnh chồng lấp ≥75%, tắt overlay chữ, đủ sáng dịu, xử lý trên máy GPU CUDA).
