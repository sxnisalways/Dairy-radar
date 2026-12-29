import type {
  AIPreferenceRule,
  AlertCategory,
  AlertItem,
  CategoryKey,
  FeedbackValue,
  ProjectCategory,
  ProjectItem,
  ProjectStatus,
  RuleType,
  SheetSyncPayload,
  UrgencyLevel,
  WatchlistRule,
} from '../types/radar';
import { formatBangkokSheetStamp, parseAnyTimestampToIso } from '../utils/datetime';

function asBool(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const normalized = val.trim().toLowerCase();
    return normalized === 'true' || normalized === 'yes' || normalized === '1' || normalized === 'checked';
  }
  return Boolean(val);
}

function normalizeAlertCategory(val: unknown): AlertCategory {
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'antigravity' || s.includes('agy') || s.includes('ai')) return 'antigravity';
  if (s === 'gold' || s.includes('ทอง') || s.includes('ข่าวแดง')) return 'gold';
  if (s === 'science' || s.includes('วิทย์') || s.includes('คลิป')) return 'science';
  return 'general';
}

function normalizeCategoryKey(val: unknown): CategoryKey {
  const s = String(val ?? '').trim().toLowerCase();
  if (!s || s === 'all' || s === 'ทั้งหมด') return 'all';
  return normalizeAlertCategory(s);
}

function normalizeUrgency(val: unknown): UrgencyLevel {
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'urgent' || s === 'breaking' || s === 'ด่วน') return 'urgent';
  if (s === 'high' || s === 'สูง') return 'high';
  return 'normal';
}

function normalizeFeedback(val: unknown): FeedbackValue {
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'like' || s === 'boost' || s === 'up') return 'like';
  if (s === 'dislike' || s === 'mute' || s === 'down') return 'dislike';
  return '';
}

function normalizeRuleType(val: unknown): RuleType {
  const s = String(val ?? '').trim().toLowerCase();
  return s === 'mute' || s === 'dislike' || s === 'ลด' ? 'mute' : 'boost';
}

export function isValidAppsScriptUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && parsed.hostname.endsWith('google.com');
  } catch {
    return false;
  }
}

