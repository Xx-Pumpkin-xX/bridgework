# BridgeWork

Web giới thiệu + nhận đăng ký + khu làm việc của Project Lead: **intake → brief → tìm người → review → chốt đội**.
Node 22, SQLite có sẵn trong Node (`node:sqlite`), **không có dependency**.

## Chạy thử trên máy (5 phút)

```bash
# Node 22.9 trở lên
node --version
cp .env.example .env        # DEMO_MODE=1 sẵn trong file mẫu
npm start                   # http://localhost:3000
```

Lần chạy đầu với database trống và `DEMO_MODE=1`, server tự nạp kịch bản **"matching"** và in ra số dòng đã nạp.
Tài khoản demo (mật khẩu `demo1234`) hiện trên trang Đăng nhập và trên thanh vàng ở đầu trang:

| Vai | Email |
|---|---|
| Project Lead | pl@bridgework.demo |
| SME (F&B) | sme@bridgework.demo |
| Sinh viên — Research | minhanh@bridgework.demo |
| Sinh viên — Content | thuha@bridgework.demo |

## Nạp / reset dữ liệu demo

```bash
npm run seed -- start      # SME vừa gửi yêu cầu F&B (REQ-001), chưa có brief
npm run seed -- matching   # BW-T001 đang mở, 2 người Content, báo "Thiếu vai Market Researcher"
npm run seed -- locked     # đội BW-T001 đã chốt
```

Script in đường dẫn database trước khi chạy và số dòng sau khi chạy. Nó **từ chối** chạy nếu database có tài khoản không phải demo (thêm `--force` nếu chắc chắn).
Trong web: Khu PL → Việc cần xử lý → "Nạp lại dữ liệu demo" (chỉ có khi `DEMO_MODE=1`).

## Kiểm thử

```bash
npm test                   # 34 test: matching, luồng chốt đội, phân quyền, CSRF, cookie, migration, import CSV
```

## Bản preview không cần server

```bash
npm run build:preview      # → dist/preview/ (HTML/JS tĩnh)
```

Không có server trả lời `/api/meta`, app tự chuyển sang chế độ demo: chạy **đúng** `shared/service.js` trong trình duyệt, dữ liệu lưu trong localStorage của trình duyệt đó. Thêm `?demo=1` để ép chế độ này.

## Cấu trúc

```
shared/      logic dùng chung server + trình duyệt
  service.js   mọi API route (bảng route không phụ thuộc framework)
  matching.js  đánh giá ứng viên, kiểm tra đội
  validate.js  kiểm tra input, độ đầy đủ của brief
  schema.js    schema khai báo (nguồn sự thật cho DB)
  seed.js      kịch bản demo — dựng bằng chính các API thật
  csv.js       đọc CSV Google Forms
server/      node:http, SQLite store, mật khẩu scrypt, phiên cookie
public/      SPA (vanilla JS, hash router), CSS, font Be Vietnam Pro (OFL)
scripts/     build-info, seed, create-pl, build-preview
test/        node:test
docs/        quyết định, BRD, SRS, user stories, quy trình, truy vết
```

Tài liệu: [docs/DECISIONS.md](docs/DECISIONS.md) · [docs/RUNBOOK.md](docs/RUNBOOK.md) · [docs/BRD.md](docs/BRD.md) · [docs/SRS.md](docs/SRS.md) · [docs/USER-STORIES.md](docs/USER-STORIES.md) · [docs/PROCESS.md](docs/PROCESS.md) · [docs/TRACEABILITY.md](docs/TRACEABILITY.md)
