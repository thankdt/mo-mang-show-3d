# HƯỚNG DẪN TRIỂN KHAI LÊN VPS PRODUCTION (MƠ MÀNG SHOW)

Hệ thống được đóng gói sẵn để chạy **trọn bộ Frontend 2D/3D + Admin Portal + Backend Express + SQLite + WebSocket** chỉ trên **01 tiến trình Node.js (PM2)** phía sau Nginx SSL.

## 1. Yêu cầu VPS
- Ubuntu 22.04 / 24.04 LTS (tối thiểu 2 vCPU, 2GB RAM, 20GB SSD).
- **Node.js v22 LTS hoặc v24+** (có sẵn `node:sqlite` gốc, không cần cài thêm MySQL/PostgreSQL hay biên dịch C++).
- Nginx + Certbot (HTTPS bắt buộc cho PayOS Webhook, Camera quét QR và Mobile App của Huy).

## 2. Các bước cài đặt nhanh trên VPS

```bash
# 1. Cài Node.js 24 & PM2
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -
sudo apt-get install -y nodejs nginx certbot python3-certbot-nginx
sudo npm install -g pm2

# 2. Clone mã nguồn & cài dependencies
git clone https://github.com/thankdt/mo-mang-show-3d.git /var/www/momang-show
cd /var/www/momang-show
npm install
npm run build

# 3. Tạo file cấu hình môi trường .env
cp .env.example .env
nano .env
```

Trong `.env`, điền các thông số thật:
- `PUBLIC_BASE_URL=https://ve.momangshow.vn`
- `ALLOW_PAYMENT_SIMULATION=false` *(bắt buộc đặt `false` khi bán vé thật!)*
- `JWT_SECRET` và `QR_SIGNING_SECRET`: chuỗi ngẫu nhiên dài ≥ 32 ký tự.
- **PayOS:** `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` (lấy tại https://my.payos.vn).
- **Gmail:** `GMAIL_USER`, `GMAIL_APP_PASSWORD` (tạo tại Google Account → Security → 2-Step Verification → App Passwords).
- **Zalo OA ZNS:** `ZALO_OA_ACCESS_TOKEN`, `ZALO_ZNS_TEMPLATE_ID`, `ZALO_ZNS_MODE=production`.

*(Lưu ý: Admin cũng có thể cập nhật trực tiếp PayOS / Gmail / Zalo OA trên giao diện `/admin` → tab `06 & 08`.)*

```bash
# 4. Khởi chạy bằng PM2 & tự khởi động cùng VPS
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

## 3. Cấu hình Nginx Reverse Proxy + WebSocket + HTTPS

Tạo file `/etc/nginx/sites-available/momang-show`:

```nginx
server {
    listen 80;
    server_name ve.momangshow.vn;

    location / {
        proxy_pass http://127.0.0.1:4001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Kích hoạt và cấp SSL miễn phí:
```bash
sudo ln -s /etc/nginx/sites-available/momang-show /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d ve.momangshow.vn
```

## 4. Khai báo Webhook trên PayOS Dashboard
- Vào https://my.payos.vn → Kênh thanh toán → **Webhook URL**:
  `https://ve.momangshow.vn/api/payments/payos/webhook`
- Bấm **Lưu & Kiểm tra** → Server tự trả `200 OK` xác nhận thành công.

## 5. Sao lưu Database định kỳ
Toàn bộ dữ liệu nằm gọn trong `server/data/momang.db`. Có thể đặt cron sao lưu mỗi ngày:
```bash
0 3 * * * cp /var/www/momang-show/server/data/momang.db /var/backups/momang-$(date +\%F).db
```
