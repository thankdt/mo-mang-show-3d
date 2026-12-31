# Hướng Dẫn Bật Link Preview Poster Riêng Từng Show (Zalo / Messenger / Facebook) Trên VPS Caddy

Tài liệu hướng dẫn bật tính năng **Dynamic Open Graph + Tự động ghép ảnh preview chuẩn `1200×630`** cho `https://momangshow.vn`.

## Cơ chế hoạt động ("Max Binh" — 0ms trễ cho khách mua vé thật)

1. **Tự động ghép ảnh `1200×630` từ poster gốc (`GET /og/show/:slug.jpg?v=<hash>`):**
   - Poster dọc (tỷ lệ 3:4 như show Thành Vá `1600×2133`) được đặt **nguyên vẹn 100% ở chính giữa** trên nền blur đồng tông màu + đổ bóng + viền vàng mảnh → **không bao giờ bị Zalo / Messenger / Facebook / WhatsApp cắt đầu ca sĩ hay cắt chữ**.
   - Ảnh ngang (tỷ lệ ≥ 1.62) được crop thông minh full khung `1200×630`.
   - Dung lượng nén MozJPEG chỉ ~80–150 KB, cache **RAM + ổ đĩa (`server/data/og-cache/`) + Cloudflare CDN (`max-age=31536000, immutable`)**.
   - Tham số `?v=<hash>` tự đổi ngay khi Admin thay poster mới → Zalo/FB tự cập nhật, không dính cache ảnh cũ.
2. **Chèn động thẻ `<meta property="og:*">` cho Show & Blog (`server/ogServer.mjs`):**
   - **Khách thật (trình duyệt):** Caddy vẫn serve thẳng file tĩnh `dist/` — **0ms độ trễ**.
   - **Bot chia sẻ link** (Zalo, Facebook, Messenger, Telegram, Twitter, WhatsApp, iMessage, Viber, Googlebot...): Caddy chuyển sang `127.0.0.1:4002` để trả `index.html` đã gắn sẵn `og:title`, `og:description`, `og:image` riêng của đúng show / bài blog đó.
   - **Fail-safe:** Nếu API lỗi/timeout (>1.8s) hoặc slug không tồn tại, hệ thống tự fallback về `og-cover.jpg` mặc định — không bao giờ trả lỗi 500.

---

## Bước 1 — Cài dependencies & khởi chạy `momang-og-server` bằng PM2 trên VPS

```bash
cd /var/www/momang-show   # (đổi đúng đường dẫn repo trên VPS nếu khác)
git pull origin main
npm install               # cài thêm thư viện sharp
npm run build

# Khởi chạy riêng tiến trình OG Sidecar (cổng 127.0.0.1:4002, nhẹ ~35MB RAM)
pm2 start ecosystem.config.cjs --only momang-og-server
pm2 save
```

*(Kiểm tra xem `OG_API_BASE_URL` trong `ecosystem.config.cjs` đã đúng cổng Backend NestJS của Huy chưa — mặc định `http://127.0.0.1:4000/api/v1`; nếu thư mục `dist/` của Caddy nằm nơi khác, đặt thêm biến môi trường `OG_INDEX_HTML_PATH` trong `.env`.)*

Kiểm tra nhanh trên VPS:
```bash
curl -s http://127.0.0.1:4002/og/health
```

---

## Bước 2 — Thêm 12 dòng vào `Caddyfile` của `momangshow.vn`

Trong block `momangshow.vn { ... }` hiện tại của Caddy, thêm 2 rule ngay **trước** `file_server` / `try_files`:

```caddyfile
momangshow.vn {
    # 1. API & Socket.IO của Backend Huy (giữ nguyên như hiện tại)
    handle /api/* {
        reverse_proxy 127.0.0.1:4000
    }
    handle /socket.io/* {
        reverse_proxy 127.0.0.1:4000
    }

    # 2. [MỚI] Ảnh OG 1200x630 tự động ghép từ poster (cho cả bot, trình duyệt & Cloudflare CDN)
    handle /og/* {
        reverse_proxy 127.0.0.1:4002
    }

    # 3. [MỚI] Bot Zalo / Messenger / Facebook / Telegram / iMessage / Googlebot
    #    -> nhận index.html đã chèn động og:image & og:title theo đúng từng show / blog
    @og_bots {
        header_regexp User-Agent (?i)(zalo|facebookexternalhit|facebookcatalog|facebot|messenger|telegrambot|twitterbot|linkedinbot|whatsapp|discordbot|slackbot|applebot|imessage|viber|line/|kakaotalk|skypeuripreview|pinterest|googlebot|bingbot)
        not path /assets/* /images/* /landing-v30/* /landing-v29/* /fonts/* /models/* /textures/* /data/* /favicon* /apple-touch-icon* /robots.txt /sitemap.xml
    }
    handle @og_bots {
        reverse_proxy 127.0.0.1:4002
    }

    # 4. Người dùng thật -> tiếp tục ăn thẳng file tĩnh SPA 0ms như cũ
    handle {
        root * /var/www/momang-show/dist
        try_files {path} /index.html
        file_server
    }
}
```

Reload Caddy (không gián đoạn kết nối):
```bash
sudo caddy validate --config /etc/caddy/Caddyfile && sudo systemctl reload caddy
```

---

## Bước 3 — Kiểm chứng live ngay sau khi reload

```bash
# 1. Giả lập bot Zalo đọc link show Thành Vá -> phải thấy og:title Thành Vá & og:image /og/show/...jpg?v=...
curl -s -A "Zalo/2026" "https://momangshow.vn/09-02-2027-thanh-va-minishow-loving-you-b42m" \
  | grep -E "og:title|og:description|og:image"

# 2. Kiểm tra ảnh OG 1200x630 trả HTTP 200 image/jpeg & cache immutable
curl -sI "https://momangshow.vn/og/show/09-02-2027-thanh-va-minishow-loving-you-b42m.jpg?v=test"

# 3. Kiểm tra người dùng thật (Chrome UA) vẫn ăn thẳng Caddy static như cũ
curl -sI -A "Mozilla/5.0 Chrome/130.0" "https://momangshow.vn/09-02-2027-thanh-va-minishow-loving-you-b42m"
```

> **Lưu ý về cache của Zalo & Facebook với link cũ:**
> Những link đã từng gửi trước khi bật tính năng này có thể bị Zalo / Facebook lưu cache cũ trong vài giờ đến vài ngày. Để làm mới ngay lập tức trên Facebook/Messenger, dán link vào **Facebook Sharing Debugger** (`https://developers.facebook.com/tools/debug/`) rồi bấm **Scrape Again**. Với Zalo, gửi thử link mới hoặc thêm `?s=1` để kiểm chứng ngay lập tức; toàn bộ link show mới tạo từ nay trở đi sẽ tự động hiển thị đúng poster ngay lần gửi đầu tiên.
