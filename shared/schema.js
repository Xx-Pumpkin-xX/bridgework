// Declarative schema. The SQLite store builds tables from this and the migration
// step adds any column listed here that an existing database lacks (check-then-ALTER).
// NOTE: so the CREATE statement in an old database may understate the schema —
// this file is the source of truth.
//
// Column types: text | int | bool | json   (json = arrays/objects stored as TEXT)
// `appendOnly` tables have no update/delete path in the store.

export const SCHEMA = {
  users: {
    email: 'text', password_hash: 'text', role: 'text', name: 'text',
    student_id: 'text', company_id: 'text', is_demo: 'bool',
  },
  students: {
    full_name: 'text', email: 'text', zalo: 'text', school: 'text', major: 'text', year: 'text',
    areas: 'json',            // mảng muốn thử (≤ 2)
    skills: 'json',           // mảng/kỹ năng có thể làm (dùng để review vai trò)
    needs_advice: 'bool',     // "Chưa rõ, cần tư vấn"
    available_from: 'text',   // YYYY-MM-DD
    hours_per_week: 'int',
    hours_confirmed: 'bool',  // false when imported from an old hour band
    checkin_slots: 'json',    // e.g. ["T4-toi","T7-sang"]
    mode: 'text',
    experience: 'text', evidence_url: 'text', challenges: 'text',
    source: 'text', schedule_updated_at: 'text', merged_into: 'text', is_sample: 'bool',
  },
  companies: { name: 'text', contact_name: 'text', contact_email: 'text', contact_phone: 'text', is_sample: 'bool' },
  requests: {
    company_id: 'text', area: 'text', description: 'text',
    desired_output: 'text', available_inputs: 'text', hard_deadline: 'text', onsite_required: 'bool',
    start_date: 'text', duration: 'text', budget_range: 'text', hiring_after: 'text',
    status: 'text', clarify_note: 'text', flags: 'json', source: 'text', is_sample: 'bool',
  },
  tasks: {
    request_id: 'text', title: 'text', area: 'text', objective: 'text', deliverables: 'text',
    inputs: 'text', acceptance: 'text', review_milestones: 'text', approver: 'text',
    start_date: 'text', duration_weeks: 'int', mode: 'text', location: 'text', checkin_slot: 'text',
    apply_deadline: 'text', sme_budget: 'text', compensation: 'text', compensation_confirmed: 'bool',
    dates_confirmed: 'bool', status: 'text', sme_confirmed_at: 'text', is_sample: 'bool',
  },
  roles: {
    task_id: 'text', name: 'text', area: 'text', deliverable: 'text', min_skills: 'json',
    hours_per_week: 'int', slots: 'int', mini_task: 'text', is_open: 'bool', sort: 'int',
  },
  applications: {
    task_id: 'text', role_id: 'text', student_id: 'text', origin: 'text',
    motivation: 'text', evidence_url: 'text', mini_task_answer: 'text',
    confirm_schedule: 'bool', confirm_hours: 'bool', confirm_checkin: 'bool', confirm_compensation: 'bool',
    status: 'text', duplicate_of: 'text',
  },
  reviews: {
    application_id: 'text', reviewer: 'text', c_output: 'bool', c_start: 'bool', c_quality: 'bool',
    result: 'text', reason: 'text',
  },
  invitations: { role_id: 'text', task_id: 'text', student_id: 'text', invited_by: 'text', status: 'text', note: 'text' },
  teams: { task_id: 'text', status: 'text', sme_confirm: 'text', sme_confirmed_at: 'text', note: 'text' },
  team_members: {
    team_id: 'text', role_id: 'text', application_id: 'text', student_id: 'text',
    kind: 'text',             // chinh | du-phong
    confirm: 'text',          // chua | dong-y | tu-choi
    confirmed_at: 'text',
  },
  events: { actor: 'text', entity: 'text', entity_id: 'text', action: 'text', detail: 'text' },
  counters: { value: 'int' },
};

export const APPEND_ONLY = new Set(['reviews', 'events']);

// Prefix for human-readable ids
export const ID_PREFIX = {
  users: 'U-', students: 'SV-', companies: 'CTY-', requests: 'REQ-', tasks: 'BW-T', roles: 'VT-',
  applications: 'DON-', reviews: 'RV-', invitations: 'MOI-', teams: 'DOI-', team_members: 'TM-', events: 'EV-',
};
export const ID_PAD = { tasks: 3, students: 4, applications: 4, events: 6 };
