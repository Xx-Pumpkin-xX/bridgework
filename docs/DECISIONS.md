# BridgeWork — Brief & quyết định kỹ thuật

_Ngày: 2026-12-04 (cập nhật cùng ngày: Cloudflare, concept) · Trạng thái: đang dùng · Người ghi: Phong (cùng Claude)_
_Nguồn yêu cầu: "BridgeWork — Bàn giao yêu cầu cho bạn làm tech" (bản .md nhóm gửi)._

## Tóm tắt brief (dưới 1 trang)

| | |
|---|---|
| **Là gì** | Web giới thiệu BridgeWork + nhận đăng ký + khu làm việc của Project Lead (PL) để biến nhu cầu SME thành task, tìm sinh viên cho từng vai trò và chốt đội. |
| **Ai dùng** | Khách (xem trang, gửi form) · Sinh viên (tài khoản demo: xem lời mời, đơn, xác nhận đội) · SME (tài khoản demo: xác nhận brief, xác nhận đội) · PL/admin (toàn bộ quy trình). |
| **Không được mất** | Đơn ứng tuyển, kết quả review, xác nhận đội, nhật ký thao tác. Review và nhật ký **chỉ thêm dòng**, không sửa/xóa; review lại = thêm một dòng review mới. |
| **Không được tuyên bố** | Thù lao, deadline, số liệu đối tác chỉ hiện như thông tin thật khi PL đánh dấu **đã xác nhận**. Mọi dữ liệu mẫu hiện nhãn "Mẫu". |
| **Chạy ở đâu** | **Cloudflare Workers** (giao diện = static assets, API + SQLite trong một Durable Object). Cùng code vẫn chạy được trên Node 22 + file SQLite. Bản preview chạy hoàn toàn trên trình duyệt với dữ liệu mẫu. |
| **Giả định (chưa được trả lời)** | Xem mục "Giả định" bên dưới. |

## Quyết định

| # | Quyết định | Vì sao | Đã cân nhắc và **không** chọn |
|---|---|---|---|
| D1 | **Node 22 + `node:sqlite`, không framework, 0 dependency** | Một tiến trình, một file dữ liệu, không cần build native module; dễ cho nhóm sinh viên chạy và bàn giao. | Next.js + Supabase: nhóm phải tạo tài khoản Supabase trước; thêm build step. Express: tiện nhưng không cần cho ~40 route. |
| D2 | **Logic nghiệp vụ nằm ở `shared/`, chạy được cả trên server lẫn trình duyệt** | Bản preview (không có server) dùng đúng code matching / kiểm tra đội / chuyển trạng thái của bản thật, nên demo không "nói dối" so với hệ thống. | Viết bản demo riêng bằng dữ liệu cứng: sẽ lệch với bản thật sau vài lần sửa. |
| D3 | **Ba vai đăng nhập: PL, Sinh viên, SME + tài khoản demo** | Nhóm muốn thiết kế đủ use case. Chốt đội cần **cả người được mời và phía dự án** xác nhận (spec §3.5) — có tài khoản thì xác nhận là hành động thật, không phải PL tự tích. | Một mật khẩu admin chung: không biết ai đã chốt đội. |
| D4 | **Form gửi không cần tài khoản**; tài khoản SV/SME tự nối với hồ sơ theo email | Giảm rào cản đăng ký Waitlist; giữ đúng phạm vi bản đầu. | Bắt tạo tài khoản trước khi gửi form. |
| D5 | **Form trên web + import CSV từ Google Forms** | Dữ liệu cũ không mất; form mới dùng trường đã chuẩn hóa (spec §2). Import chạy thử (dry-run) trước khi ghi. | Đọc thẳng Google Sheets API: cần OAuth, để sau. |
| D6 | **Giờ cam kết là số + cờ "đã xác nhận giờ"** | Dải giờ cũ chồng ở mốc 8 giờ. Dữ liệu import từ dải giờ lấy cận dưới và gắn "Cần xác nhận giờ". | Giữ dải giờ. |
| D7 | **Không có thanh toán, escrow, crowdfunding** | Spec: cần đặc tả riêng. Ngân sách SME và thù lao SV là hai trường văn bản tách nhau, ngân sách SME chỉ PL thấy. | — |
| D8 | **Mật khẩu băm scrypt, phiên lưu trong DB, cookie HttpOnly + SameSite=Lax, kiểm tra Origin cho mọi request ghi** | Bảo vệ hồ sơ thật khi lên mạng. | JWT trong localStorage: lộ khi có XSS, khó thu hồi. |
| D9 | **Trả 404 (không phải 403) khi người dùng xem bản ghi không thuộc quyền** | Không xác nhận bản ghi tồn tại. | — |
| D10 | **Cột thêm sau bản đầu đi qua migration "kiểm tra rồi ALTER"** sinh từ `shared/schema.js` | `CREATE TABLE IF NOT EXISTS` không thêm cột vào DB cũ. | — |
| D11 | **Ngôn ngữ giao diện: tiếng Việt; tên 9 mảng giữ nguyên như spec** | Đối tượng là sinh viên/SME Việt Nam. | — |
| D12 | **Host trên Cloudflare Workers; database = SQLite trong một Durable Object** (2026-12-04) | Phong host trên Cloudflare. SQL API của Durable Object là SQLite **đồng bộ**, nên `SqlStore` và bảng route chạy nguyên vẹn — chỉ thêm một driver (`worker/index.js`). Một tài khoản, gói Free, không có dịch vụ thứ hai phải trông. | **Supabase**: phải viết lại tầng dữ liệu sang Postgres + async và thêm một dịch vụ, một bộ khóa; gói Free tạm dừng project khi lâu không dùng. **D1**: cũng SQLite nhưng API async → phải đổi mọi handler sang `await`. |
| D13 | **Một Durable Object tên `main` giữ toàn bộ dữ liệu** | Quy mô vài nghìn dòng; một DO xử lý tuần tự nên không có tranh chấp ghi. | Chia nhiều DO theo task: phức tạp, chưa cần. |
| D14 | **Tạo PL đầu tiên từ biến `PL_EMAIL` + secret `PL_PASSWORD` lúc khởi động; sao lưu bằng nút "Tải bản sao lưu (JSON)"** | Cloudflare không có shell để chạy `create-pl` hay `sqlite3 .backup`. | — |
| D15 | **Giá thành băm mật khẩu ghi trong từng hash; Cloudflare dùng `SCRYPT_N=8192`** | Worker gói Free ít CPU mỗi request; hạ chi phí mà không làm hỏng hash cũ. | — |
| D16 | **Concept "bảng việc giấy"**: nền kem, mực navy, highlight vàng, bóng đổ lệch như giấy cắt; hero là một phiếu task ghim trên bảng, có tem "Đã chốt" và ghi chú của Hải | Lấy từ chính sản phẩm (phiếu việc, con dấu, giấy ghi chú) và hợp với loạt ảnh papercraft của fanpage; giữ đúng 4 màu nhận diện. Phong để Claude chọn. | Landing page kiểu SaaS (thẻ trắng, gradient): giống mọi web AI tạo. |

