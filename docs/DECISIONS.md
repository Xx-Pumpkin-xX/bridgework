# BridgeWork — Brief & quyết định kỹ thuật

_Ngày: 2026-12-04 · Trạng thái: đang dùng · Người ghi: Phong (cùng Claude)_
_Nguồn yêu cầu: "BridgeWork — Bàn giao yêu cầu cho bạn làm tech" (bản .md nhóm gửi)._

## Tóm tắt brief (dưới 1 trang)

| | |
|---|---|
| **Là gì** | Web giới thiệu BridgeWork + nhận đăng ký + khu làm việc của Project Lead (PL) để biến nhu cầu SME thành task, tìm sinh viên cho từng vai trò và chốt đội. |
| **Ai dùng** | Khách (xem trang, gửi form) · Sinh viên (tài khoản demo: xem lời mời, đơn, xác nhận đội) · SME (tài khoản demo: xác nhận brief, xác nhận đội) · PL/admin (toàn bộ quy trình). |
| **Không được mất** | Đơn ứng tuyển, kết quả review, xác nhận đội, nhật ký thao tác. Review và nhật ký **chỉ thêm dòng**, không sửa/xóa; review lại = thêm một dòng review mới. |
| **Không được tuyên bố** | Thù lao, deadline, số liệu đối tác chỉ hiện như thông tin thật khi PL đánh dấu **đã xác nhận**. Mọi dữ liệu mẫu hiện nhãn "Mẫu". |
| **Chạy ở đâu** | Một tiến trình Node 22 + một file SQLite. Deploy được lên Railway/Fly.io (cần volume) hoặc VPS. Bản preview chạy hoàn toàn trên trình duyệt với dữ liệu mẫu. |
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

## Giả định (chưa có câu trả lời — sửa ở đây khi nhóm chốt)

- A1. Tên, mã, brief của task F&B demo chưa thống nhất (Job Drop và Form 3 ghi khác nhau). Bản này dùng tên tạm **"Chân dung khách Gen Z & kế hoạch nội dung (mẫu)"**, mã **BW-T001**.
- A2. Logo, mascot Hải, nội dung trang chủ, link liên hệ/fanpage: chưa có → dùng chỗ trống có nhãn. Hải hiện là huy hiệu chữ.
- A3. Khung giờ check-in = thứ × buổi (sáng/chiều/tối). Một task có một buổi check-in cố định.
- A4. "Trùng buổi check-in" = buổi check-in của task trùng với buổi check-in của một đội khác mà sinh viên đã được chốt. "Vướng buổi check-in" = sinh viên không rảnh buổi đó.
- A5. Yêu cầu SME trên 4 tuần không bị chặn; được gắn cờ "Cần tư vấn / chia chặng" để PL xử lý.
- A6. Không gửi email/Zalo tự động ở bản đầu; trạng thái và lời mời hiện trong cổng của SV/SME.

## Câu hỏi còn mở cho nhóm

1. Hosting nào và ai trực khi web lỗi ngoài giờ? (Nếu "không ai", nên chọn nền tảng tự restart như Railway/Fly.)
2. Giữ hồ sơ sinh viên bao lâu sau khi dự án kết thúc? Ai trong nhóm được xem hồ sơ thật?
3. Mức hiển thị thù lao/deadline nào đã được xác nhận để bật cờ "đã xác nhận"?