export function mapSheetAlertRow(row: Record<string, unknown>): AlertItem {
  const timestampRaw = String(row.Timestamp_ICT ?? '');
  const iso = parseAnyTimestampToIso(timestampRaw);
  const rawStatus = String(row.Status ?? 'unread').trim().toLowerCase();

  return {
    Alert_ID: String(row.Alert_ID ?? `sheet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
    Timestamp_ICT: timestampRaw || formatBangkokSheetStamp(iso),
    ISO_Timestamp: iso,
    Category: normalizeAlertCategory(row.Category),
    Urgency: normalizeUrgency(row.Urgency),
    Title: String(row.Title ?? 'ไม่มีหัวข้อข่าว'),
    Summary: String(row.Summary ?? ''),
    Tags: String(row.Tags ?? ''),
    Source_Name: String(row.Source_Name ?? 'Google Sheets'),
    Source_URL: String(row.Source_URL ?? ''),
    AI_Reason: String(row.AI_Reason ?? 'ดึงข้อมูลจากแผ่นงาน Alerts_Feed'),
    Status: rawStatus === 'read' ? 'read' : 'unread',
    Pinned: asBool(row.Pinned),
    Feedback: normalizeFeedback(row.Feedback),
    origin: 'google_sheet',
  };
}

export function mapSheetPreferenceRow(row: Record<string, unknown>): AIPreferenceRule {
  return {
    Rule_ID: String(row.Rule_ID ?? `pref-${Date.now()}`),
    Category: normalizeCategoryKey(row.Category),
    Rule_Type: normalizeRuleType(row.Rule_Type),
    Rule_Text: String(row.Rule_Text ?? ''),
    Active: row.Active === undefined ? true : asBool(row.Active),
    Source: String(row.Source ?? 'google_sheet'),
    Updated_At: String(row.Updated_At ?? formatBangkokSheetStamp()),
  };
}

export function mapSheetWatchlistRow(row: Record<string, unknown>): WatchlistRule {
  return {
    Watch_ID: String(row.Watch_ID ?? `watch-${Date.now()}`),
    Title: String(row.Title ?? 'กฎแจ้งเตือน'),
    Category: normalizeAlertCategory(row.Category),
    Priority: normalizeUrgency(row.Priority),
    Filter_Criteria: String(row.Filter_Criteria ?? ''),
    Active: row.Active === undefined ? true : asBool(row.Active),
    Schedule_Mode: String(row.Schedule_Mode ?? 'realtime'),
  };
}

function normalizeProjectCategory(val: unknown): ProjectCategory {
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'game' || s.includes('roblox') || s.includes('เกม')) return 'game';
  if (s === 'content' || s.includes('youtube') || s.includes('คลิป')) return 'content';
  if (s === 'trading' || s.includes('trade') || s.includes('ทอง') || s.includes('hfm')) return 'trading';
  if (s === 'iot' || s.includes('hardware') || s.includes('zepp') || s.includes('watch')) return 'iot';
  return 'web';
}

function normalizeProjectStatus(val: unknown): ProjectStatus {
  const s = String(val ?? '').trim().toLowerCase().replace(/\s+/g, '_');
  if (s === 'in_progress' || s === 'active' || s === 'wip' || s.includes('กำลัง')) return 'in_progress';
  if (s === 'complete' || s === 'completed' || s === 'done' || s.includes('เสร็จ')) return 'complete';
  if (s === 'planned' || s === 'plan' || s.includes('แผน')) return 'planned';
  if (s === 'paused' || s === 'hold' || s.includes('พัก')) return 'paused';
  return 'live';
}

export function mapSheetProjectRow(row: Record<string, unknown>): ProjectItem {
  return {
    Project_ID: String(row.Project_ID ?? `proj-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`),
    Name: String(row.Name ?? 'โปรเจคใหม่'),
    Category: normalizeProjectCategory(row.Category),
    Status: normalizeProjectStatus(row.Status),
    Summary: String(row.Summary ?? ''),
    Latest_Task: String(row.Latest_Task ?? ''),
    Commit_SHA: String(row.Commit_SHA ?? ''),
    Live_URL: String(row.Live_URL ?? '').trim(),
    Repo_URL: String(row.Repo_URL ?? '').trim(),
    Relay_URL: String(row.Relay_URL ?? '').trim(),
    Updated_At: String(row.Updated_At ?? formatBangkokSheetStamp()),
  };
}

export interface ParsedSheetData {
  alerts: AlertItem[];
  preferences: AIPreferenceRule[];
  watchlist: WatchlistRule[];
  projects: ProjectItem[];
  updatedAt: string;
}

export async function fetchFromAppsScript(
  webAppUrl: string,
  signal?: AbortSignal
): Promise<ParsedSheetData> {
  const url = webAppUrl.trim();
  if (!isValidAppsScriptUrl(url)) {
    throw new Error('URL ของ Google Apps Script ไม่ถูกต้อง (ต้องขึ้นต้นด้วย https:// และเป็นโดเมน google.com)');
  }

  const sep = url.includes('?') ? '&' : '?';
  const res = await fetch(`${url}${sep}action=read&ts=${Date.now()}`, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!res.ok) {
    throw new Error(`เชื่อมต่อ Google Apps Script ไม่สำเร็จ (HTTP ${res.status})`);
  }

  const payload = (await res.json()) as SheetSyncPayload;
  if (!payload || typeof payload !== 'object') {
    throw new Error('ข้อมูลที่ตอบกลับไม่ใช่ JSON ที่ถูกต้อง');
  }

  return {
    alerts: Array.isArray(payload.Alerts_Feed) ? payload.Alerts_Feed.map(mapSheetAlertRow) : [],
    preferences: Array.isArray(payload.AI_Preferences)
      ? payload.AI_Preferences.map(mapSheetPreferenceRow)
      : [],
    watchlist: Array.isArray(payload.Watchlist_Rules)
      ? payload.Watchlist_Rules.map(mapSheetWatchlistRow)
      : [],
    projects: Array.isArray(payload.Projects_Index)
      ? payload.Projects_Index.map(mapSheetProjectRow)
      : [],
    updatedAt: payload.updated_at || new Date().toISOString(),
  };
}

export type SheetMutationAction =
  | { action: 'toggle_read'; Alert_ID: string; Status: 'read' | 'unread' }
  | { action: 'mark_all_read'; Alert_IDs: string[] }
  | { action: 'toggle_pin'; Alert_ID: string; Pinned: boolean }
  | { action: 'set_feedback'; Alert_ID: string; Feedback: FeedbackValue }
  | { action: 'upsert_preference'; rule: AIPreferenceRule }
  | { action: 'delete_preference'; Rule_ID: string }
  | { action: 'upsert_watchlist'; rule: WatchlistRule }
  | { action: 'delete_watchlist'; Watch_ID: string }
  | { action: 'upsert_project'; project: ProjectItem }
  | { action: 'delete_project'; Project_ID: string };

/**
 * Posts transactional mutations to Google Apps Script Web App.
 * Uses text/plain;charset=utf-8 to avoid browser CORS preflight failures on GAS.
 */
export async function postToAppsScript(
  webAppUrl: string,
  payload: SheetMutationAction
): Promise<{ ok: boolean; error?: string }> {
  const url = webAppUrl.trim();
  if (!isValidAppsScriptUrl(url)) {
    return { ok: false };
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

/**
 * Merges live AGY Resets events with Google Sheets / seed alerts, deduplicating by Alert_ID.
 * Sheet records preserve user states (read, pinned, feedback) when matching Alert_ID exists.
 */
export function mergeAlertsDeduplicated(
  liveAgyAlerts: AlertItem[],
  secondaryAlerts: AlertItem[]
): AlertItem[] {
  const map = new Map<string, AlertItem>();

  // Add secondary alerts first (Google Sheets / seed)
  for (const item of secondaryAlerts) {
    map.set(item.Alert_ID, item);
  }

  // Merge live AGY alerts, keeping Sheet state flags if already tracked in Sheet
  for (const live of liveAgyAlerts) {
    const existing = map.get(live.Alert_ID);
    if (existing) {
      map.set(live.Alert_ID, {
        ...live,
        Status: existing.Status,
        Pinned: existing.Pinned,
        Feedback: existing.Feedback,
        origin: 'agy_live',
      });
    } else {
      map.set(live.Alert_ID, live);
    }
  }

  return [...map.values()].sort(
    (a, b) => Date.parse(b.ISO_Timestamp) - Date.parse(a.ISO_Timestamp)
  );
}
