# Quy trình: từ yêu cầu SME đến đội đã chốt

_2026-12-04 · Trạng thái: hiện hành, khớp với các route trong `public/shared/service.js`. Gồm cả nhánh thất bại._

```mermaid
flowchart TD
  A[SME gửi form<br/>POST /api/sme-requests] --> B{Thời lượng > 4 tuần<br/>hoặc chưa rõ?}
  B -- có --> B1[Gắn cờ: tư vấn / chia chặng] --> C
  B -- không --> C[Yêu cầu: Mới nhận]
  C --> C2{Đủ thông tin?}
  C2 -- chưa --> C3[PL đặt Cần làm rõ + ghi chú] --> C
  C2 -- đủ --> D[PL tạo brief nháp<br/>POST /requests/:id/task]
  D --> E{Brief đủ mục?<br/>briefMissing}
  E -- thiếu --> D
  E -- đủ --> F[Gửi SME xác nhận]
  F --> G{SME}
  G -- yêu cầu sửa --> G1[Brief về Nháp<br/>Yêu cầu: Cần làm rõ] --> D
  G -- xác nhận --> H[Yêu cầu: Brief đã xác nhận]
  H --> I[PL mở tuyển — task lên Hot Tasks]
  I --> J[Sinh viên ứng tuyển] & K[PL tìm người, mời]
  K --> K1{Sinh viên}
  K1 -- từ chối lời mời --> K
  K1 -- ứng tuyển --> J
  J --> J1{Quá hạn / vai đóng?}
  J1 -- có --> J2[Từ chối đơn] 
  J1 -- không --> L[Đơn: Đã nhận<br/>trùng → gắn cờ]
  L --> M[PL review 3 tiêu chí + lý do]
  M -- Chưa phù hợp --> M1[Đơn đóng với lý do]
  M -- Cần trao đổi --> M2[Trao đổi rồi review lại] --> M
  M -- Phù hợp --> N[Đơn: Đề xuất → thêm vào đội]
  N --> O{checkTeam}
  O -- thiếu vai / giờ / check-in --> O1[Tìm thêm người · chuyển dự phòng lên · mở lại vai · trao đổi lại phạm vi với SME] --> K
  O -- đạt --> P[Gửi xác nhận: Chờ xác nhận]
  P --> Q{Thành viên chính}
  Q -- từ chối --> Q1[Đội về Đề xuất] --> O
  Q -- đều đồng ý --> R{SME}
  R -- chưa đồng ý + ghi chú --> Q1
  R -- đồng ý --> S[Đội: Đã chốt]
```

## Trạng thái (spec §3 + phần bổ sung)

| Đối tượng | Trạng thái | Ghi chú |
|---|---|---|
| Yêu cầu SME | Mới nhận → Cần làm rõ → Brief đã xác nhận | "Brief đã xác nhận" chỉ đặt bởi SME |
| Task | Nháp → Chờ SME → Đang mở → (Đang ghép → Đủ người / Còn thiếu vai) · Đã đóng | 3 trạng thái trong ngoặc được **suy ra** từ đội, không lưu (`taskPhase`) |
| Đơn | Đã nhận → Đang review → Đề xuất / Cần trao đổi / Chưa phù hợp · Trùng — đã loại · Đã rút | |
| Lời mời | Đã mời → Đã ứng tuyển / Từ chối | bổ sung so với spec |
| Đội | Đề xuất → Chờ xác nhận → Đã chốt | từ chối ở bước xác nhận → về Đề xuất |

## Wireframe

Không vẽ wireframe riêng: bản chạy được đã có trước, và ảnh chụp từ `test/e2e.py` (thư mục `shots/`) đóng vai trò đó — nhóm sửa trên hình thật dễ hơn sửa trên khung xám.
