import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ExternalLink, Inbox } from 'lucide-react';
import {
  CATEGORY_META,
  CENTRAL_SHEET_URL,
  EMPTY_DISCORD_WEBHOOKS,
  type AIPreferenceRule,
  type AgyStatusResponse,
  type AlertItem,
  type CategoryKey,
  type DiscordWebhooks,
  type FeedbackValue,
  type PrimaryTab,
  type ProjectItem,
  type StatusFilter,
  type SyncHealth,
  type WatchlistRule,
} from './types/radar';
import { SEED_ALERTS, SEED_PREFERENCES, SEED_WATCHLIST } from './data/seedData';
import { SEED_PROJECTS } from './data/projectsSeed';
import { AGY_BASE_URL, fetchAgyLiveBundle } from './services/agyApi';
import {
  fetchFromAppsScript,
  isValidAppsScriptUrl,
  mergeAlertsDeduplicated,
  postToAppsScript,
} from './services/sheetsSync';
import {
  clearAllLocalData,
  loadAppsScriptUrl,
  loadCachedAlerts,
  loadDiscordNotifiedIds,
  loadDiscordServerId,
  loadDiscordWebhooks,
  loadLastSyncAt,
  loadLocalOverrides,
  loadPreferences,
  loadProjects,
  loadWatchlist,
  saveAppsScriptUrl,
  saveCachedAlerts,
  saveDiscordNotifiedIds,
  saveDiscordServerId,
  saveDiscordWebhooks,
  saveLastSyncAt,
  saveLocalOverrides,
  savePreferences,
  saveProjects,
  saveWatchlist,
} from './services/storage';
import { formatBangkokDisplay, formatBangkokSheetStamp } from './utils/datetime';
import { Masthead } from './components/Masthead';
import { CategoryBar } from './components/CategoryBar';
import { ResetBanner } from './components/ResetBanner';
import { AlertCard } from './components/AlertCard';
import { ReadingModal } from './components/ReadingModal';
import { WatchlistModal } from './components/WatchlistModal';
import { PreferencesTab } from './components/PreferencesTab';
import { SettingsTab } from './components/SettingsTab';
import { ProjectsTab } from './components/ProjectsTab';

const POLL_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

