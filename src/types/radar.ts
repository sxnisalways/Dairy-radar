export type CategoryKey = 'all' | 'antigravity' | 'gold' | 'science' | 'general';

export type AlertCategory = Exclude<CategoryKey, 'all'>;

export type StatusFilter = 'all' | 'unread' | 'urgent' | 'pinned';

export type UrgencyLevel = 'urgent' | 'high' | 'normal';

export type AlertStatus = 'unread' | 'read';

export type FeedbackValue = '' | 'like' | 'dislike';

export type PrimaryTab = 'feed' | 'preferences' | 'settings' | 'projects';

export type RuleType = 'boost' | 'mute';

export type AlertOrigin = 'agy_live' | 'google_sheet' | 'seed';

export interface AlertItem {
  Alert_ID: string;
  Timestamp_ICT: string;
  ISO_Timestamp: string;
  Category: AlertCategory;
  Urgency: UrgencyLevel;
  Title: string;
  Summary: string;
  Tags: string;
  Source_Name: string;
  Source_URL: string;
  AI_Reason: string;
  Status: AlertStatus;
  Pinned: boolean;
  Feedback: FeedbackValue;
  origin: AlertOrigin;
  rawAuthor?: string;
  rawTrigger?: string;
  rawModels?: string[];
  rawPlans?: string[];
  echoCount?: number;
}

export interface AIPreferenceRule {
  Rule_ID: string;
  Category: CategoryKey;
  Rule_Type: RuleType;
  Rule_Text: string;
  Active: boolean;
  Source: string;
  Updated_At: string;
}

export interface WatchlistRule {
  Watch_ID: string;
  Title: string;
  Category: AlertCategory;
  Priority: UrgencyLevel;
  Filter_Criteria: string;
  Active: boolean;
  Schedule_Mode: string;
}

export interface AgySourceRef {
  id?: string;
  author?: string;
  url?: string;
  posted_at?: string;
  role?: string;
  type?: string;
}

export interface AgyResetEvent {
  id: string;
  announced_at: string;
  kind?: string;
  models?: string[];
  plans?: string[];
  trigger?: string;
  limit_change?: string | null;
  note?: string | null;
  text: string;
  source?: AgySourceRef;
  sources?: AgySourceRef[];
}

export interface AgyStatusResponse {
  data: {
    latest_reset: AgyResetEvent | null;
    scheduled_reset: AgyResetEvent | null;
    active_watch: Record<string, unknown> | null;
    stats: {
      total: number;
      last_reset_at: string | null;
      days_since_last: number | null;
      avg_interval_days: number | null;
      median_interval_days: number | null;
      longest_gap_days: number | null;
      median_pickup_minutes: number | null;
      pickup_count: number | null;
    };
    checks: {
      last_checked_at: string | null;
      delayed: boolean;
    };
  };
  meta: {
    api_version: string;
    generated_at: string;
    attribution: string;
  };
}

export interface AgyResetsResponse {
  data: AgyResetEvent[];
  pagination?: {
    has_more: boolean;
    next_cursor?: string;
  };
  meta: {
    api_version: string;
    generated_at: string;
    attribution: string;
  };
}

export interface SheetSyncPayload {
  Alerts_Feed?: Record<string, unknown>[];
  AI_Preferences?: Record<string, unknown>[];
  Watchlist_Rules?: Record<string, unknown>[];
  Projects_Index?: Record<string, unknown>[];
  updated_at?: string;
  spreadsheet_id?: string;
  status?: string;
}

export type SyncHealth = 'idle' | 'syncing' | 'live' | 'fallback' | 'error';

export const CATEGORY_META: Record<CategoryKey, { label: string; shortLabel: string }> = {
  all: { label: 'ทั้งหมด', shortLabel: 'ทั้งหมด' },
  antigravity: { label: 'Antigravity & AI', shortLabel: 'AGY & AI' },
  gold: { label: 'ทองคำ & ข่าวแดง', shortLabel: 'ทองคำ' },
  science: { label: 'ไอเดียคลิปวิทย์', shortLabel: 'คลิปวิทย์' },
  general: { label: 'ทั่วไป', shortLabel: 'ทั่วไป' },
};

export const CATEGORY_ORDER: CategoryKey[] = ['all', 'antigravity', 'gold', 'science', 'general'];

export const ALERT_CATEGORIES: AlertCategory[] = ['antigravity', 'gold', 'science', 'general'];

