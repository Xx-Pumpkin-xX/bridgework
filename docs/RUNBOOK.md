# Runbook — triển khai BridgeWork

_Cập nhật: 2026-12-04 · Trạng thái: đúng với code hiện tại. Sửa file này cùng lúc với mọi thay đổi cách deploy._

## Cloudflare (đang dùng)

Kiến trúc: giao diện `public/` là **static assets**; `/api/*` và `/healthz` chạy trong Worker, chuyển vào **một Durable Object `main`** chứa toàn bộ dữ liệu trong SQLite (D12–D13 trong DECISIONS.md). Cấu hình nằm ở `wrangler.jsonc`.

### Deploy lần đầu (từ dashboard, không cần cài gì)

1. Cloudflare dashboard → **Workers & Pages** → **Create** → chọn kết nối với **GitHub** → chọn repo `bridgework`.
2. Build settings:
   - Tên Worker: **`bridgework`** (phải trùng `name` trong `wrangler.jsonc`, nếu không build sẽ lỗi).
   - Git branch: `main` · Build command: **để trống** · Deploy command: `npx wrangler deploy` (mặc định).
   - `wrangler.jsonc` tự chạy `node scripts/build-info.js` để ghi commit vào bản build.
3. Deploy xong, mở `https://bridgework.<tài-khoản>.workers.dev/healthz`: `build.commit` phải đúng commit vừa push, `demo: true`.
4. Mở trang chủ → bấm "Project Lead" trên thanh vàng → đi thử luồng demo.

Từ đó mỗi lần `git push` lên `main` là Cloudflare tự build và deploy.

### Trước khi nhận hồ sơ thật

1. Worker → **Settings → Variables and Secrets**:
   - Thêm **Secret** `PL_PASSWORD` (≥ 12 ký tự) và **Variable** `PL_EMAIL`, `PL_NAME`. Lần khởi động sau, tài khoản PL này được tạo (log: `[setup] created Project Lead …`).
2. Sửa `wrangler.jsonc`: `"DEMO_MODE": "0"` **và** `"DB_NAME": "prod"` trong cùng một commit → push. Site trỏ sang một database mới, trống (database demo `main` vẫn còn, không bị xóa); thanh demo, tài khoản demo và nút "Nạp lại dữ liệu demo" biến mất. PL ở bước 1 được tạo trong database mới khi nó khởi động.
3. Gắn tên miền riêng (Worker → Settings → Domains & Routes) rồi đặt Variable `PUBLIC_ORIGIN=https://<tên miền>`.

### Biến (Cloudflare)

| Tên | Ở đâu | Ý nghĩa |
|---|---|---|
| `DEMO_MODE` | wrangler.jsonc | `1` demo / `0` thật |
| `SCRYPT_N` | wrangler.jsonc | `8192` — giá băm mật khẩu, hạ vì Worker ít CPU |
| `SESSION_DAYS` | wrangler.jsonc | thời hạn đăng nhập |
| `DB_NAME` | wrangler.jsonc | tên Durable Object chứa dữ liệu (`main` = demo) |
| `COOKIE_SECURE` | (mặc định bật) | chỉ đặt `0` khi chạy http không phải localhost |
| `PUBLIC_ORIGIN` | dashboard | origin công khai nếu dùng tên miền riêng |
| `PL_EMAIL`, `PL_NAME` | dashboard (Variable) | PL đầu tiên |
| `PL_PASSWORD` | dashboard (**Secret**) | mật khẩu PL đầu tiên — không bao giờ commit |

`keep_vars: true` giữ các biến đặt trong dashboard qua mỗi lần deploy. Đừng khai cùng một tên ở cả hai nơi: bản trong `wrangler.jsonc` sẽ thắng.

### Khi có lỗi

