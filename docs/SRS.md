# SRS — BridgeWork bản đầu

_2026-12-04 · Trạng thái: hiện hành, viết từ code commit đầu tiên · Mọi yêu cầu được truy vết tới code và test trong [TRACEABILITY.md](TRACEABILITY.md)._
_Ký hiệu **[GĐ]** = giả định chưa được nhóm xác nhận (xem DECISIONS.md)._

## 1. Chức năng

### Tiếp nhận
- **F-01** Khách gửi form Waitlist không cần tài khoản. Bắt buộc: họ tên, email hợp lệ, trường, ≥1 mảng muốn thử hoặc tích "Chưa rõ, cần tư vấn". Tối đa 2 mảng muốn thử.
- **F-02** Waitlist tách *mảng muốn thử* và *kỹ năng có thể làm*; có ngày bắt đầu, số giờ cam kết/tuần (số nguyên 1–40), khung check-in (thứ × buổi), hình thức, minh chứng tùy chọn.
- **F-03** Email đã có hồ sơ thì form cập nhật hồ sơ đó, không tạo bản trùng, và ghi thời điểm cập nhật lịch.
- **F-04** Khách gửi yêu cầu SME. Bắt buộc: tên DN, người liên hệ, email, nhóm đầu việc, mô tả ≥20 ký tự, sản phẩm muốn nhận, thời lượng. Thời lượng "Trên 4 tuần"/"Chưa rõ", làm tại chỗ, hạn chót cứng được gắn cờ để PL xử lý.
- **F-05** Đơn ứng tuyển gắn sẵn mã task; chỉ chọn được vai đang mở của đúng task; bắt buộc mini-task ≥30 ký tự và 4 xác nhận (lịch, giờ, check-in, thù lao). Từ chối nếu task không mở hoặc quá hạn ứng tuyển.
- **F-06** Nộp lại cùng vai: đơn vẫn được nhận nhưng gắn "trùng với DON-xxxx" để PL xử lý.
- **F-07** Sau mỗi form, người gửi thấy màn hình xác nhận có mã hồ sơ/yêu cầu/đơn.
- **F-08** PL nhập CSV Google Forms (Waitlist hoặc SME): tự ánh xạ cột theo tiêu đề, chạy thử không ghi, rồi nhập thật. Dải giờ cũ → cận dưới + "cần xác nhận giờ".

### Brief và task
- **F-10** PL tạo brief nháp từ một yêu cầu; brief điền sẵn đầu ra, dữ liệu, ngày, thời lượng, ngân sách.
- **F-11** Brief chỉ gửi SME khi đủ: mục tiêu, đầu ra, tài liệu, nghiệm thu, mốc review, người duyệt, ngày bắt đầu, thời lượng 2–4 tuần, hình thức, buổi check-in, hạn ứng tuyển, ≥1 vai; mỗi vai có đầu ra, kỹ năng tối thiểu, giờ, số chỗ, mini-task. Hệ thống liệt kê mục còn thiếu.
- **F-12** Ngân sách SME và thù lao sinh viên là hai trường riêng. Ngân sách SME không bao giờ có trong API công khai.
- **F-13** SME xác nhận hoặc yêu cầu sửa brief. Xác nhận → yêu cầu chuyển "Brief đã xác nhận". Yêu cầu sửa → brief về Nháp, yêu cầu về "Cần làm rõ" kèm ghi chú.
- **F-14** PL chỉ mở tuyển được khi SME đã xác nhận. Sửa nội dung brief sau khi SME xác nhận (khi chưa mở) xóa xác nhận đó.

### Tìm người và review
- **F-20** Với mỗi vai, PL xem hồ sơ xếp theo mức **Khớp / Cần xác nhận / Vướng**, mỗi hồ sơ kèm lý do: kỹ năng/mảng, ngày bắt đầu, số giờ, buổi check-in, hình thức, trùng buổi check-in với đội đã chốt có thời gian chồng lấn.
- **F-21** Hồ sơ thiếu ngày bắt đầu, số giờ (hoặc giờ chưa xác nhận), check-in, hình thức, mảng/kỹ năng → vào "hàng chờ xác nhận" trên bảng việc.
- **F-22** PL mời một hồ sơ vào một vai; sinh viên thấy lời mời trong cổng, ứng tuyển hoặc từ chối.
- **F-23** PL review đơn theo 3 tiêu chí và kết quả Phù hợp / Cần trao đổi / Chưa phù hợp, **bắt buộc lý do ≥10 ký tự**. Review lại tạo dòng mới, không ghi đè.