export default function App() {
  const [activeTab, setActiveTab] = useState<PrimaryTab>('feed');
  const [selectedCategory, setSelectedCategory] = useState<CategoryKey>('all');
  const [selectedStatus, setSelectedStatus] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [alerts, setAlerts] = useState<AlertItem[]>(() => {
    const cached = loadCachedAlerts();
    return cached.length > 0 ? cached : SEED_ALERTS;
  });
  const [agyStatus, setAgyStatus] = useState<AgyStatusResponse | null>(null);
  const [agyHealth, setAgyHealth] = useState<SyncHealth>('idle');
  const [agyError, setAgyError] = useState<string | null>(null);

  const [appsScriptUrl, setAppsScriptUrlState] = useState<string>(() => loadAppsScriptUrl());
  const [sheetsHealth, setSheetsHealth] = useState<SyncHealth>('idle');

  const [discordServerId, setDiscordServerIdState] = useState<string>(() => loadDiscordServerId());
  const [discordWebhooks, setDiscordWebhooksState] = useState<DiscordWebhooks>(() =>
    loadDiscordWebhooks()
  );

  const [preferences, setPreferences] = useState<AIPreferenceRule[]>(() =>
    loadPreferences(SEED_PREFERENCES)
  );
  const [watchlist, setWatchlist] = useState<WatchlistRule[]>(() =>
    loadWatchlist(SEED_WATCHLIST)
  );
  const [projects, setProjects] = useState<ProjectItem[]>(() =>
    loadProjects(SEED_PROJECTS)
  );

  const [lastSyncedIso, setLastSyncedIso] = useState<string>(() => loadLastSyncAt());
  const [isRefreshing, setIsRefreshing] = useState(false);

  const [readingAlertId, setReadingAlertId] = useState<string | null>(null);
  const [watchlistModalOpen, setWatchlistModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const overridesRef = useRef(loadLocalOverrides());
  const discordNotifiedRef = useRef(loadDiscordNotifiedIds());
  const hasInitialAgyLoadRef = useRef(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const applyLocalOverrides = useCallback((items: AlertItem[]): AlertItem[] => {
    const { readIds, pinnedIds, feedbackMap } = overridesRef.current;
    return items.map((item) => ({
      ...item,
      Status: readIds.has(item.Alert_ID) ? 'read' : item.Status,
      Pinned: pinnedIds.has(item.Alert_ID) ? true : item.Pinned,
      Feedback: feedbackMap[item.Alert_ID] ?? item.Feedback,
    }));
  }, []);

  const syncAll = useCallback(
    async (explicitGasUrl?: string) => {
      setIsRefreshing(true);
      setAgyHealth('syncing');
      const targetGasUrl = explicitGasUrl !== undefined ? explicitGasUrl : appsScriptUrl;
      const useSheets = isValidAppsScriptUrl(targetGasUrl);
      if (useSheets) setSheetsHealth('syncing');

      let liveResets: AlertItem[] = [];
      let sheetAlerts: AlertItem[] = [];

      // Track A: AGY Resets Public API
      const agyTask = fetchAgyLiveBundle()
        .then((bundle) => {
          setAgyStatus(bundle.status);
          setAgyHealth('live');
          setAgyError(null);
          liveResets = bundle.resets;

          // Live session Discord alert hook (deduplicated by Alert_ID in localStorage)
          if (liveResets.length > 0) {
            const notified = discordNotifiedRef.current;
            const urgentHook = discordWebhooks.urgent.trim();
            if (!hasInitialAgyLoadRef.current) {
              // Seed baseline on first session fetch so we don't spam historical events
              liveResets.forEach((item) => notified.add(item.Alert_ID));
              saveDiscordNotifiedIds(notified);
              hasInitialAgyLoadRef.current = true;
            } else if (urgentHook) {
              const newlyArrived = liveResets.filter((item) => !notified.has(item.Alert_ID));
              for (const fresh of newlyArrived) {
                notified.add(fresh.Alert_ID);
                saveDiscordNotifiedIds(notified);
                void fetch('/api/discord-test', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    webhookUrl: urgentHook,
                    title: fresh.Title,
                    summary: fresh.Summary,
                    sourceUrl: fresh.Source_URL,
                    timestampIct: fresh.Timestamp_ICT,
                  }),
                }).catch(() => {
                  // Non-fatal background push error
                });
              }
            } else {
              liveResets.forEach((item) => notified.add(item.Alert_ID));
              saveDiscordNotifiedIds(notified);
            }
          }
        })
        .catch((err) => {
          const message = err instanceof Error ? err.message : 'Network error';
          setAgyHealth('error');
          setAgyError(message);
        });

      // Track B: Google Sheets Web App (if configured)
      const sheetsTask = useSheets
        ? fetchFromAppsScript(targetGasUrl)
            .then((data) => {
              sheetAlerts = data.alerts;
              setSheetsHealth('live');
              if (data.preferences.length > 0) {
                setPreferences(data.preferences);
                savePreferences(data.preferences);
              }
              if (data.watchlist.length > 0) {
                setWatchlist(data.watchlist);
                saveWatchlist(data.watchlist);
              }
              if (data.projects.length > 0) {
                setProjects(data.projects);
                saveProjects(data.projects);
              }
            })
            .catch(() => {
              setSheetsHealth('error');
            })
        : Promise.resolve().then(() => {
            setSheetsHealth('idle');
          });

      await Promise.all([agyTask, sheetsTask]);

      setAlerts((prev) => {
        const secondaryBase = sheetAlerts.length > 0
          ? sheetAlerts
          : prev.filter((item) => item.origin !== 'agy_live');
        const secondary = secondaryBase.length > 0 ? secondaryBase : SEED_ALERTS;
        const merged = mergeAlertsDeduplicated(
          liveResets.length > 0 ? liveResets : prev.filter((item) => item.origin === 'agy_live'),
          secondary
        );
        const withOverrides = applyLocalOverrides(merged);
        saveCachedAlerts(withOverrides);
        return withOverrides;
      });

      const nowIso = new Date().toISOString();
      setLastSyncedIso(nowIso);
      saveLastSyncAt(nowIso);
      setIsRefreshing(false);
    },
    [appsScriptUrl, applyLocalOverrides, discordWebhooks.urgent]
  );

  // Initial fetch + 5-minute polling cycle
  useEffect(() => {
    void syncAll();
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncAll();
      }
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [syncAll]);

  // Persist preferences, watchlist, and projects locally on change
  useEffect(() => {
    savePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    saveWatchlist(watchlist);
  }, [watchlist]);

  useEffect(() => {
    saveProjects(projects);
  }, [projects]);

  // Unread counters per category
  const unreadByCategory = useMemo(() => {
    const counts: Record<CategoryKey, number> = {
      all: 0,
      antigravity: 0,
      gold: 0,
      science: 0,
      general: 0,
    };
    for (const item of alerts) {
      if (item.Status === 'unread') {
        counts.all += 1;
        counts[item.Category] += 1;
      }
    }
    return counts;
  }, [alerts]);

  // Filtered alert stream
  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return alerts.filter((item) => {
      if (selectedCategory !== 'all' && item.Category !== selectedCategory) return false;
      if (selectedStatus === 'unread' && item.Status !== 'unread') return false;
      if (selectedStatus === 'urgent' && item.Urgency !== 'urgent') return false;
      if (selectedStatus === 'pinned' && !item.Pinned) return false;
      if (q) {
        const haystack = [
          item.Title,
          item.Summary,
          item.Tags,
          item.Source_Name,
          item.AI_Reason,
          CATEGORY_META[item.Category].label,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [alerts, selectedCategory, selectedStatus, searchQuery]);

  const visibleUnreadCount = useMemo(
    () => filteredAlerts.filter((a) => a.Status === 'unread').length,
    [filteredAlerts]
  );

  const readingAlert = useMemo(
    () => (readingAlertId ? alerts.find((a) => a.Alert_ID === readingAlertId) ?? null : null),
    [alerts, readingAlertId]
  );

  const handleToggleRead = useCallback(
    (alertId: string) => {
      let nextStatus: 'read' | 'unread' = 'read';
      setAlerts((prev) => {
        const updated = prev.map((a) => {
          if (a.Alert_ID !== alertId) return a;
          nextStatus = a.Status === 'unread' ? 'read' : 'unread';
          return { ...a, Status: nextStatus };
        });
        saveCachedAlerts(updated);
        return updated;
      });
      if (nextStatus === 'read') {
        overridesRef.current.readIds.add(alertId);
      } else {
        overridesRef.current.readIds.delete(alertId);
      }
      saveLocalOverrides(overridesRef.current);

      if (isValidAppsScriptUrl(appsScriptUrl)) {
        void postToAppsScript(appsScriptUrl, {
          action: 'toggle_read',
          Alert_ID: alertId,
          Status: nextStatus,
        });
      }
    },
    [appsScriptUrl]
  );

  const handleTogglePin = useCallback(
    (alertId: string) => {
      let nextPinned = true;
      setAlerts((prev) => {
        const updated = prev.map((a) => {
          if (a.Alert_ID !== alertId) return a;
          nextPinned = !a.Pinned;
          return { ...a, Pinned: nextPinned };
        });
        saveCachedAlerts(updated);
        return updated;
      });
      if (nextPinned) {
        overridesRef.current.pinnedIds.add(alertId);
      } else {
        overridesRef.current.pinnedIds.delete(alertId);
      }
      saveLocalOverrides(overridesRef.current);
      showToast(nextPinned ? 'ปักหมุดข่าวนี้ไว้แล้ว' : 'นำหมุดออกแล้ว');

      if (isValidAppsScriptUrl(appsScriptUrl)) {
        void postToAppsScript(appsScriptUrl, {
          action: 'toggle_pin',
          Alert_ID: alertId,
          Pinned: nextPinned,
        });
      }
    },
    [appsScriptUrl, showToast]
  );

  const handleMarkAllRead = useCallback(() => {
    const idsToMark = filteredAlerts.filter((a) => a.Status === 'unread').map((a) => a.Alert_ID);
    if (idsToMark.length === 0) return;

    const idSet = new Set(idsToMark);
    setAlerts((prev) => {
      const updated = prev.map((a) =>
        idSet.has(a.Alert_ID) ? { ...a, Status: 'read' as const } : a
      );
      saveCachedAlerts(updated);
      return updated;
    });
    idsToMark.forEach((id) => overridesRef.current.readIds.add(id));
    saveLocalOverrides(overridesRef.current);
    showToast(`ทำเครื่องหมายอ่านแล้ว ${idsToMark.length} ข่าว`);

    if (isValidAppsScriptUrl(appsScriptUrl)) {
      void postToAppsScript(appsScriptUrl, {
        action: 'mark_all_read',
        Alert_IDs: idsToMark,
      });
    }
  }, [filteredAlerts, appsScriptUrl, showToast]);

  const handleFeedback = useCallback(
    (alert: AlertItem, value: Exclude<FeedbackValue, ''>) => {
      setAlerts((prev) => {
        const updated = prev.map((a) =>
          a.Alert_ID === alert.Alert_ID ? { ...a, Feedback: value } : a
        );
        saveCachedAlerts(updated);
        return updated;
      });
      overridesRef.current.feedbackMap[alert.Alert_ID] = value;
      saveLocalOverrides(overridesRef.current);

      const ruleType = value === 'like' ? 'boost' : 'mute';
      const snippet = alert.Title.length > 64 ? `${alert.Title.slice(0, 64)}…` : alert.Title;
      const newRuleText =
        value === 'like'
          ? `เก็บแนวข่าวลักษณะนี้ไว้: "${snippet}"`
          : `ลดหรือไม่ต้องส่งข่าวแนวนี้: "${snippet}"`;

      const newRule: AIPreferenceRule = {
        Rule_ID: `pref-fb-${Date.now()}`,
        Category: alert.Category,
        Rule_Type: ruleType,
        Rule_Text: newRuleText,
        Active: true,
        Source: 'feed_feedback',
        Updated_At: formatBangkokSheetStamp(),
      };

      setPreferences((prev) => {
        // Avoid adding exact duplicate rule text
        if (prev.some((r) => r.Rule_Text === newRuleText && r.Rule_Type === ruleType)) {
          return prev;
        }
        return [newRule, ...prev];
      });

      showToast(
        value === 'like'
          ? 'บันทึก "เก็บแนวนี้ไว้" และเพิ่มกฎ Boost ในแท็บ เทรน AI แล้ว'
          : 'บันทึก "ไม่ต้องส่งแนวนี้" และเพิ่มกฎ Mute ในแท็บ เทรน AI แล้ว'
      );

      if (isValidAppsScriptUrl(appsScriptUrl)) {
        void postToAppsScript(appsScriptUrl, {
          action: 'set_feedback',
          Alert_ID: alert.Alert_ID,
          Feedback: value,
        });
        void postToAppsScript(appsScriptUrl, {
          action: 'upsert_preference',
          rule: newRule,
        });
      }
    },
    [appsScriptUrl, showToast]
  );

  const handleAddPreference = useCallback(
    (rule: AIPreferenceRule) => {
      setPreferences((prev) => [rule, ...prev]);
      showToast('เพิ่มกฎเทรน AI เรียบร้อยแล้ว');
      if (isValidAppsScriptUrl(appsScriptUrl)) {
        void postToAppsScript(appsScriptUrl, { action: 'upsert_preference', rule });
      }
    },
    [appsScriptUrl, showToast]
  );

  const handleTogglePreference = useCallback(
    (ruleId: string) => {
      let updatedRule: AIPreferenceRule | null = null;
      setPreferences((prev) =>
        prev.map((r) => {
          if (r.Rule_ID !== ruleId) return r;
          updatedRule = {
            ...r,
            Active: !r.Active,
            Updated_At: formatBangkokSheetStamp(),
          };
          return updatedRule;
        })
      );
      if (updatedRule && isValidAppsScriptUrl(appsScriptUrl)) {
        void postToAppsScript(appsScriptUrl, {
          action: 'upsert_preference',
          rule: updatedRule,
        });
      }
    },
    [appsScriptUrl]
  );

  const handleDeletePreference = useCallback(
    (ruleId: string) => {
      setPreferences((prev) => prev.filter((r) => r.Rule_ID !== ruleId));
      showToast('ลบกฎเทรน AI แล้ว');
      if (isValidAppsScriptUrl(appsScriptUrl)) {
        void postToAppsScript(appsScriptUrl, {
          action: 'delete_preference',
          Rule_ID: ruleId,
        });
      }
    },
    [appsScriptUrl, showToast]
  );

  const handleSaveWatchlist = useCallback(
    (rule: WatchlistRule) => {
      setWatchlist((prev) => [rule, ...prev]);
      showToast(`บันทึกกฎดักข่าว "${rule.Title}" แล้ว`);
      if (isValidAppsScriptUrl(appsScriptUrl)) {
        void postToAppsScript(appsScriptUrl, { action: 'upsert_watchlist', rule });
      }
    },
    [appsScriptUrl, showToast]
  );

  const handleToggleWatchlist = useCallback(
    (watchId: string) => {
      let updatedRule: WatchlistRule | null = null;
      setWatchlist((prev) =>
        prev.map((w) => {
          if (w.Watch_ID !== watchId) return w;
          updatedRule = { ...w, Active: !w.Active };
          return updatedRule;
        })
      );
      if (updatedRule && isValidAppsScriptUrl(appsScriptUrl)) {
        void postToAppsScript(appsScriptUrl, {
          action: 'upsert_watchlist',
          rule: updatedRule,
        });
      }
    },
    [appsScriptUrl]
  );

  const handleDeleteWatchlist = useCallback(
    (watchId: string) => {
      setWatchlist((prev) => prev.filter((w) => w.Watch_ID !== watchId));
      showToast('ลบกฎดักข่าวแล้ว');
      if (isValidAppsScriptUrl(appsScriptUrl)) {
        void postToAppsScript(appsScriptUrl, {
          action: 'delete_watchlist',
          Watch_ID: watchId,
        });
      }
    },
    [appsScriptUrl, showToast]
  );

  const handleUpsertProject = useCallback(
    (project: ProjectItem) => {
      let isEdit = false;
      setProjects((prev) => {
        const idx = prev.findIndex((p) => p.Project_ID === project.Project_ID);
        if (idx >= 0) {
          isEdit = true;
          const next = [...prev];
          next[idx] = project;
          return next;
        }
        return [project, ...prev];
      });
      showToast(
        isEdit
          ? `อัปเดตโปรเจค "${project.Name}" แล้ว`
          : `เพิ่มโปรเจค "${project.Name}" เข้าคลังแล้ว`
      );
      if (isValidAppsScriptUrl(appsScriptUrl)) {
        void postToAppsScript(appsScriptUrl, {
          action: 'upsert_project',
          project,
        });
      }
    },
    [appsScriptUrl, showToast]
  );

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      setProjects((prev) => prev.filter((p) => p.Project_ID !== projectId));
      showToast('ลบโปรเจคออกจากคลังแล้ว');
      if (isValidAppsScriptUrl(appsScriptUrl)) {
        void postToAppsScript(appsScriptUrl, {
          action: 'delete_project',
          Project_ID: projectId,
        });
      }
    },
    [appsScriptUrl, showToast]
  );

  const handleSaveAppsScriptUrl = useCallback((url: string) => {
    setAppsScriptUrlState(url);
    saveAppsScriptUrl(url);
  }, []);

  const handleSaveDiscordServerId = useCallback((serverId: string) => {
    setDiscordServerIdState(serverId);
    saveDiscordServerId(serverId);
  }, []);

  const handleSaveDiscordWebhooks = useCallback((webhooks: DiscordWebhooks) => {
    setDiscordWebhooksState(webhooks);
    saveDiscordWebhooks(webhooks);
  }, []);

  const handleResetLocalCache = useCallback(() => {
    clearAllLocalData();
    overridesRef.current = { readIds: new Set(), pinnedIds: new Set(), feedbackMap: {} };
    discordNotifiedRef.current = new Set();
    hasInitialAgyLoadRef.current = false;
    setAppsScriptUrlState('');
    setDiscordServerIdState(loadDiscordServerId());
    setDiscordWebhooksState({ ...EMPTY_DISCORD_WEBHOOKS });
    setPreferences(SEED_PREFERENCES);
    setWatchlist(SEED_WATCHLIST);
    setProjects(SEED_PROJECTS);
    setAlerts(SEED_ALERTS);
    showToast('รีเซ็ตแคชบนเครื่องแล้ว กำลังโหลดข้อมูลสด...');
    void syncAll('');
  }, [showToast, syncAll]);

  const lastSyncedLabel = lastSyncedIso ? formatBangkokDisplay(lastSyncedIso) : '';

  return (
    <div className="min-h-dvh flex flex-col bg-paper text-ink">
      <Masthead
        activeTab={activeTab}
        onTabChange={setActiveTab}
        agyHealth={agyHealth}
        sheetsConnected={isValidAppsScriptUrl(appsScriptUrl)}
        sheetsHealth={sheetsHealth}
        lastSyncedLabel={lastSyncedLabel}
        unreadCount={unreadByCategory.all}
        prefCount={preferences.length}
        watchlistCount={watchlist.length}
        projectCount={projects.length}
        isRefreshing={isRefreshing}
        onRefresh={() => void syncAll()}
        onOpenNewWatchlist={() => setWatchlistModalOpen(true)}
      />

      {activeTab === 'feed' && (
        <CategoryBar
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          unreadByCategory={unreadByCategory}
          selectedStatus={selectedStatus}
          onSelectStatus={setSelectedStatus}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          visibleUnreadCount={visibleUnreadCount}
          onMarkAllRead={handleMarkAllRead}
          resultCount={filteredAlerts.length}
        />
      )}

      <main className="flex-1 safe-x py-6">
        <div className="max-w-5xl mx-auto space-y-6">
          {activeTab === 'feed' && (
            <>
              <ResetBanner status={agyStatus} agyError={agyError} />

              {filteredAlerts.length === 0 ? (
                <div className="py-16 px-4 text-center border border-dashed border-divider bg-stone-soft/50">
                  <Inbox className="size-8 text-ink-subtle mx-auto mb-3" aria-hidden="true" />
                  <h2 className="editorial-serif text-xl font-bold text-ink">
                    ไม่พบข่าวตามเงื่อนไขที่เลือก
                  </h2>
                  <p className="text-sm text-ink-muted mt-1">
                    ลองล้างคำค้นหา เปลี่ยนหมวดหมู่ หรือเลือกสถานะ &ldquo;ทุกสถานะ&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setSelectedStatus('all');
                      setSearchQuery('');
                    }}
                    className="mt-4 touch-target px-4 py-2 bg-ink text-paper hover:bg-amber-rust text-sm font-medium cursor-pointer"
                  >
                    แสดงข่าวทั้งหมด
                  </button>
                </div>
              ) : (
                <div className="space-y-1">
                  {filteredAlerts.map((item, idx) => (
                    <AlertCard
                      key={item.Alert_ID}
                      alert={item}
                      isLead={idx === 0}
                      onOpen={(alert) => setReadingAlertId(alert.Alert_ID)}
                      onToggleRead={handleToggleRead}
                      onTogglePin={handleTogglePin}
                      onFeedback={handleFeedback}
                    />
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'preferences' && (
            <PreferencesTab
              rules={preferences}
              onAdd={handleAddPreference}
              onToggle={handleTogglePreference}
              onDelete={handleDeletePreference}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsTab
              watchlist={watchlist}
              onOpenNewWatchlist={() => setWatchlistModalOpen(true)}
              onToggleWatchlist={handleToggleWatchlist}
              onDeleteWatchlist={handleDeleteWatchlist}
              appsScriptUrl={appsScriptUrl}
              onSaveAppsScriptUrl={handleSaveAppsScriptUrl}
              onSyncNow={() => void syncAll()}
              onResetLocalCache={handleResetLocalCache}
              discordServerId={discordServerId}
              onSaveDiscordServerId={handleSaveDiscordServerId}
              discordWebhooks={discordWebhooks}
              onSaveDiscordWebhooks={handleSaveDiscordWebhooks}
              projects={projects}
            />
          )}

          {activeTab === 'projects' && (
            <ProjectsTab
              projects={projects}
              onUpsert={handleUpsertProject}
              onDelete={handleDeleteProject}
            />
          )}
        </div>
      </main>

      {/* Editorial Footer */}
      <footer className="bg-stone-soft border-t border-divider safe-x safe-bottom mt-8">
        <div className="max-w-5xl mx-auto py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-ink-muted">
          <div>
            <span className="editorial-serif font-bold text-ink text-sm">The Daily Radar</span>
            <span className="mx-2 text-divider">|</span>
            <span>Warm Editorial Paper PWA · เขตเวลา Asia/Bangkok (ICT +07:00)</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={`${AGY_BASE_URL}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-amber-rust hover:text-amber-rust-dark underline underline-offset-2"
            >
              <span>Data from AGY Resets</span>
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
            <a
              href={CENTRAL_SHEET_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-ink underline underline-offset-2"
            >
              <span>Central Google Sheet</span>
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </footer>

      {/* Modals */}
      <ReadingModal
        alert={readingAlert}
        onClose={() => setReadingAlertId(null)}
        onToggleRead={handleToggleRead}
        onTogglePin={handleTogglePin}
        onFeedback={handleFeedback}
      />

      <WatchlistModal
        isOpen={watchlistModalOpen}
        onClose={() => setWatchlistModalOpen(false)}
        onSave={handleSaveWatchlist}
      />

      {/* Non-blocking Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-[min(92vw,32rem)] px-4 py-3 bg-ink text-paper border border-amber-rust shadow-lg text-xs sm:text-sm font-medium text-center"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
