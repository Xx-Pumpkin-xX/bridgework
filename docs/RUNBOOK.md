# Runbook — triển khai BridgeWork

_Cập nhật: 2026-12-04 · Trạng thái: đúng với code hiện tại. Sửa file này cùng lúc với mọi thay đổi cách deploy._

## Điều kiện

- Node **22.9+** (dùng `node:sqlite` và `--env-file-if-exists`).
- Một ổ đĩa **lưu bền** cho file SQLite. Trên Railway/Fly đó là volume; không có volume thì dữ liệu mất mỗi lần deploy.
- HTTPS do nền tảng/proxy lo.

## Biến môi trường

Toàn bộ nằm trong `.env.example`. Khi chạy thật:

```
DEMO_MODE=0            # tắt tài khoản demo và nút reset
COOKIE_SECURE=1        # bắt buộc khi chạy HTTPS
TRUST_PROXY=1          # khi đứng sau proxy của Railway/Fly/nginx
PUBLIC_ORIGIN=https://<tên miền>
DB_FILE=/data/bridgework.db   # nằm trong volume
```

## Deploy lần đầu (Railway — ví dụ)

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

## Deploy các lần sau

1. `git push` lên nhánh deploy.
2. Mở `/healthz`, so `build.commit` với `git rev-parse --short HEAD`. Khác nhau = bản mới chưa lên.
3. Xem log khởi động: dòng `[db] ... schema change(s)` liệt kê mọi cột vừa được thêm. `schema up to date` = không đổi schema.

## Tự chạy lại

| Tiến trình | Tự khởi động lại? |
|---|---|
| Server Node | Có — nền tảng (Railway/Fly/systemd) khởi động lại khi tiến trình chết. Lỗi trong một request được bắt và ghi log, không làm sập server. |
| Database | Là một file, không có tiến trình riêng. |

Không có ai trực ngoài giờ (chưa chốt — xem câu hỏi mở trong DECISIONS.md), nên chọn nền tảng có tự restart.

## Sao lưu

SQLite ở chế độ WAL. Sao lưu an toàn khi đang chạy:
```
sqlite3 /data/bridgework.db ".backup '/data/backup-$(date +%F).db'"
```
Kiểm tra bản sao: `sqlite3 backup-....db "select count(*) from applications"`.

## Nạp dữ liệu demo trên một bản deploy

Chỉ khi `DEMO_MODE=1`. `npm run seed -- matching` từ chối nếu có tài khoản thật.

## Những gì chưa có (biết trước)

- Không gửi email/Zalo — trạng thái và lời mời chỉ hiện trong cổng SV/SME.
- Không có quên mật khẩu — PL tạo lại tài khoản bằng `create-pl`.
- Giới hạn đăng nhập (10 lần / 10 phút / IP) nằm trong bộ nhớ, reset khi restart.