### Đội
- **F-30** Chỉ đơn "Đề xuất" (review Phù hợp) được thêm vào đội, ở dạng chính hoặc dự phòng.
- **F-31** Kiểm tra đội: mỗi vai đủ số người chính; giờ cam kết ≥ giờ của vai; mọi người chính rảnh buổi check-in của task; báo "Thiếu vai <tên vai>", "Dư người", "Chưa có giờ check-in chung", "đã từ chối".
- **F-32** PL chỉ gửi xác nhận khi kiểm tra đội không còn vấn đề. Gửi xác nhận khóa thay đổi thành viên cho đến khi PL mở lại.
- **F-33** Đội chuyển **Đã chốt** khi và chỉ khi mọi thành viên chính đồng ý **và** SME đồng ý. Một người từ chối → đội về Đề xuất.
- **F-34** Bảng việc PL hiển thị: yêu cầu mới/cần làm rõ, brief thiếu, chờ SME, sẵn sàng mở, vai chưa có người, đơn cần review, đội chờ xác nhận (ghi rõ chờ ai), lời mời treo, hồ sơ thiếu thông tin.

### Tài khoản và hiển thị
- **F-40** Ba vai: PL, Sinh viên, SME. SV/SME tự đăng ký, tài khoản nối với hồ sơ/doanh nghiệp theo email. PL tạo bằng lệnh `create-pl`.
- **F-41** Hot Tasks lọc theo mảng; task có vai còn mở xếp trước. Chi tiết task có mã, đầu ra, vai, lịch, thời lượng, hình thức, hạn ứng tuyển, thù lao.
- **F-42** Chế độ demo: tài khoản demo, chuyển vai nhanh, nạp lại 3 kịch bản.
- **F-43** PL tải bản sao lưu JSON của mọi bảng; bản sao lưu không chứa hash mật khẩu và phiên.
- **F-44** PL đầu tiên được tạo lúc khởi động từ `PL_EMAIL` + `PL_PASSWORD` (≥12 ký tự), chỉ khi email chưa có tài khoản.

## 2. Phi chức năng

| Mã | Yêu cầu | Cách kiểm |
|---|---|---|
| **N-01 Không được mất** | Review và nhật ký chỉ thêm dòng; store từ chối update/delete trên hai bảng này. Đơn ứng tuyển không có API xóa. | test "append-only" |
| **N-02 Không được tuyên bố** | Thù lao chỉ hiện công khai khi PL bật "đã xác nhận"; ngày bắt đầu hiện nhãn "dự kiến" khi chưa chốt; mọi dữ liệu mẫu có nhãn "Mẫu". | test "public task API never exposes…" |
| **N-03 Không được hiển thị** | Ngân sách SME, email/điện thoại SV chỉ PL thấy. SME chỉ thấy tên + trường của thành viên đội mình. Form không hỏi CCCD, ngày sinh, địa chỉ. | xem `smeTask`, `GET /api/me/sme` |
| **N-04 Ai được đọc gì** | Sai vai hoặc bản ghi không thuộc mình → **404**, không phải 403; chưa đăng nhập → 401. | test "roles: …" |
| **N-05 Ghi chéo trang** | Mọi request ghi phải là JSON và (nếu có) Origin khớp; Sec-Fetch-Site khác same-origin bị chặn. | test "cross-site write…" kèm đối chứng |
| **N-06 Phiên** | Mật khẩu scrypt; token phiên ngẫu nhiên, DB chỉ lưu SHA-256; cookie HttpOnly, SameSite=Lax, Secure khi HTTPS; set và xóa cookie dùng cùng thuộc tính. | test "logout clears…" |
| **N-07 Input sai kiểu** | Route công khai nhận sai kiểu (boolean, mảng, null) trả 400/401, không làm sập tiến trình. | test "a boolean password…" |
| **N-08 SQL** | Mọi giá trị qua tham số; tên bảng/cột chỉ lấy từ schema và qua whitelist regex. | test "SQL-looking text" |
| **N-09 Schema** | Cột mới đến DB cũ qua migration kiểm-tra-rồi-ALTER, in ra từng thay đổi. | test "migration adds…" |
| **N-10 Bản build** | `/healthz` trả commit, nhánh, giờ build, cờ dirty. Build từ chối nếu file bí mật/DB bị track. | `curl /healthz` |
| **N-11 Di động** | Trang chủ và 3 form dùng được ở bề ngang 390px; vùng chạm ≥44px. | `test/e2e.py` chụp màn hình mobile |
| **N-12 Khi phụ thuộc hỏng** | Phụ thuộc duy nhất là Cloudflare (Worker + Durable Object). Cloudflare lỗi → site và API cùng ngừng; bản preview trên Claude vẫn chạy luồng demo. Rollback code không đụng dữ liệu. | RUNBOOK "Khi có lỗi" |
| **N-13 Vận hành** | Lỗi trong request được ghi log và trả 500, không làm chết Durable Object/tiến trình. Phong là người xử lý khi lỗi. | RUNBOOK |
| **N-14 Cùng một luật trên mọi nơi chạy** | Node, Cloudflare và bản preview gọi cùng `public/shared/service.js`; Node và Cloudflare dùng cùng `server/api.js` + `SqlStore`. | e2e.py chạy qua trên cả ba |