## Giả định (chưa có câu trả lời — sửa ở đây khi nhóm chốt)

- A1. ~~Tên, mã, brief task F&B chưa thống nhất~~ → **Đã chốt 2026-12-04:** dùng tên, mã, brief do Claude soạn ("Chân dung khách Gen Z & kế hoạch nội dung", **BW-T001**) cho demo. Bản thật sau này PL nhập trong Khu PL (mã do hệ thống tự cấp), không cần sửa code.
- A2. **Logo và mascot Hải đã có (2026-12-04)**, tách nền trong suốt tại `public/brand/` (logo navy, logo sáng cho header navy, mark, favicon, `hai.webp`). Bộ nhận diện Canva "BridgeWork – Brand Identity" v1 đã đọc qua kết nối Canva: màu trùng spec; thêm font phụ **Roboto Mono** (mã task, deadline, nhãn); slogan "Có task thật, mới có tự tin thật.", dòng định vị "PL đầu tiên giao bạn một việc thật" và giọng Hải ("Task nè! Làm xong là mình vỗ tay.", 4 lời hứa) lấy nguyên từ Canva; hero dùng nền vàng như ảnh bìa. Nội dung trang chủ, link liên hệ/fanpage: vẫn chưa có.
- A3. Khung giờ check-in = thứ × buổi (sáng/chiều/tối). Một task có một buổi check-in cố định.
- A4. "Trùng buổi check-in" = buổi check-in của task trùng với buổi check-in của một đội khác mà sinh viên đã được chốt. "Vướng buổi check-in" = sinh viên không rảnh buổi đó.
- A5. Yêu cầu SME trên 4 tuần không bị chặn; được gắn cờ "Cần tư vấn / chia chặng" để PL xử lý.
- A6. Không gửi email/Zalo tự động ở bản đầu; trạng thái và lời mời hiện trong cổng của SV/SME.

## Câu hỏi đã trả lời (2026-12-04)

1. ~~Hosting và ai trực khi lỗi?~~ → **Phong host (Cloudflare) và tự xử lý khi lỗi.**
2. ~~Giữ hồ sơ bao lâu?~~ → **Chưa đặt hạn.** Không có xóa tự động; khi cần sẽ quyết sau.
3. ~~Mức thù lao?~~ → **Phong đã thống nhất với đối tác.** Con số chưa nằm trong code: PL nhập ở Brief → "Thù lao sinh viên" rồi tích "đã xác nhận" thì mới hiện công khai.
