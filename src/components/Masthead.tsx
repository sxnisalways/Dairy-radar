import {
  Bell,
  FolderKanban,
  Newspaper,
  RefreshCw,
  SlidersHorizontal,
} from 'lucide-react';
import type { PrimaryTab, SyncHealth } from '../types/radar';
import { formatMastheadDate } from '../utils/datetime';

interface MastheadProps {
  activeTab: PrimaryTab;
  onTabChange: (tab: PrimaryTab) => void;
  agyHealth: SyncHealth;
  sheetsConnected: boolean;
  sheetsHealth: SyncHealth;
  lastSyncedLabel: string;
  unreadCount: number;
  prefCount: number;
  watchlistCount: number;
  projectCount: number;
  isRefreshing: boolean;
  onRefresh: () => void;
  onOpenNewWatchlist: () => void;
}

export function Masthead({
  activeTab,
  onTabChange,
  agyHealth,
  sheetsConnected,
  sheetsHealth,
  lastSyncedLabel,
  unreadCount,
  prefCount,
  watchlistCount,
  projectCount,
  isRefreshing,
  onRefresh,
  onOpenNewWatchlist,
}: MastheadProps) {
  const agyDotClass =
    agyHealth === 'live'
      ? 'bg-forest live-pulse'
      : agyHealth === 'syncing'
        ? 'bg-amber-rust live-pulse'
        : agyHealth === 'error'
          ? 'bg-crimson'
          : 'bg-ink-subtle';

  const agyStatusText =
    agyHealth === 'live'
      ? 'AGY Resets Live'
      : agyHealth === 'syncing'
        ? 'กำลังอัปเดต AGY...'
        : agyHealth === 'error'
          ? 'AGY ขัดข้อง (ใช้แคช)'
          : 'รอเชื่อมต่อ AGY';

  const sheetsDotClass = sheetsConnected
    ? sheetsHealth === 'live'
      ? 'bg-forest'
      : sheetsHealth === 'syncing'
        ? 'bg-amber-rust live-pulse'
        : sheetsHealth === 'error'
          ? 'bg-crimson'
          : 'bg-amber-rust'
    : 'bg-ink-subtle';

  const sheetsStatusText = sheetsConnected
    ? sheetsHealth === 'live'
      ? 'Sheets Synced'
      : sheetsHealth === 'syncing'
        ? 'กำลังซิงก์ Sheets...'
        : sheetsHealth === 'error'
          ? 'Sheets ขัดข้อง'
          : 'Sheets พร้อมเชื่อม'
    : 'Local Mode (ยังไม่เชื่อม Sheets)';

  const tabs: { id: PrimaryTab; label: string; badge: number; icon: typeof Newspaper }[] = [
    { id: 'feed', label: 'หน้าข่าว', badge: unreadCount, icon: Newspaper },
    { id: 'preferences', label: 'เทรน AI', badge: prefCount, icon: SlidersHorizontal },
    { id: 'settings', label: 'แจ้งเตือน', badge: watchlistCount, icon: Bell },
    { id: 'projects', label: 'คลังโปรเจค', badge: projectCount, icon: FolderKanban },
  ];

  return (
    <header className="bg-paper border-b border-divider">
      {/* Top Utility Strip */}
      <div className="bg-stone-soft border-b border-divider safe-top safe-x">
        <div className="max-w-5xl mx-auto py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 min-w-0">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink">
              <span className={`size-2 rounded-full ${agyDotClass}`} aria-hidden="true" />
              {agyStatusText}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`size-2 rounded-full ${sheetsDotClass}`} aria-hidden="true" />
              {sheetsStatusText}
            </span>
            {lastSyncedLabel && (
              <span className="hidden sm:inline text-ink-subtle">
                อัปเดตล่าสุด {lastSyncedLabel}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isRefreshing}
              className="touch-target px-3 py-1.5 inline-flex items-center gap-1.5 border border-divider bg-paper text-ink hover:bg-stone-warm transition-colors font-medium text-xs disabled:opacity-60 cursor-pointer"
              aria-label="รีเฟรชข้อมูลข่าวล่าสุด"
            >
              <RefreshCw
                className={`size-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>รีเฟรช</span>
            </button>

            <button
              type="button"
              onClick={onOpenNewWatchlist}
              className="touch-target px-3.5 py-1.5 inline-flex items-center gap-1.5 bg-amber-rust text-paper hover:bg-amber-rust-dark transition-colors font-semibold text-xs cursor-pointer"
            >
              <span>+ ตั้งดักข่าว</span>
            </button>
          </div>
        </div>
      </div>

      {/* Editorial Serif Masthead */}
      <div className="safe-x">
        <div className="max-w-5xl mx-auto pt-5 pb-3 text-center">
          <p className="text-[11px] sm:text-xs uppercase tracking-[0.18em] text-amber-rust font-semibold mb-1.5">
            {formatMastheadDate()} · ประเทศไทย (ICT +07:00)
          </p>
          <h1 className="editorial-serif text-3xl sm:text-5xl font-extrabold tracking-tight text-ink leading-tight">
            The Daily Radar
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-ink-muted">
            ฉบับติดตามข่าว AI &amp; โควต้าส่วนตัว — สรุปคัดกรองเพื่อการตัดสินใจที่รวดเร็ว
          </p>
        </div>

        {/* Primary Page Navigation Tabs */}
        <nav
          aria-label="เมนูหลัก"
          className="max-w-5xl mx-auto paper-masthead-rule flex items-stretch justify-center gap-0.5 sm:gap-4 md:gap-6 flex-wrap"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`touch-target px-2.5 sm:px-4 md:px-5 py-2.5 inline-flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'border-amber-rust text-ink bg-stone-soft/60'
                    : 'border-transparent text-ink-muted hover:text-ink hover:bg-stone-soft/30'
                }`}
              >
                <Icon
                  className={`size-4 shrink-0 ${active ? 'text-amber-rust' : 'text-ink-subtle'}`}
                  aria-hidden="true"
                />
                <span>{tab.label}</span>
                <span
                  className={`text-[11px] px-1.5 py-0.5 font-semibold tabular-nums ${
                    active
                      ? 'bg-ink text-paper'
                      : 'bg-stone-warm text-ink-muted'
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
