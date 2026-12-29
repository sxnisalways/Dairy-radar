import type { AIPreferenceRule, AlertItem, WatchlistRule } from '../types/radar';

const KEYS = {
  appsScriptUrl: 'daily_radar_apps_script_url_v1',
  readIds: 'daily_radar_read_ids_v1',
  pinnedIds: 'daily_radar_pinned_ids_v1',
  feedbackMap: 'daily_radar_feedback_map_v1',
  cachedAlerts: 'daily_radar_cached_alerts_v1',
  preferences: 'daily_radar_ai_preferences_v1',
  watchlist: 'daily_radar_watchlist_rules_v1',
  lastSyncAt: 'daily_radar_last_sync_at_v1',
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

export function clearAllLocalData(): void {
  try {
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}