export const CENTRAL_SHEET_ID = '1oRmZUihmCq7r2CjSvextJ4h8ZDEB1MbEJTtps0QnmFY';
export const CENTRAL_SHEET_URL = `https://docs.google.com/spreadsheets/d/${CENTRAL_SHEET_ID}/edit`;

export type DiscordChannelGroup = 'radar' | 'system' | 'projects';

export type DiscordChannelKey =
  | 'urgent'
  | 'antigravity'
  | 'gold'
  | 'science'
  | 'general'
  | 'deploys'
  | 'logs'
  | 'proj_web'
  | 'proj_game'
  | 'proj_trading'
  | 'proj_content'
  | 'proj_iot';

export type DiscordWebhooks = Record<DiscordChannelKey, string>;

export interface DiscordChannelStatus {
  key: DiscordChannelKey;
  group?: DiscordChannelGroup;
  id: string;
  name: string;
  created?: boolean;
  webhookReused?: boolean;
}

export const DEFAULT_DISCORD_SERVER_ID = '1587346254889877557';
export const DEFAULT_DISCORD_APP_ID = '1587347616641982497';

export const EMPTY_DISCORD_WEBHOOKS: DiscordWebhooks = {
  urgent: '',
  antigravity: '',
  gold: '',
  science: '',
  general: '',
  deploys: '',
  logs: '',
  proj_web: '',
  proj_game: '',
  proj_trading: '',
  proj_content: '',
  proj_iot: '',
};

export const DISCORD_RADAR_CHANNEL_KEYS: DiscordChannelKey[] = [
  'urgent',
  'antigravity',
  'gold',
  'science',
  'general',
];

export const DISCORD_SYSTEM_CHANNEL_KEYS: DiscordChannelKey[] = [
  'deploys',
  'logs',
];

export const DISCORD_PROJECTS_CHANNEL_KEYS: DiscordChannelKey[] = [
  'proj_web',
  'proj_game',
  'proj_trading',
  'proj_content',
  'proj_iot',
];

export const DISCORD_CHANNEL_ORDER: DiscordChannelKey[] = [
  ...DISCORD_RADAR_CHANNEL_KEYS,
  ...DISCORD_SYSTEM_CHANNEL_KEYS,
  ...DISCORD_PROJECTS_CHANNEL_KEYS,
];

export const DISCORD_GROUP_META: Record<
  DiscordChannelGroup,
  { title: string; subtitle: string; keys: DiscordChannelKey[] }
> = {
  radar: {
    title: '📡 THE DAILY RADAR',
    subtitle: '5 ห้องข่าวสารและการแจ้งเตือนส่วนตัว',
    keys: DISCORD_RADAR_CHANNEL_KEYS,
  },
  system: {
    title: '🛠️ SYSTEM & DEPLOYS',
    subtitle: '2 ห้องสำหรับแจ้งเตือน Deploy และ Error Log รวมทุกเว็บแอป',
    keys: DISCORD_SYSTEM_CHANNEL_KEYS,
  },
  projects: {
    title: '📁 PROJECTS HUB',
    subtitle: '5 ห้องสารบัญการ์ดโปรเจคแยกตามหมวดหมู่ (รวม 16 โปรเจค)',
    keys: DISCORD_PROJECTS_CHANNEL_KEYS,
  },
};

export const DISCORD_CHANNEL_META: Record<
  DiscordChannelKey,
  { group: DiscordChannelGroup; roomName: string; label: string; description: string }
