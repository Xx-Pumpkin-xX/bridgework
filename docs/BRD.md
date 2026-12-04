# BRD — BridgeWork bản đầu

_2026-12-04 · Trạng thái: hiện hành · Nguồn: tài liệu bàn giao của nhóm · Chủ sở hữu: nhóm BridgeWork_

## Vấn đề
Sinh viên khó có trải nghiệm làm việc thật ngoài kỳ thực tập; SME/startup có việc nhỏ nhưng không có người biến nhu cầu thành đầu việc rõ ràng và chọn đúng người. Hiện dữ liệu nằm rải rác ở 3 Google Forms và một file Docs, PL ghép người bằng tay, không giải thích được vì sao chọn ai.

## Mục tiêu bản đầu
1. Nhận đăng ký qua 3 luồng (Waitlist, SME request, ứng tuyển task) và đưa dữ liệu Google Forms cũ vào cùng một chỗ.
2. PL biến một yêu cầu SME thành brief có tiêu chí nghiệm thu, được SME xác nhận trước khi mở tuyển.
3. PL tìm người theo từng vai và thấy **lý do** khớp/vướng cho từng hồ sơ.
4. Đội chỉ chốt khi đủ vai, đủ giờ, có buổi check-in chung **và** cả thành viên lẫn SME đã xác nhận.

## Thành công (đo được)
- Ca demo F&B đi hết từ yêu cầu đến "Đã chốt" trên điện thoại, không cần thao tác ngoài web. _(kiểm: `python3 e2e.py`, xem TRACEABILITY.md)_
- Mỗi hồ sơ trong danh sách tìm người có ít nhất một lý do hiển thị.
- 0 đội chuyển "Đã chốt" khi còn thiếu vai hoặc thiếu một xác nhận. _(kiểm: `npm test`)_

## Các bên liên quan
| Bên | Cần gì |
|---|---|
| Sinh viên | Biết task cần gì, nộp đơn nhanh, biết kết quả và lý do |
| SME | Gửi nhu cầu không cần viết brief; xác nhận brief và đội |
| Project Lead | Một chỗ xử lý mọi việc tồn đọng; ghép người có căn cứ |
| Nhóm BridgeWork | Dữ liệu demo để trình bày; nội dung/thương hiệu do nhóm cung cấp |

## Trong phạm vi
Trang chủ, Hot Tasks, 3 form, cổng SV/SME (tài khoản demo + tự đăng ký), khu PL (yêu cầu, brief, vai trò, tìm người, đơn, review, đội, hồ sơ, import CSV, nhật ký), trang minh họa Proof-of-Work bằng dữ liệu mẫu.

## Ngoài phạm vi (cần đặc tả riêng)
Thanh toán, escrow, crowdfunding · quản lý milestone/nghiệm thu thật · News & Industry Feed · AI chatbot, AI soạn brief · gửi email/Zalo tự động · quên mật khẩu.
