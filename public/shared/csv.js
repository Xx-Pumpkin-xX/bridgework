// CSV parsing + Google Forms column mapping for import (spec §1 "Tiếp nhận đăng ký").

import { AREAS, YEARS } from './constants.js';

/** RFC 4180-ish parser: quotes, escaped quotes, CRLF, embedded newlines. */
export function parseCsv(text) {
  if (typeof text !== 'string') return [];
  text = text.replace(/^﻿/, '');
  const rows = []; let row = []; let field = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(x => x.trim() !== '')) rows.push(row);
      row = [];
    } else field += c;
  }
  row.push(field);
  if (row.some(x => x.trim() !== '')) rows.push(row);
  return rows;
}

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim();

// header keyword → field. First match wins; order matters (more specific first).
export const WAITLIST_HEADERS = [
  [['ho ten', 'ho va ten', 'full name', 'name'], 'full_name'],
  [['email'], 'email'],
  [['zalo', 'so dien thoai', 'sdt', 'phone'], 'zalo'],
  [['truong', 'school', 'university'], 'school'],
  [['nganh', 'major'], 'major'],
  [['nam hoc', 'nam thu', 'year'], 'year'],
  [['ky nang', 'skill'], 'skills'],
  [['mang', 'linh vuc', 'quan tam', 'area'], 'areas'],
  [['check-in', 'checkin', 'khung gio'], 'checkin_text'],
  [['gio ranh', 'so gio', 'hours', 'gio/tuan'], 'hours_text'],
  [['bat dau', 'start'], 'available_from'],
  [['online', 'offline', 'hinh thuc'], 'mode_text'],
  [['kinh nghiem', 'san pham', 'experience', 'portfolio'], 'experience'],
  [['kho khan', 'challenge'], 'challenges'],
  [['dau thoi gian', 'timestamp'], 'submitted_at'],
];
export const SME_HEADERS = [
  [['ten cong ty', 'cong ty', 'doanh nghiep', 'company'], 'company_name'],
  [['nguoi lien he', 'dau moi', 'contact name'], 'contact_name'],
  [['email'], 'contact_email'],
  [['so dien thoai', 'sdt', 'phone', 'zalo'], 'contact_phone'],
  [['nhom dau viec', 'dau viec', 'linh vuc', 'mang'], 'area'],
  [['mo ta', 'nhu cau', 'description'], 'description'],
  [['ngay bat dau', 'start'], 'start_date'],
  [['thoi luong', 'duration'], 'duration_text'],
  [['ngan sach', 'budget'], 'budget_range'],
  [['tuyen', 'hiring'], 'hiring_text'],
  [['dau thoi gian', 'timestamp'], 'submitted_at'],
];

export function mapHeaders(headers, table) {
  const used = new Set();
  return headers.map(h => {
    const n = norm(h);
    for (const [keys, field] of table) {
      if (used.has(field)) continue;
      if (keys.some(k => n.includes(k))) { used.add(field); return field; }
    }
    return null;
  });
}

/** Map free-text area answers ("Marketing & Content, Data...") to area ids. */
export function parseAreas(text) {
  const n = norm(text);
  const hits = [];
  for (const a of AREAS) {
    const key = norm(a.label).split(/[&/]/)[0].trim();
    if (key && n.includes(key) && !hits.includes(a.id)) hits.push(a.id);
  }
  if (n.includes('content') && !hits.includes('marketing')) hits.push('marketing');
  if ((n.includes('ux') || n.includes('tech')) && !hits.includes('product')) hits.push('product');
  return hits;
}

/** Old hour bands overlap at 8 (e.g. "5-8 giờ", "8-12 giờ"): take the lower bound and flag it. */
export function parseHours(text) {
  const nums = String(text || '').match(/\d+/g);
  if (!nums) return { hours: null, confirmed: false };
  return { hours: Number(nums[0]), confirmed: nums.length === 1 && !/[-–~]|tren|duoi|>|</.test(norm(text)) };
}

export function parseYear(text) {
  const n = norm(text);
  const m = n.match(/(\d)/);
  if (n.includes('tot nghiep')) return 'Mới tốt nghiệp';
  if (m) { const k = Number(m[1]); return k >= 5 ? 'Năm 5+' : YEARS[k - 1] || ''; }
  return '';
}

export function parseDate(text) {
  const s = String(text || '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return '';
}

export function parseMode(text) {
  const n = norm(text);
  if (n.includes('ket hop') || n.includes('hybrid') || (n.includes('online') && n.includes('offline'))) return 'hybrid';
  if (n.includes('offline') || n.includes('tai cho')) return 'offline';
  if (n.includes('online')) return 'online';
  return '';
}

export function parseDuration(text) {
  const n = norm(text);
  if (n.includes('tren') || n.includes('>')) return 'gt4w';
  const m = n.match(/(\d+)/);
  if (m) { const w = Number(m[1]); if (w <= 2) return '2w'; if (w === 3) return '3w'; if (w === 4) return '4w'; return 'gt4w'; }
  return 'unsure';
}
