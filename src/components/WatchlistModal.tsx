import { useEffect, useRef, useState } from 'react';
import { BellPlus, X } from 'lucide-react';
import {
  ALERT_CATEGORIES,
  CATEGORY_META,
  type AlertCategory,
  type UrgencyLevel,
  type WatchlistRule,
} from '../types/radar';

interface WatchlistModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (rule: WatchlistRule) => void;
}

export function WatchlistModal({ isOpen, onClose, onSave }: WatchlistModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<AlertCategory>('antigravity');
  const [priority, setPriority] = useState<UrgencyLevel>('urgent');
  const [criteria, setCriteria] = useState('');
  const [scheduleMode, setScheduleMode] = useState('realtime_5m');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const newRule: WatchlistRule = {
      Watch_ID: `watch-${Date.now()}`,
      Title: cleanTitle,
      Category: category,
      Priority: priority,
      Filter_Criteria: criteria.trim() || cleanTitle,
      Active: true,
      Schedule_Mode: scheduleMode,
    };
    onSave(newRule);
    setTitle('');
    setCriteria('');
    setCategory('antigravity');
    setPriority('urgent');
    setScheduleMode('realtime_5m');
    dialogRef.current?.close();
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="watchlist-modal-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
    >
      <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-5">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-divider">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-rust">
              Watchlist Rule
            </p>
            <h1
              id="watchlist-modal-title"
              className="editorial-serif text-xl sm:text-2xl font-bold text-ink mt-0.5 flex items-center gap-2"
            >
              <BellPlus className="size-5 text-amber-rust" aria-hidden="true" />
              <span>ตั้งดักข่าวใหม่</span>
            </h1>
          </div>

          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="ปิดหน้าต่างตั้งดักข่าว"
            className="touch-target inline-flex items-center justify-center border border-divider bg-stone-soft text-ink hover:bg-stone-warm cursor-pointer"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="wl-title" className="block text-sm font-semibold text-ink mb-1">
              ชื่อกฎแจ้งเตือน <span className="text-crimson">*</span>
            </label>
            <input
              id="wl-title"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="เช่น เตือนข่าว Fed / Powell หรือ รีเซ็ตโควต้า Helium"
              className="w-full min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust focus:bg-paper"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="wl-category" className="block text-sm font-semibold text-ink mb-1">
                หมวดหมู่
              </label>
              <select
                id="wl-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as AlertCategory)}
                className="w-full min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink focus:outline-none focus:border-amber-rust"
              >
                {ALERT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="wl-priority" className="block text-sm font-semibold text-ink mb-1">
                ระดับความสำคัญ
              </label>
              <select
                id="wl-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as UrgencyLevel)}
                className="w-full min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink focus:outline-none focus:border-amber-rust"
              >
                <option value="urgent">ด่วนมาก (BREAKING)</option>
                <option value="high">สูง (High)</option>
                <option value="normal">ปกติ (Normal)</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="wl-criteria" className="block text-sm font-semibold text-ink mb-1">
              คำสำคัญ / เงื่อนไขคัดกรอง
            </label>
            <input
              id="wl-criteria"
              type="text"
              value={criteria}
              onChange={(e) => setCriteria(e.target.value)}
              placeholder="เช่น reset, quota, neon, CPI, FOMC, XAUUSD"
              className="w-full min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust focus:bg-paper"
            />
          </div>

          <div>
            <label htmlFor="wl-schedule" className="block text-sm font-semibold text-ink mb-1">
              รอบการตรวจสอบ
            </label>
            <select
              id="wl-schedule"
              value={scheduleMode}
              onChange={(e) => setScheduleMode(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink focus:outline-none focus:border-amber-rust"
            >
              <option value="realtime_5m">เรียลไทม์ (ทุก 5 นาที)</option>
              <option value="hourly">ทุก 1 ชั่วโมง</option>
              <option value="scheduled_daily">สรุปรายวัน</option>
              <option value="scheduled_weekly">สรุปรายสัปดาห์</option>
            </select>
          </div>
        </div>

        <div className="pt-3 border-t border-divider flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="touch-target px-4 py-2 border border-divider bg-paper text-ink hover:bg-stone-soft text-sm font-medium cursor-pointer"
          >
            ยกเลิก
          </button>
          <button
            type="submit"
            className="touch-target px-5 py-2 bg-amber-rust text-paper hover:bg-amber-rust-dark text-sm font-semibold cursor-pointer"
          >
            บันทึกกฎแจ้งเตือน
          </button>
        </div>
      </form>
    </dialog>
  );
}
