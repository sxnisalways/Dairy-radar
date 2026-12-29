import { CheckCheck, Pin, Search, X, Zap } from 'lucide-react';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  type CategoryKey,
  type StatusFilter,
} from '../types/radar';

interface CategoryBarProps {
  selectedCategory: CategoryKey;
  onSelectCategory: (cat: CategoryKey) => void;
  unreadByCategory: Record<CategoryKey, number>;
  selectedStatus: StatusFilter;
  onSelectStatus: (status: StatusFilter) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  visibleUnreadCount: number;
  onMarkAllRead: () => void;
  resultCount: number;
}

const STATUS_OPTIONS: { id: StatusFilter; label: string; icon?: typeof Zap }[] = [
  { id: 'all', label: 'ทุกสถานะ' },
  { id: 'unread', label: 'ยังไม่อ่าน' },
  { id: 'urgent', label: 'ด่วน (Breaking)', icon: Zap },
  { id: 'pinned', label: 'ปักหมุดไว้', icon: Pin },
];

export function CategoryBar({
  selectedCategory,
  onSelectCategory,
  unreadByCategory,
  selectedStatus,
  onSelectStatus,
  searchQuery,
  onSearchChange,
  visibleUnreadCount,
  onMarkAllRead,
  resultCount,
}: CategoryBarProps) {
  return (
    <section
      aria-label="ตัวกรองหมวดหมู่และค้นหา"
      className="sticky top-0 z-20 bg-paper/95 backdrop-blur-sm border-b border-divider safe-x"
    >
      <div className="max-w-5xl mx-auto py-3 space-y-2.5">
        {/* Category Pills + Live Search */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="เลือกหมวดหมู่ข่าว"
          >
            {CATEGORY_ORDER.map((cat) => {
              const active = selectedCategory === cat;
              const unread = unreadByCategory[cat] ?? 0;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onSelectCategory(cat)}
                  aria-pressed={active}
                  className={`touch-target px-3.5 py-2 inline-flex items-center gap-2 text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-ink text-paper border-ink'
                      : 'bg-stone-soft text-ink border-divider hover:bg-stone-warm'
                  }`}
                >
                  <span>{CATEGORY_META[cat].label}</span>
                  <span
                    className={`min-w-5 h-5 px-1 inline-flex items-center justify-center text-[11px] font-semibold tabular-nums rounded-full ${
                      active
                        ? 'bg-amber-rust text-paper'
                        : unread > 0
                          ? 'bg-amber-rust-soft text-amber-rust-dark'
                          : 'bg-stone-warm text-ink-subtle'
                    }`}
                  >
                    {unread}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-64 shrink-0">
            <Search
              className="size-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="ค้นหาหัวข้อ แท็ก แหล่งข่าว..."
              aria-label="ค้นหาข่าวในฟีด"
              className="w-full min-h-[44px] pl-9 pr-9 py-2 bg-stone-soft border border-divider text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust focus:bg-paper transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="ล้างคำค้นหา"
                className="absolute right-1 top-1/2 -translate-y-1/2 touch-target inline-flex items-center justify-center text-ink-muted hover:text-ink cursor-pointer"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Status Sub-Filter Row + Batch Mark All Read */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-divider/70">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="กรองตามสถานะ"
          >
            {STATUS_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const active = selectedStatus === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectStatus(opt.id)}
                  aria-pressed={active}
                  className={`min-h-[40px] px-3 py-1.5 inline-flex items-center gap-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? opt.id === 'urgent'
                        ? 'bg-crimson text-paper border-crimson'
                        : 'bg-amber-rust text-paper border-amber-rust'
                      : 'bg-paper text-ink-muted border-divider hover:text-ink hover:bg-stone-soft'
                  }`}
                >
                  {Icon && <Icon className="size-3.5" aria-hidden="true" />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-xs text-ink-muted">
            <span className="tabular-nums hidden sm:inline">
              แสดง {resultCount} รายการ
            </span>
            <button
              type="button"
              onClick={onMarkAllRead}
              disabled={visibleUnreadCount === 0}
              className="min-h-[40px] px-3 py-1.5 inline-flex items-center gap-1.5 border border-divider bg-stone-soft text-ink hover:bg-stone-warm font-medium transition-colors disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              <CheckCheck className="size-3.5 text-amber-rust" aria-hidden="true" />
              <span>อ่านแล้วทั้งหมด</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