> = {
  urgent: {
    group: 'radar',
    roomName: '#🚨-breaking-urgent',
    label: 'ข่าวด่วน & รีเซ็ตโควต้า',
    description: 'แจ้งเตือนด่วนพิเศษ: รีเซ็ตโควต้า Antigravity & ข่าวแดงสำคัญ',
  },
  antigravity: {
    group: 'radar',
    roomName: '#🤖-antigravity-ai',
    label: 'Antigravity & AI',
    description: 'อัปเดตโมเดล ฟีเจอร์ใหม่ และประกาศจากทีม Google Antigravity & AI',
  },
  gold: {
    group: 'radar',
    roomName: '#🪙-gold-red-news',
    label: 'ทองคำ & ข่าวแดง',
    description: 'ข่าวแดงเศรษฐกิจสหรัฐฯ (FOMC, CPI, NFP) และทิศทางทองคำ XAUUSD',
  },
  science: {
    group: 'radar',
    roomName: '#🧪-science-ideas',
    label: 'ไอเดียคลิปวิทย์',
    description: 'ข่าววิทยาศาสตร์แปลกใหม่ ปรากฏการณ์ดาราศาสตร์ และไอเดียคลิป Ineedafatcat',
  },
  general: {
    group: 'radar',
    roomName: '#📰-general-radar',
    label: 'ข่าวทั่วไป',
    description: 'ข่าวสารทั่วไปและการแจ้งเตือนอื่นๆ จาก The Daily Radar',
  },
  deploys: {
    group: 'system',
    roomName: '#🚀-vercel-deploys',
    label: 'GitHub & Vercel Deploys',
    description: 'แจ้งเตือน GitHub Push & Vercel Production Deploy อัตโนมัติ',
  },
  logs: {
    group: 'system',
    roomName: '#🪵-system-logs',
    label: 'System Logs & Errors',
    description: 'แจ้งเตือน Error, API ล่ม และสถานะระบบของเว็บแอปทุกตัว',
  },
  proj_web: {
    group: 'projects',
    roomName: '#🌐-web-apps',
    label: 'Web/PWA & 3D Studio',
    description: 'รวมการ์ดโปรเจคหมวด Web/PWA & 3D Studio (8 โปรเจค)',
  },
  proj_game: {
    group: 'projects',
    roomName: '#🎮-games-roblox',
    label: 'Roblox & Games',
    description: 'รวมการ์ดโปรเจคหมวด Roblox & Games (3 โปรเจค)',
  },
  proj_trading: {
    group: 'projects',
    roomName: '#🪙-trading-bot',
    label: 'Trading & Risk Guard',
    description: 'รวมการ์ดโปรเจคหมวด Trading & Risk Guard (2 โปรเจค)',
  },
  proj_content: {
    group: 'projects',
    roomName: '#🎬-content-radar',
    label: 'YouTube & Content Radar',
    description: 'รวมการ์ดโปรเจคหมวด YouTube & Content Radar (1 โปรเจค)',
  },
  proj_iot: {
    group: 'projects',
    roomName: '#⌚-iot-music',
    label: 'Smartwatch & AI Music',
    description: 'รวมการ์ดโปรเจคหมวด Smartwatch & AI Music Hardware (2 โปรเจค)',
  },
};

export type ProjectCategory = 'web' | 'game' | 'content' | 'trading' | 'iot';

export type ProjectStatus = 'live' | 'in_progress' | 'complete' | 'planned' | 'paused';

export interface ProjectItem {
  Project_ID: string;
  Name: string;
  Category: ProjectCategory;
  Status: ProjectStatus;
  Summary: string;
  Latest_Task: string;
  Commit_SHA: string;
  Live_URL: string;
  Repo_URL: string;
  Relay_URL: string;
  Updated_At: string;
}

export const PROJECT_CATEGORY_ORDER: ProjectCategory[] = [
  'web',
  'game',
  'content',
  'trading',
  'iot',
];

export const PROJECT_CATEGORY_META: Record<
  ProjectCategory,
  { label: string; shortLabel: string }
> = {
  web: { label: 'Web/PWA', shortLabel: 'Web/PWA' },
  game: { label: 'Game/Roblox', shortLabel: 'Game/Roblox' },
  content: { label: 'Content', shortLabel: 'Content' },
  trading: { label: 'Trading', shortLabel: 'Trading' },
  iot: { label: 'IoT/Hardware', shortLabel: 'IoT/Hardware' },
};

export const PROJECT_STATUS_ORDER: ProjectStatus[] = [
  'live',
  'in_progress',
  'complete',
  'planned',
  'paused',
];

export const PROJECT_STATUS_META: Record<
  ProjectStatus,
  { label: string; badgeLabel: string }
> = {
  live: { label: 'ใช้งานจริง (LIVE)', badgeLabel: 'LIVE' },
  in_progress: { label: 'กำลังพัฒนา (IN PROGRESS)', badgeLabel: 'IN PROGRESS' },
  complete: { label: 'เสร็จสมบูรณ์ (COMPLETE)', badgeLabel: 'COMPLETE' },
  planned: { label: 'วางแผนไว้ (PLANNED)', badgeLabel: 'PLANNED' },
  paused: { label: 'พักชั่วคราว (PAUSED)', badgeLabel: 'PAUSED' },
};