- **Log:** Worker → **Observability / Logs** (đã bật `observability`). Mỗi lần DO khởi động in `[db] … schema up to date` hoặc danh sách cột vừa thêm.
- **Bản đang chạy:** `/healthz` → `build.commit`.
- **Quay lại bản trước:** Worker → **Deployments** → chọn bản cũ → Rollback. Dữ liệu không bị quay lại (nằm trong DO), chỉ code.
- **Lỗi CPU khi đăng nhập** ("exceeded CPU"): hạ `SCRYPT_N` xuống `4096` trong `wrangler.jsonc`. Hash cũ vẫn dùng được vì mỗi hash ghi giá của nó.
- **Sao lưu:** Khu PL → Nhật ký → **Tải bản sao lưu (JSON)** (mọi bảng, không có hash mật khẩu). Làm trước mỗi thay đổi lớn.

### Chạy bản Cloudflare trên máy

```bash
npm install          # chỉ để có wrangler (dev dependency)
npm run cf:dev       # http://localhost:8787 — dữ liệu lưu trong .wrangler/state
```

## Node / VPS (phương án dự phòng)

### Điều kiện

- Node **22.9+** (dùng `node:sqlite` và `--env-file-if-exists`).
- Một ổ đĩa **lưu bền** cho file SQLite. Trên Railway/Fly đó là volume; không có volume thì dữ liệu mất mỗi lần deploy.
- HTTPS do nền tảng/proxy lo.

### Biến môi trường

Toàn bộ nằm trong `.env.example`. Khi chạy thật:

```
DEMO_MODE=0            # tắt tài khoản demo và nút reset
COOKIE_SECURE=1        # bắt buộc khi chạy HTTPS
TRUST_PROXY=1          # khi đứng sau proxy của Railway/Fly/nginx
PUBLIC_ORIGIN=https://<tên miền>
DB_FILE=/data/bridgework.db   # nằm trong volume
```

### Deploy lần đầu (Railway — ví dụ)

1. New Project → Deploy from GitHub repo (repo **private**).
2. Add Volume, mount `/data`.
3. Variables: các biến ở trên.
4. Start command: `npm start` (đã gồm bước ghi `build-info.json`).
5. Tạo tài khoản PL **trong shell của service** (biến môi trường đã có sẵn ở đó):
   ```
   PL_PASSWORD='<≥12 ký tự>' npm run create-pl -- hai@bridgework.vn "Hải"
   ```
   Lệnh in đường dẫn database và số tài khoản PL sau khi tạo. Nếu nó in một đường dẫn khác `/data/...` thì `DB_FILE` chưa được nạp — **dừng lại**, đừng tạo dữ liệu vào một file khác.
6. Mở `https://<tên miền>/healthz` → kiểm tra `build.commit` đúng commit vừa push và `demo:false`.

### Deploy các lần sau

1. `git push` lên nhánh deploy.
2. Mở `/healthz`, so `build.commit` với `git rev-parse --short HEAD`. Khác nhau = bản mới chưa lên.
3. Xem log khởi động: dòng `[db] ... schema change(s)` liệt kê mọi cột vừa được thêm. `schema up to date` = không đổi schema.

### Tự chạy lại

| Tiến trình | Tự khởi động lại? |
|---|---|
| Server Node | Có — nền tảng (Railway/Fly/systemd) khởi động lại khi tiến trình chết. Lỗi trong một request được bắt và ghi log, không làm sập server. |
| Database | Là một file, không có tiến trình riêng. |

Phong là người xử lý khi lỗi (DECISIONS.md).

### Sao lưu

SQLite ở chế độ WAL. Sao lưu an toàn khi đang chạy:
```
sqlite3 /data/bridgework.db ".backup '/data/backup-$(date +%F).db'"
```
Kiểm tra bản sao: `sqlite3 backup-....db "select count(*) from applications"`.

### Nạp dữ liệu demo trên một bản deploy

Chỉ khi `DEMO_MODE=1`. `npm run seed -- matching` từ chối nếu có tài khoản thật.

## Những gì chưa có (biết trước)

- Không gửi email/Zalo — trạng thái và lời mời chỉ hiện trong cổng SV/SME.
- Không có quên mật khẩu — PL tạo lại tài khoản bằng `create-pl`.
- Giới hạn đăng nhập (10 lần / 10 phút / IP) nằm trong bộ nhớ, reset khi restart.
