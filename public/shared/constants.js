// Shared vocabulary — used by server, browser and tests. Change labels here only.

export const AREAS = [
  { id: 'marketing', label: 'Marketing & Content' },
  { id: 'research', label: 'Market Research' },
  { id: 'logistics', label: 'Logistics & Supply Chain' },
  { id: 'data', label: 'Data & Business Analysis' },
  { id: 'bizdev', label: 'Business Development/Sales' },
  { id: 'operations', label: 'Operations' },
  { id: 'finance', label: 'Finance/Accounting' },
  { id: 'product', label: 'Product/UX/Tech' },
  { id: 'hr', label: 'HR' },
];
export const AREA_IDS = AREAS.map(a => a.id);
export const areaLabel = id => (AREAS.find(a => a.id === id) || {}).label || id || '—';

export const DAYS = [
  { id: 'T2', label: 'Thứ 2' }, { id: 'T3', label: 'Thứ 3' }, { id: 'T4', label: 'Thứ 4' },
  { id: 'T5', label: 'Thứ 5' }, { id: 'T6', label: 'Thứ 6' }, { id: 'T7', label: 'Thứ 7' },
  { id: 'CN', label: 'Chủ nhật' },
];
export const PARTS = [
  { id: 'sang', label: 'sáng' }, { id: 'chieu', label: 'chiều' }, { id: 'toi', label: 'tối' },
];
export const SLOT_IDS = DAYS.flatMap(d => PARTS.map(p => `${d.id}-${p.id}`));
export function slotLabel(slot) {
  if (!slot) return '—';
  const [d, p] = slot.split('-');
  const day = DAYS.find(x => x.id === d); const part = PARTS.find(x => x.id === p);
  return day && part ? `${day.label} ${part.label}` : slot;
}

export const MODES = [
  { id: 'online', label: 'Online' },
  { id: 'offline', label: 'Offline (tại chỗ)' },
  { id: 'hybrid', label: 'Kết hợp' },
];
export const modeLabel = id => (MODES.find(m => m.id === id) || {}).label || '—';

export const YEARS = ['Năm 1', 'Năm 2', 'Năm 3', 'Năm 4', 'Năm 5+', 'Mới tốt nghiệp'];

export const DURATIONS = [
  { id: '2w', label: '2 tuần', weeks: 2 },
  { id: '3w', label: '3 tuần', weeks: 3 },
  { id: '4w', label: '4 tuần', weeks: 4 },
  { id: 'gt4w', label: 'Trên 4 tuần', weeks: null },
  { id: 'unsure', label: 'Chưa rõ, cần tư vấn', weeks: null },
];

// ---- statuses (spec §3 table) -------------------------------------------------
export const REQUEST_STATUS = {
  'moi': 'Mới nhận',
  'can-lam-ro': 'Cần làm rõ',
  'brief-xac-nhan': 'Brief đã xác nhận',
};
// Stored task status; the matching-phase statuses are derived (see taskPhase in matching.js)
export const TASK_STATUS = {
  'nhap': 'Nháp',
  'cho-sme': 'Chờ SME xác nhận brief',
  'dang-mo': 'Đang mở',
  'dong': 'Đã đóng',
};
export const TASK_PHASE = {
  'nhap': 'Nháp',
  'cho-sme': 'Chờ SME xác nhận brief',
  'dang-mo': 'Đang mở',
  'dang-ghep': 'Đang ghép',
  'du-nguoi': 'Đủ người',
  'thieu-vai': 'Còn thiếu vai',
  'dong': 'Đã đóng',
};
export const APP_STATUS = {
  'da-nhan': 'Đã nhận',
  'dang-review': 'Đang review',
  'de-xuat': 'Đề xuất',
  'can-trao-doi': 'Cần trao đổi',
  'chua-phu-hop': 'Chưa phù hợp',
  'trung': 'Trùng — đã loại',
  'rut': 'Đã rút',
};
export const REVIEW_RESULT = {
  'phu-hop': 'Phù hợp',
  'can-trao-doi': 'Cần trao đổi',
  'chua-phu-hop': 'Chưa phù hợp với vai trò này',
};
export const REVIEW_TO_APP = { 'phu-hop': 'de-xuat', 'can-trao-doi': 'can-trao-doi', 'chua-phu-hop': 'chua-phu-hop' };
export const REVIEW_CRITERIA = [
  { id: 'c_output', label: 'Hiểu đầu ra của vai trò' },
  { id: 'c_start', label: 'Có cách bắt đầu hợp lý' },
  { id: 'c_quality', label: 'Biết tự kiểm tra chất lượng' },
];
export const TEAM_STATUS = {
  'de-xuat': 'Đề xuất',
  'cho-xac-nhan': 'Chờ xác nhận',
  'da-chot': 'Đã chốt',
};
export const INVITE_STATUS = {
  'da-moi': 'Đã mời',
  'da-ung-tuyen': 'Đã ứng tuyển',
  'tu-choi': 'Từ chối',
};
export const ROLES = { pl: 'Project Lead', student: 'Sinh viên', sme: 'Doanh nghiệp (SME)' };
