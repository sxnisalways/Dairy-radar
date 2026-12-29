import { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Database,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  ToggleLeft,
  ToggleRight,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import {
  CATEGORY_META,
  CENTRAL_SHEET_ID,
  CENTRAL_SHEET_URL,
  type WatchlistRule,
} from '../types/radar';
import { AGY_BASE_URL } from '../services/agyApi';
import { fetchFromAppsScript, isValidAppsScriptUrl } from '../services/sheetsSync';

interface SettingsTabProps {
  watchlist: WatchlistRule[];
  onOpenNewWatchlist: () => void;
  onToggleWatchlist: (watchId: string) => void;
  onDeleteWatchlist: (watchId: string) => void;
  appsScriptUrl: string;
  onSaveAppsScriptUrl: (url: string) => void;
  onSyncNow: () => void;
  onResetLocalCache: () => void;
}

const SCHEDULE_LABELS: Record<string, string> = {
  realtime_5m: 'เรียลไทม์ (5 นาที)',
  hourly: 'ทุก 1 ชั่วโมง',
  scheduled_daily: 'สรุปรายวัน',
  scheduled_weekly: 'สรุปรายสัปดาห์',
};

export function SettingsTab({
  watchlist,
  onOpenNewWatchlist,
  onToggleWatchlist,
  onDeleteWatchlist,
  appsScriptUrl,
  onSaveAppsScriptUrl,
  onSyncNow,
  onResetLocalCache,
}: SettingsTabProps) {
  const [urlInput, setUrlInput] = useState(appsScriptUrl);
  const [testState, setTestState] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState('');

  useEffect(() => {
    setUrlInput(appsScriptUrl);
  }, [appsScriptUrl]);

  const handleSaveUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      onSaveAppsScriptUrl('');
      setTestState('idle');
      setTestMessage('ล้าง URL แล้ว — กลับสู่โหมด AGY Live + แคชภายในเครื่อง');
      return;
    }
    if (!isValidAppsScriptUrl(trimmed)) {
      setTestState('error');
      setTestMessage('URL ต้องขึ้นต้นด้วย https:// และอยู่บนโดเมน google.com (เช่น script.google.com/macros/s/.../exec)');
      return;
    }
    onSaveAppsScriptUrl(trimmed);
    setTestState('ok');
    setTestMessage('บันทึก Web App URL ลง localStorage แล้ว กด "ทดสอบการเชื่อมต่อ" เพื่อยืนยันข้อมูล');
  };

  const handleTestConnection = async () => {
    const trimmed = urlInput.trim();
    if (!isValidAppsScriptUrl(trimmed)) {
      setTestState('error');
      setTestMessage('กรุณากรอก Google Apps Script Web App URL ให้ถูกต้องก่อนทดสอบ');
      return;
    }

    setTestState('testing');
    setTestMessage('กำลังทดสอบการเชื่อมต่อกับ Google Apps Script...');
    try {
      const data = await fetchFromAppsScript(trimmed);
      onSaveAppsScriptUrl(trimmed);
      setTestState('ok');
      setTestMessage(
        `เชื่อมต่อสำเร็จ! พบ Alerts_Feed ${data.alerts.length} แถว · AI_Preferences ${data.preferences.length} กฎ · Watchlist_Rules ${data.watchlist.length} กฎ`
      );
      onSyncNow();
    } catch (err) {
      setTestState('error');
      setTestMessage(
        err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อ URL ที่ระบุได้'
      );
    }
  };

  return (
    <div className="space-y-6">
      {/* Watchlist Rules Manager */}
      <section className="bg-paper border border-divider p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-rust flex items-center gap-1.5">
              <Bell className="size-3.5" aria-hidden="true" />
              <span>Watchlist_Rules</span>
            </p>
            <h2 className="editorial-serif text-2xl font-bold text-ink mt-0.5">
              กฎดักข่าวและการแจ้งเตือน
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenNewWatchlist}
            className="touch-target px-4 py-2 bg-amber-rust text-paper hover:bg-amber-rust-dark text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>+ ตั้งดักข่าว</span>
          </button>
        </div>

        {watchlist.length === 0 ? (
          <div className="p-8 text-center border border-dashed border-divider text-sm text-ink-muted bg-stone-soft/40">
            ยังไม่มีกฎดักข่าว กด &ldquo;+ ตั้งดักข่าว&rdquo; เพื่อเริ่มต้น
          </div>
        ) : (
          <ul className="divide-y divide-divider border border-divider">
            {watchlist.map((rule) => (
              <li
                key={rule.Watch_ID}
                className={`p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                  rule.Active ? 'bg-paper' : 'bg-stone-soft/60 opacity-65'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`px-2 py-0.5 font-bold uppercase text-[11px] ${
                        rule.Priority === 'urgent'
                          ? 'bg-crimson text-paper'
                          : rule.Priority === 'high'
                            ? 'bg-amber-rust text-paper'
                            : 'bg-stone-warm text-ink'
                      }`}
                    >
                      {rule.Priority === 'urgent' ? 'BREAKING' : rule.Priority.toUpperCase()}
                    </span>
                    <span className="px-2 py-0.5 border border-divider bg-stone-soft text-ink">
                      {CATEGORY_META[rule.Category].label}
                    </span>
                    <span className="text-ink-subtle">
                      รอบเช็ก: {SCHEDULE_LABELS[rule.Schedule_Mode] ?? rule.Schedule_Mode}
                    </span>
                  </div>
                  <h3 className="editorial-serif text-base font-bold text-ink">{rule.Title}</h3>
                  <p className="text-xs text-ink-muted">คำสำคัญ: {rule.Filter_Criteria}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleWatchlist(rule.Watch_ID)}
                    aria-pressed={rule.Active}
                    className="touch-target px-3 py-1.5 inline-flex items-center gap-1.5 border border-divider bg-stone-soft hover:bg-stone-warm text-xs font-medium text-ink cursor-pointer"
                  >
                    {rule.Active ? (
                      <>
                        <ToggleRight className="size-5 text-forest" aria-hidden="true" />
                        <span>เปิดใช้</span>
                      </>
                    ) : (
                      <>
                        <ToggleLeft className="size-5 text-ink-subtle" aria-hidden="true" />
                        <span>ปิดพัก</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteWatchlist(rule.Watch_ID)}
                    aria-label={`ลบกฎดักข่าว ${rule.Title}`}
                    className="touch-target px-3 py-1.5 inline-flex items-center justify-center border border-divider bg-paper hover:bg-crimson-soft hover:border-crimson hover:text-crimson text-ink-muted cursor-pointer"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Google Sheets 2-Way Sync Settings */}
      <section className="bg-stone-soft border border-divider p-5 sm:p-6 space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-rust flex items-center gap-1.5">
            <Database className="size-3.5" aria-hidden="true" />
            <span>Track B · Google Sheets 2-Way Sync</span>
          </p>
          <h2 className="editorial-serif text-2xl font-bold text-ink mt-0.5">
            เชื่อมต่อ Google Apps Script Web App
          </h2>
          <p className="text-sm text-ink-muted mt-1">
            เชื่อมต่อกับสเปรดชีตกลาง{' '}
            <a
              href={CENTRAL_SHEET_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-rust font-medium underline underline-offset-2 inline-flex items-center gap-1"
            >
              <span>The Daily Radar</span>
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>{' '}
            (ID: <code className="text-xs bg-stone-warm px-1 py-0.5">{CENTRAL_SHEET_ID}</code>) หากยังไม่วาง URL ระบบจะทำงานด้วย AGY Resets API สด + แคชบนอุปกรณ์อัตโนมัติ
          </p>
        </div>

        <form onSubmit={handleSaveUrl} className="space-y-3">
          <div>
            <label htmlFor="gas-url" className="block text-sm font-semibold text-ink mb-1">
              Google Apps Script Web App URL
            </label>
            <input
              id="gas-url"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="w-full min-h-[44px] px-3 py-2 bg-paper border border-divider text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              className="touch-target px-4 py-2 bg-ink text-paper hover:bg-amber-rust text-sm font-semibold cursor-pointer"
            >
              บันทึก URL
            </button>

            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testState === 'testing'}
              className="touch-target px-4 py-2 bg-amber-rust text-paper hover:bg-amber-rust-dark text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`size-4 ${testState === 'testing' ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>ทดสอบการเชื่อมต่อ</span>
            </button>

            {urlInput && (
              <button
                type="button"
                onClick={() => {
                  setUrlInput('');
                  onSaveAppsScriptUrl('');
                  setTestState('idle');
                  setTestMessage('ล้าง URL แล้ว — กลับสู่โหมดภายในเครื่อง');
                }}
                className="touch-target px-3.5 py-2 border border-divider bg-paper text-ink-muted hover:text-ink text-xs font-medium cursor-pointer"
              >
                ล้าง URL
              </button>
            )}
          </div>
        </form>

        {testMessage && (
          <div
            role="status"
            className={`p-3 border text-xs sm:text-sm flex items-start gap-2 ${
              testState === 'ok'
                ? 'bg-forest-soft border-forest text-forest'
                : testState === 'error'
                  ? 'bg-crimson-soft border-crimson text-crimson'
                  : 'bg-paper border-divider text-ink'
            }`}
          >
            {testState === 'ok' ? (
              <CheckCircle2 className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : testState === 'error' ? (
              <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{testMessage}</span>
          </div>
        )}

        <div className="pt-3 border-t border-divider/80 text-xs text-ink-muted space-y-1.5">
          <p className="font-semibold text-ink">วิธีติดตั้ง apps-script/Code.gs (5 ขั้นตอน):</p>
          <ol className="list-decimal list-inside space-y-1 leading-relaxed">
            <li>เปิดสเปรดชีต The Daily Radar แล้วไปที่ Extensions → Apps Script</li>
            <li>วางโค้ดจากไฟล์ <code className="bg-stone-warm px-1">apps-script/Code.gs</code> ใน repo นี้</li>
            <li>(ตัวเลือก) เพิ่ม Script Properties: <code className="bg-stone-warm px-1">TELEGRAM_BOT_TOKEN</code> และ <code className="bg-stone-warm px-1">TELEGRAM_CHAT_ID</code></li>
            <li>Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone)</li>
            <li>ตั้ง Time-driven Trigger ให้ฟังก์ชัน <code className="bg-stone-warm px-1">pollAgyResetsToSheet</code> ทำงานทุก 5 หรือ 10 นาที</li>
          </ol>
        </div>
      </section>

      {/* Attribution & Local Reset */}
      <section className="bg-paper border border-divider p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-ink-muted">
        <div className="space-y-1">
          <p className="font-semibold text-ink">ข้อมูลและลิขสิทธิ์</p>
          <p>
            เรดาร์โควต้า Antigravity:{' '}
            <a
              href={`${AGY_BASE_URL}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-rust font-medium underline underline-offset-2"
            >
              Data from AGY Resets
            </a>
          </p>
        </div>

        <button
          type="button"
          onClick={onResetLocalCache}
          className="touch-target px-3.5 py-2 inline-flex items-center gap-1.5 border border-divider bg-stone-soft hover:bg-stone-warm text-ink font-medium cursor-pointer"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          <span>รีเซ็ตแคชบนเครื่อง</span>
        </button>
      </section>
    </div>
  );
}
