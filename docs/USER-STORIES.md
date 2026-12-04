# User stories — BridgeWork bản đầu

_2026-12-04 · Trạng thái: hiện hành. Chọn user stories (không làm thêm use case) vì nhóm làm theo kiểu agile; hai bộ song song sẽ lệch nhau._
_Mỗi story trỏ về yêu cầu SRS. Tiêu chí chấp nhận dạng Given/When/Then rút gọn._

### US-01 Sinh viên vào danh sách chờ — F-01, F-02, F-03
Là **sinh viên**, tôi muốn để lại mảng, kỹ năng và lịch rảnh, để PL mời tôi đúng task.
- Bỏ trống mảng và không tích "cần tư vấn" → báo lỗi ngay tại ô đó.
- Chọn 3 mảng muốn thử → báo "tối đa hai".
- Gửi lại cùng email → hồ sơ cũ được cập nhật, không có hồ sơ thứ hai.
- Gửi xong thấy mã hồ sơ `SV-xxxx`.

### US-02 SME gửi nhu cầu — F-04
Là **SME**, tôi muốn mô tả việc cần làm mà không phải viết brief.
- Chọn "Trên 4 tuần" → thấy ghi chú sẽ được tư vấn chia chặng; yêu cầu mang cờ đó trong khu PL.
- Gửi xong thấy mã `REQ-xxx`.

### US-03 Sinh viên ứng tuyển đúng task — F-05, F-06
Là **sinh viên**, tôi muốn ứng tuyển một vai cụ thể và thấy mini-task của vai đó.
- Đổi vai trong danh sách → mini-task đổi theo.
- Vai đã đủ người không có trong danh sách.
- Thiếu một trong 4 xác nhận → không gửi được.
- Nộp lại cùng vai → vẫn nhận, có cảnh báo trùng.

### US-04 PL làm brief — F-10…F-14
Là **PL**, tôi muốn biến yêu cầu thành brief đủ thông tin và được SME xác nhận trước khi mở.
- Nút "Gửi SME xác nhận" bị khóa khi brief còn thiếu; danh sách mục thiếu hiện phía trên.
- Bấm "Mở tuyển" trước khi SME xác nhận → bị từ chối.
- SME yêu cầu sửa → brief về Nháp, ghi chú của SME hiện ở yêu cầu.

### US-05 PL tìm người cho một vai — F-20, F-21, F-22
Là **PL**, tôi muốn thấy vì sao một hồ sơ khớp hay vướng, để mời có căn cứ.
- Hồ sơ thiếu giờ → nhóm "Cần xác nhận" với lý do "Cần xác nhận giờ".
- Hồ sơ không rảnh buổi check-in → "Vướng buổi check-in (Thứ 4 tối)".
- Hồ sơ đã ở một đội đã chốt có buổi check-in trùng và thời gian chồng → "Trùng buổi check-in với BW-Txxx".
- Bấm "Mời" → sinh viên thấy lời mời; nút đổi thành "Đã mời".

### US-06 PL review đơn — F-23
Là **PL**, tôi muốn ghi kết quả review kèm lý do theo 3 tiêu chí.
- Bỏ trống lý do → không ghi được.
- Review lại → lịch sử giữ cả hai lần.

### US-07 PL chốt đội — F-30…F-33
Là **PL**, tôi muốn biết đội còn thiếu gì trước khi chốt.
- Đội có 1 Content chính + 1 Content dự phòng, chưa có Research → khung đỏ "Thiếu vai Market Researcher", nút "Gửi xác nhận" bị khóa, có nút "Tìm người cho Market Researcher".
- Đủ vai → gửi xác nhận; đội "Chờ xác nhận".
- Mọi thành viên chính và SME đồng ý → "Đã chốt". Chỉ thành viên đồng ý → vẫn "Chờ xác nhận".

### US-08 Thành viên và SME xác nhận — F-33
Là **sinh viên/SME**, tôi muốn xác nhận tham gia ngay trong cổng của mình.
- Sinh viên thấy vai, lịch, check-in, thù lao trước khi bấm xác nhận.
- Từ chối → PL thấy "đã từ chối — chọn người dự phòng hoặc mở lại vai".

### US-09 PL xử lý tồn đọng — F-34
Là **PL**, tôi muốn một màn hình liệt kê mọi việc đang chờ mình.
- Có đủ 9 nhóm việc; nhóm trống ghi rõ "không có…".

### US-10 PL nhập dữ liệu Google Forms — F-08
- Chạy thử không thay đổi số hồ sơ; báo số mới / cập nhật / lỗi theo dòng.
- Nhập thật tạo đúng số hồ sơ đã báo.
