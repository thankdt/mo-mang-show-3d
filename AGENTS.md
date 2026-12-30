# Luật chung cho AI Agent — `mo-mang-show-3d`

Dự án: **Mơ Màng Show Tam Đảo — Interactive 3D Digital Twin & Ticket Booking Platform** (React 18 + Three.js + TypeScript + Vite + Express).

## ⚠️ LUẬT BẮT BUỘC VỀ GIT, REVIEW & DEPLOY (ÁP DỤNG CHO MỌI AI)

Chi tiết đầy đủ xem tại **[docs/AI_GIT_DEPLOY_WORKFLOW.md](docs/AI_GIT_DEPLOY_WORKFLOW.md)**. Mọi AI (Antigravity, Claude Code qua `CLAUDE.md → @AGENTS.md`, Cursor, Codex, Copilot...) khi làm việc trên repo `mo-mang-show-3d` **BẮT BUỘC** tuân thủ đúng trình tự 6 bước — **KHÔNG ĐƯỢC BỎ BƯỚC, KHÔNG ĐƯỢC ĐẢO THỨ TỰ**:

1. **Trước khi code → BẮT BUỘC pull code mới nhất từ `origin`** (`git fetch origin` + `git pull` / đồng bộ với `origin/main`). Cấm sửa code trên nền cũ chưa kiểm tra `origin`; nếu có thay đổi chưa commit của người/agent khác thì dừng lại báo người dùng.
2. **Thực hiện code & test cục bộ** (đúng phạm vi, không phá tính năng cũ, không hardcode bí mật).
3. **Sau khi code xong → BẮT BUỘC kiểm tra & pull lại code mới nhất từ `origin` rồi merge vào** (bảo toàn 100% commit mới từ `origin`, tuyệt đối không `--ours` đè mất code người khác).
4. **Review Shift-Left & Pass 100% `npm run typecheck`, `npm test`, `npm run build`** trên bản code **sau khi đã merge**.
5. **Push code mới đã merge lên `origin` TRƯỚC KHI DEPLOY** (`git push origin main`; nếu `non-fast-forward` thì quay lại bước 3 → 4 rồi mới push).
6. **Chỉ được deploy Production SAU KHI ĐÃ XONG BƯỚC 1 → 5** và có xác nhận deploy; kiểm chứng live ngay sau triển khai.

> **Cấm tuyệt đối:** Deploy code chưa pull/merge `origin/main`, deploy code chưa review/chưa pass build & test, deploy code chưa `git push` lên `origin`, hoặc `git push --force` / `git reset --hard` đè `origin/main` hoặc đè công việc chưa commit của người/agent khác.
