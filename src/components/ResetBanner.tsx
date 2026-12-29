import { Activity, Clock, ExternalLink, Radar } from 'lucide-react';
import type { AgyStatusResponse } from '../types/radar';
import { AGY_BASE_URL } from '../services/agyApi';
import { formatBangkokDisplay, formatRelativeThai } from '../utils/datetime';

interface ResetBannerProps {
  status: AgyStatusResponse | null;
  agyError: string | null;
}

export function ResetBanner({ status, agyError }: ResetBannerProps) {
  const stats = status?.data?.stats;
  const latest = status?.data?.latest_reset;
  const checks = status?.data?.checks;

  return (
    <section
      aria-label="สรุปสถานะการรีเซ็ตโควต้า Antigravity แบบเรียลไทม์"
      className="bg-stone-soft border border-divider p-4 sm:p-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold tracking-wide text-amber-rust uppercase">
            <Radar className="size-4 shrink-0" aria-hidden="true" />
            <span>เรดาร์โควต้า Antigravity สด (ทุก 5 นาที)</span>
            {checks?.delayed && (
              <span className="px-1.5 py-0.5 bg-amber-rust-soft text-amber-rust-dark normal-case">
                ตรวจเช็กล่าช้าชั่วคราว
              </span>
            )}
          </div>

          {latest ? (
            <p className="text-sm text-ink">
              รีเซ็ตล่าสุด:{' '}
              <strong className="font-semibold">
                {formatBangkokDisplay(latest.announced_at)}
              </strong>{' '}
              <span className="text-ink-muted">
                ({formatRelativeThai(latest.announced_at)})
              </span>
            </p>
          ) : agyError ? (
            <p className="text-sm text-crimson">
              ไม่สามารถเชื่อมต่อ API สดชั่วคราว: {agyError}
            </p>
          ) : (
            <p className="text-sm text-ink-muted">
              กำลังดึงข้อมูลล่าสุดจาก AGY Resets Public API...
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-ink-muted border-t lg:border-t-0 lg:border-l border-divider pt-3 lg:pt-0 lg:pl-6">
          <div>
            <span className="block text-ink-subtle">ห่างจากครั้งล่าสุด</span>
            <span className="text-base font-bold text-ink tabular-nums">
              {stats?.days_since_last !== null && stats?.days_since_last !== undefined
                ? `${stats.days_since_last} วัน`
                : '—'}
            </span>
          </div>
          <div>
            <span className="block text-ink-subtle">ค่ามัธยฐานรอบรีเซ็ต</span>
            <span className="text-base font-bold text-ink tabular-nums">
              {stats?.median_interval_days !== null && stats?.median_interval_days !== undefined
                ? `${stats.median_interval_days} วัน`
                : '—'}
            </span>
          </div>
          <div>
            <span className="flex items-center gap-1 text-ink-subtle">
              <Clock className="size-3" aria-hidden="true" />
              ความเร็วตรวจจับ
            </span>
            <span className="block text-base font-bold text-ink tabular-nums">
              {stats?.median_pickup_minutes !== null && stats?.median_pickup_minutes !== undefined
                ? `${stats.median_pickup_minutes} นาที`
                : '—'}
            </span>
          </div>
          <div>
            <span className="flex items-center gap-1 text-ink-subtle">
              <Activity className="size-3" aria-hidden="true" />
              บันทึกทั้งหมด
            </span>
            <span className="block text-base font-bold text-ink tabular-nums">
              {stats?.total !== undefined ? `${stats.total} ครั้ง` : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* Mandatory plain-text clickable attribution */}
      <div className="mt-3 pt-2.5 border-t border-divider/70 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-subtle">
        <span>
          อัปเดตตัวตรวจจับล่าสุด:{' '}
          {checks?.last_checked_at ? formatBangkokDisplay(checks.last_checked_at) : '—'}
        </span>
        <a
          href={`${AGY_BASE_URL}/`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-medium text-amber-rust hover:text-amber-rust-dark underline underline-offset-2"
        >
          <span>Data from AGY Resets</span>
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
