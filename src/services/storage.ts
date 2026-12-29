import {
  DEFAULT_DISCORD_SERVER_ID,
  EMPTY_DISCORD_WEBHOOKS,
  type AIPreferenceRule,
  type AlertItem,
  type DiscordWebhooks,
  type ProjectItem,
  type WatchlistRule,
} from '../types/radar';

const KEYS = {
  appsScriptUrl: 'daily_radar_apps_script_url_v1',
  readIds: 'daily_radar_read_ids_v1',
  pinnedIds: 'daily_radar_pinned_ids_v1',
  feedbackMap: 'daily_radar_feedback_map_v1',
  cachedAlerts: 'daily_radar_cached_alerts_v1',
  preferences: 'daily_radar_ai_preferences_v1',
  watchlist: 'daily_radar_watchlist_rules_v1',
  projects: 'daily_radar_projects_index_v1',
  lastSyncAt: 'daily_radar_last_sync_at_v1',
  discordServerId: 'daily_radar_discord_server_id_v1',
  discordWebhooks: 'daily_radar_discord_webhooks_v1',
  discordNotifiedIds: 'daily_radar_discord_notified_ids_v1',
} as const;

export interface LocalAlertOverrides {
  readIds: Set<string>;
  pinnedIds: Set<string>;
  feedbackMap: Record<string, '' | 'like' | 'dislike'>;
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadAppsScriptUrl(): string {
  try {
    return localStorage.getItem(KEYS.appsScriptUrl) ?? '';
  } catch {
    return '';
  }
}

export function saveAppsScriptUrl(url: string): void {
  try {
    const trimmed = url.trim();
    if (trimmed) {
      localStorage.setItem(KEYS.appsScriptUrl, trimmed);
    } else {
      localStorage.removeItem(KEYS.appsScriptUrl);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function loadLocalOverrides(): LocalAlertOverrides {
  try {
    const readArr = safeParse<string[]>(localStorage.getItem(KEYS.readIds), []);
    const pinArr = safeParse<string[]>(localStorage.getItem(KEYS.pinnedIds), []);
    const feedbackMap = safeParse<Record<string, '' | 'like' | 'dislike'>>(
      localStorage.getItem(KEYS.feedbackMap),
      {}
    );
    return {
      readIds: new Set(Array.isArray(readArr) ? readArr : []),
      pinnedIds: new Set(Array.isArray(pinArr) ? pinArr : []),
      feedbackMap: feedbackMap && typeof feedbackMap === 'object' ? feedbackMap : {},
    };
  } catch {
    return { readIds: new Set(), pinnedIds: new Set(), feedbackMap: {} };
  }
}

export function saveLocalOverrides(overrides: LocalAlertOverrides): void {
  try {
    localStorage.setItem(KEYS.readIds, JSON.stringify([...overrides.readIds]));
    localStorage.setItem(KEYS.pinnedIds, JSON.stringify([...overrides.pinnedIds]));
    localStorage.setItem(KEYS.feedbackMap, JSON.stringify(overrides.feedbackMap));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadCachedAlerts(): AlertItem[] {
  try {
    const list = safeParse<AlertItem[]>(localStorage.getItem(KEYS.cachedAlerts), []);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function saveCachedAlerts(alerts: AlertItem[]): void {
  try {
    localStorage.setItem(KEYS.cachedAlerts, JSON.stringify(alerts.slice(0, 80)));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadPreferences(fallback: AIPreferenceRule[]): AIPreferenceRule[] {
  try {
    const raw = localStorage.getItem(KEYS.preferences);
    if (!raw) return fallback;
    const parsed = safeParse<AIPreferenceRule[]>(raw, fallback);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function savePreferences(rules: AIPreferenceRule[]): void {
  try {
    localStorage.setItem(KEYS.preferences, JSON.stringify(rules));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadWatchlist(fallback: WatchlistRule[]): WatchlistRule[] {
  try {
    const raw = localStorage.getItem(KEYS.watchlist);
    if (!raw) return fallback;
    const parsed = safeParse<WatchlistRule[]>(raw, fallback);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function saveWatchlist(rules: WatchlistRule[]): void {
  try {
    localStorage.setItem(KEYS.watchlist, JSON.stringify(rules));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadProjects(fallback: ProjectItem[]): ProjectItem[] {
  try {
    const raw = localStorage.getItem(KEYS.projects);
    if (!raw) return fallback;
    const parsed = safeParse<ProjectItem[]>(raw, fallback);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function saveProjects(projects: ProjectItem[]): void {
  try {
    localStorage.setItem(KEYS.projects, JSON.stringify(projects));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadLastSyncAt(): string {
  try {
    return localStorage.getItem(KEYS.lastSyncAt) ?? '';
  } catch {
    return '';
  }
}

export function saveLastSyncAt(iso: string): void {
  try {
    localStorage.setItem(KEYS.lastSyncAt, iso);
  } catch {
    // Ignore storage quota issues
  }
}

export function loadDiscordServerId(): string {
  try {
    const saved = localStorage.getItem(KEYS.discordServerId);
    return saved && saved.trim() ? saved.trim() : DEFAULT_DISCORD_SERVER_ID;
  } catch {
    return DEFAULT_DISCORD_SERVER_ID;
  }
}

export function saveDiscordServerId(serverId: string): void {
  try {
    const trimmed = serverId.trim();
    if (trimmed) {
      localStorage.setItem(KEYS.discordServerId, trimmed);
    } else {
      localStorage.removeItem(KEYS.discordServerId);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function loadDiscordWebhooks(): DiscordWebhooks {
  try {
    const parsed = safeParse<Partial<DiscordWebhooks>>(
      localStorage.getItem(KEYS.discordWebhooks),
      {}
    );
    return {
      urgent: typeof parsed?.urgent === 'string' ? parsed.urgent : '',
      antigravity: typeof parsed?.antigravity === 'string' ? parsed.antigravity : '',
      gold: typeof parsed?.gold === 'string' ? parsed.gold : '',
      science: typeof parsed?.science === 'string' ? parsed.science : '',
      general: typeof parsed?.general === 'string' ? parsed.general : '',
      deploys: typeof parsed?.deploys === 'string' ? parsed.deploys : '',
      logs: typeof parsed?.logs === 'string' ? parsed.logs : '',
      proj_web: typeof parsed?.proj_web === 'string' ? parsed.proj_web : '',
      proj_game: typeof parsed?.proj_game === 'string' ? parsed.proj_game : '',
      proj_trading: typeof parsed?.proj_trading === 'string' ? parsed.proj_trading : '',
      proj_content: typeof parsed?.proj_content === 'string' ? parsed.proj_content : '',
      proj_iot: typeof parsed?.proj_iot === 'string' ? parsed.proj_iot : '',
    };
  } catch {
    return { ...EMPTY_DISCORD_WEBHOOKS };
  }
}

export function saveDiscordWebhooks(webhooks: DiscordWebhooks): void {
  try {
    localStorage.setItem(KEYS.discordWebhooks, JSON.stringify(webhooks));
  } catch {
    // Ignore storage quota issues
  }
}

export function loadDiscordNotifiedIds(): Set<string> {
  try {
    const parsed = safeParse<string[]>(localStorage.getItem(KEYS.discordNotifiedIds), []);
    return new Set(Array.isArray(parsed) ? parsed : []);
  } catch {
    return new Set();
  }
}

export function saveDiscordNotifiedIds(ids: Set<string>): void {
  try {
    // Keep last 100 notified IDs to bound storage size
    const arr = [...ids].slice(-100);
    localStorage.setItem(KEYS.discordNotifiedIds, JSON.stringify(arr));
  } catch {
    // Ignore storage quota issues
  }
}

export function clearAllLocalData(): void {
  try {
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}
