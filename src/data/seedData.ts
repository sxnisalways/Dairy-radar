import type { AIPreferenceRule, AlertItem, WatchlistRule } from '../types/radar';
import { CENTRAL_SHEET_URL } from '../types/radar';

/**
 * Seeded editorial sample items for categories not yet populated by Track B (Google Sheets).
 * Clearly marked with origin: 'seed' so users can distinguish live AGY Resets API items from local samples.
 */
export const SEED_ALERTS: AlertItem[] = [
  {
    Alert_ID: 'seed-gold-001',
    Timestamp_ICT: '2026-12-28 23:30 ICT',
    ISO_Timestamp: '2026-12-28T16:30:00Z',
    Category: 'gold',
    Urgency: 'urgent',
    Title: 'จับตาสัปดาห์ข่าวแดง XAU/USD: โซนสภาพคล่องสิ้นปีและความผันผวนช่วงตลาดนิวยอร์กเปิด',
    Summary:
      'ตัวอย่างการ์ดข่าวหมวดทองคำ & ข่าวแดง สำหรับทดสอบระบบกรองและปักหมุด เมื่อเชื่อมต่อ Google Sheets (Alerts_Feed) แล้ว Gemini Scheduled Action จะดึงข่าวเศรษฐกิจจริงและตัวเลข CPI/NFP เข้ามาแทนที่อัตโนมัติ',
    Tags: 'Gold, XAUUSD, Red Folder, Macro',
    Source_Name: 'Editorial Sample · รอเชื่อม Sheets',
    Source_URL: CENTRAL_SHEET_URL,
    AI_Reason: 'ตรงกับหมวดทองคำ & ข่าวแดงที่คุณตั้งไว้ เพื่อเตรียมความพร้อมก่อนข่าวสหรัฐฯ ช่วงหัวค่ำตามเวลาไทย (ICT)',
    Status: 'unread',
    Pinned: false,
    Feedback: '',
    origin: 'seed',
  },
  {
    Alert_ID: 'seed-sci-001',
    Timestamp_ICT: '2026-12-28 19:15 ICT',
    ISO_Timestamp: '2026-12-28T12:15:00Z',
    Category: 'science',
    Urgency: 'high',
    Title: 'ไอเดียคลิปวิทย์ 60 วินาที: ทำไมฟองอากาศในน้ำร้อนถึงเงียบลงก่อนเดือดจัด?',
    Summary:
      'ตัวอย่างไอเดียคลิปวิทยาศาสตร์สั้น พร้อมโครงสร้าง Hook → ทดลองให้ดูในครัว → อธิบายการควบแน่นของฟองไอน้ำ (Cavitation collapse) เหมาะสำหรับทำคลิปสั้นแนวตั้งบน iPad',
    Tags: 'Science Clip, Physics, Short-form, Hook',
    Source_Name: 'Editorial Sample · รอเชื่อม Sheets',
    Source_URL: CENTRAL_SHEET_URL,
    AI_Reason: 'คัดเลือกเพราะอธิบายด้วยภาพเข้าใจง่ายภายใน 1 นาที และไม่ต้องใช้อุปกรณ์ห้องแล็บซับซ้อน',
    Status: 'unread',
    Pinned: false,
    Feedback: '',
    origin: 'seed',
  },
  {
    Alert_ID: 'seed-gen-001',
    Timestamp_ICT: '2026-12-28 10:00 ICT',
    ISO_Timestamp: '2026-12-28T03:00:00Z',
    Category: 'general',
    Urgency: 'normal',
    Title: 'ยินดีต้อนรับสู่ The Daily Radar — ระบบติดตามข่าวแบบ Warm Editorial Paper',
    Summary:
      'ข่าวหมวด Antigravity & AI ดึงข้อมูลจริงแบบเรียลไทม์จาก AGY Resets Public API ทุก 5 นาที ส่วนหมวดทองคำ, ไอเดียคลิปวิทย์ และทั่วไป พร้อมซิงก์ 2 ทางกับ Google Sheets ทันทีที่คุณวาง Web App URL ในแท็บ "แจ้งเตือน"',
    Tags: 'Guide, PWA, iPad, Setup',
    Source_Name: 'The Daily Radar Editorial',
    Source_URL: 'https://agyresets.com/',
    AI_Reason: 'คู่มือเริ่มต้นสำหรับใช้งานทั้งบน iPad และคอมพิวเตอร์ พร้อมรองรับการเพิ่มลงหน้าจอโฮม (Add to Home Screen)',
    Status: 'read',
    Pinned: true,
    Feedback: 'like',
    origin: 'seed',
  },
];

export const SEED_PREFERENCES: AIPreferenceRule[] = [
  {
    Rule_ID: 'pref-seed-001',
    Category: 'antigravity',
    Rule_Type: 'boost',
    Rule_Text: 'เน้นแจ้งเตือนทันทีเมื่อมีประกาศรีเซ็ตโควต้า Antigravity สำหรับผู้ใช้ทุกคนหรือโมเดล Gemini',
    Active: true,
    Source: 'gemini_seed',
    Updated_At: '2026-12-29 00:00 ICT',
  },
  {
    Rule_ID: 'pref-seed-002',
    Category: 'gold',
    Rule_Type: 'boost',
    Rule_Text: 'สรุปเฉพาะข่าวแดงสหรัฐฯ ที่มีผลต่อราคาทองคำ XAU/USD (CPI, NFP, FOMC, PCE)',
    Active: true,
    Source: 'gemini_seed',
    Updated_At: '2026-12-29 00:00 ICT',
  },
  {
    Rule_ID: 'pref-seed-003',
    Category: 'all',
    Rule_Type: 'mute',
    Rule_Text: 'ลดข่าวประชาสัมพันธ์ซ้ำหรือบทความโฆษณาที่ไม่มีแหล่งอ้างอิงปฐมภูมิ',
    Active: true,
    Source: 'gemini_seed',
    Updated_At: '2026-12-29 00:00 ICT',
  },
];

export const SEED_WATCHLIST: WatchlistRule[] = [
  {
    Watch_ID: 'watch-seed-001',
    Title: 'Antigravity Quota Resets (All Users)',
    Category: 'antigravity',
    Priority: 'urgent',
    Filter_Criteria: 'reset, quota, gemini, neon, helium',
    Active: true,
    Schedule_Mode: 'realtime_5m',
  },
  {
    Watch_ID: 'watch-seed-002',
    Title: 'ข่าวแดงทองคำ XAU/USD',
    Category: 'gold',
    Priority: 'urgent',
    Filter_Criteria: 'FOMC, CPI, NFP, PCE, Powell, XAU',
    Active: true,
    Schedule_Mode: 'scheduled_daily',
  },
  {
    Watch_ID: 'watch-seed-003',
    Title: 'ไอเดียคลิปวิทย์ทดลองใกล้ตัว',
    Category: 'science',
    Priority: 'normal',
    Filter_Criteria: 'physics, everyday experiment, visual science',
    Active: true,
    Schedule_Mode: 'scheduled_weekly',
  },
];
