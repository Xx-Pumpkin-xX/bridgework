# Truy vết yêu cầu → code → test

_2026-12-04 · Trạng thái: hiện hành. Trỏ theo **file + route/hàm**, không theo số dòng._
_Route nằm trong bảng `route(...)` của `public/shared/service.js`; tìm bằng `grep -n "'/api/..." public/shared/service.js`. Mọi đường dẫn `shared/` bên dưới nằm trong `public/shared/`._

| Yêu cầu | Story | Code | Test |
|---|---|---|---|
| F-01, F-02 | US-01 | `validateWaitlist` (shared/validate.js); route `POST /api/waitlist`; view `waitlist` (public/views/public.js) | flow.test.js "wrong types on public routes…" |
| F-03 | US-01 | `upsertStudent` (shared/service.js) | csv.test.js "import dry-run…" (nhánh cập nhật) |
| F-04 | US-02 | `validateSmeRequest`; route `POST /api/sme-requests` (gắn `flags`) | e2e mobile `#/sme` |
| F-05 | US-03 | `validateApplication`; route `POST /api/applications` | flow.test.js "application must confirm…" |
| F-06 | US-03 | route `POST /api/applications` (`duplicate_of`) | flow.test.js "re-applying…" |
| F-07 | US-01..03 | hàm `done` (public/views/public.js) | e2e.py |
| F-08 | US-10 | `parseCsv`, `mapHeaders`, `parseHours` (shared/csv.js); route `POST /api/admin/import` | csv.test.js (4 test) |
| F-10 | US-04 | route `POST /api/admin/requests/:id/task` | flow.test.js "task cannot open…" |
| F-11 | US-04 | `briefMissing` (shared/validate.js); route `POST /api/admin/tasks/:id/send-to-sme` | flow.test.js "task cannot open…" (từ chối khi thiếu) |
| F-12 | — | `publicTask` (shared/service.js) bỏ `sme_budget` | flow.test.js "public task API never exposes…" |
| F-13 | US-04 | route `POST /api/me/tasks/:id/confirm-brief` | flow.test.js "task cannot open…" |
| F-14 | US-04 | route `POST /api/admin/tasks/:id/open`; route `PUT /api/admin/tasks/:id` (xóa `sme_confirmed_at`) | flow.test.js "task cannot open…" (đối chứng 409 → 200) |
| F-20 | US-05 | `evaluateCandidate`, `rankCandidates` (shared/matching.js); `busySlotsByStudent`, `taskRange` (shared/service.js) | matching.test.js (5 test) |
| F-21 | US-05 | `missingProfileFields` (shared/matching.js); route `GET /api/admin/dashboard` (`incomplete`) | matching.test.js "missingProfileFields…" |
| F-22 | US-05 | route `POST /api/admin/roles/:id/invite`; `POST /api/me/invitations/:id/decline` | flow.test.js "full demo walk…" |
| F-23 | US-06 | route `POST /api/admin/applications/:id/review` | flow.test.js "full demo walk…" |
| F-30 | US-07 | route `POST /api/admin/tasks/:id/team/members` | flow.test.js "full demo walk…" (409 trước review, 200 sau) |
| F-31 | US-07 | `checkTeam` (shared/matching.js) | matching.test.js "two Content people…", "complete team passes…", "no common check-in…" |
| F-32 | US-07 | route `POST /api/admin/teams/:id/request-confirmation`; `requireDraftTeam` | flow.test.js "full demo walk…" |
| F-33 | US-08 | `teamReadyToLock`, `maybeLockTeam`; routes `POST /api/me/team-members/:id/confirm`, `POST /api/me/teams/:id/confirm` | flow.test.js "full demo walk…", "a declining member…"; matching.test.js "lock needs…" |
| F-34 | US-09 | route `GET /api/admin/dashboard`; view `dashboard` (public/views/admin.js) | e2e.py (chụp 04-dash) |
| F-40 | — | route `POST /api/auth/signup`; scripts/create-pl.js | — (chưa có test riêng) |
| F-41 | — | route `GET /api/tasks` (lọc + sắp xếp) | e2e.py (02-tasks) |
| F-42 | — | shared/seed.js `seed`; route `POST /api/admin/demo/reset` | flow.test.js "scenario matching…" |
| F-43 | — | route `GET /api/admin/export`; view `log` (public/views/admin.js) | flow.test.js "export is PL-only…" |
| F-44 | — | `ensureBootstrapPl` (server/api.js), gọi từ server/index.js và worker/index.js | server.test.js "bootstrap PL…" |
| N-14 | — | `handleApi` (server/api.js); `SqlStore` (server/sql-store.js); `doDriver` (worker/index.js); `nodeDriver` (server/store-sqlite.js) | e2e.py trên Node, `wrangler dev` và bản preview |
| N-01 | — | `APPEND_ONLY` (shared/schema.js); `update`/`remove` trong cả hai store | flow.test.js "reviews and events are append-only"; server.test.js "SQLite store round-trips…" |
| N-04 | — | `dispatch` (shared/service.js) | flow.test.js "roles: …" |
| N-05 | — | `writeAllowed` (server/api.js) | server.test.js "cross-site write…" |
| N-06 | — | server/auth.js `cookieAttrs`, `setCookie`, `clearCookie`, `hashPassword` | server.test.js "logout clears…" |
| N-07 | — | `clean.*` (shared/validate.js); `handleApi` (server/api.js); `try/catch` trong `createServer` và `BridgeworkDB.fetch` | server.test.js "a boolean password…", "malformed JSON…" |
| N-08 | — | server/sql-store.js (`q`, tham số `?`) | server.test.js "search input with SQL-looking text…" |
| N-09 | — | `SqlStore.migrate` (server/sql-store.js) | server.test.js "migration adds…" |
| N-10 | — | scripts/build-info.js; `/healthz` | thủ công: `curl localhost:3000/healthz` |
| — | — | `serveStatic` (chặn thoát thư mục) | server.test.js "static serving cannot escape…" |

## Tự kiểm

```bash
npm test                                   # 36 test, phải "fail 0"
grep -c "^route(" public/shared/service.js # số route (hiện 49)
npm run cf:dev & python3 test/e2e.py http://localhost:8787/
```

## Đã biết chưa có test
F-40 (đăng ký tài khoản) chỉ được kiểm qua giao diện, chưa có test tự động.
