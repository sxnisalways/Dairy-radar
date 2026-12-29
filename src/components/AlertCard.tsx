import {
  CheckCircle2,
  Circle,
  ExternalLink,
  Pin,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import { CATEGORY_META, type AlertItem, type FeedbackValue } from '../types/radar';
import { formatBangkokDisplay, formatRelativeThai } from '../utils/datetime';

interface AlertCardProps {
  alert: AlertItem;
  isLead?: boolean;
  onOpen: (alert: AlertItem) => void;
  onToggleRead: (alertId: string) => void;
  onTogglePin: (alertId: string) => void;
  onFeedback: (alert: AlertItem, value: Exclude<FeedbackValue, ''>) => void;
}

export function AlertCard({
  alert,
  isLead = false,
  onOpen,
  onToggleRead,
  onTogglePin,
  onFeedback,
}: AlertCardProps) {
  const isUnread = alert.Status === 'unread';
  const isBreaking = alert.Urgency === 'urgent';
  const tags = alert.Tags
    ? alert.Tags.split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 4)
    : [];

  return (
    <article
      className={`border-b border-divider transition-colors ${
        isLead
          ? 'bg-stone-soft/55 p-5 sm:p-7 border-t-2 border-t-ink border-x border-x-divider'
          : 'py-5 px-1 sm:px-2'
      } ${isUnread ? '' : 'opacity-85'}`}
    >
      {/* Meta Row */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs mb-2.5">
        {isLead && (
          <span className="font-semibold uppercase tracking-wider text-ink bg-stone-warm px-2 py-0.5 border border-divider">
            ข่าวเด่นหน้าหนึ่ง
          </span>
        )}
        {isBreaking && (
          <span className="px-2 py-0.5 bg-crimson text-paper font-bold uppercase tracking-wider text-[11px]">
            BREAKING
          </span>
        )}
        <span className="px-2 py-0.5 border border-divider bg-paper text-ink font-medium">
          {CATEGORY_META[alert.Category].label}
        </span>
        {isUnread && (
          <span className="inline-flex items-center gap-1 text-amber-rust font-semibold">
            <span className="size-2 rounded-full bg-amber-rust" aria-hidden="true" />
            ยังไม่อ่าน
          </span>
        )}
        <span className="text-ink-subtle">
          {formatBangkokDisplay(alert.ISO_Timestamp)}
        </span>
        <span className="text-ink-subtle hidden sm:inline">
          ({formatRelativeThai(alert.ISO_Timestamp)})
        </span>
        {alert.origin === 'seed' && (
          <span className="text-[11px] px-1.5 py-0.5 bg-stone-warm text-ink-muted border border-divider">
            ตัวอย่างเริ่มต้น
          </span>
        )}
      </div>

      {/* Headline & Summary (click to open Reading Detail Modal) */}
      <button
        type="button"
        onClick={() => onOpen(alert)}
        className="w-full text-left group cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-rust"
      >
        <h2
          className={`editorial-serif font-bold text-ink group-hover:text-amber-rust transition-colors leading-snug ${
            isLead ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-xl'
          }`}
        >
          {alert.Title}
        </h2>
        <p
          className={`mt-2 text-ink-muted whitespace-pre-line ${
            isLead ? 'text-base leading-relaxed' : 'text-sm leading-relaxed line-clamp-3'
          }`}
        >
          {alert.Summary}
        </p>
      </button>

      {/* AI Reason compact teaser on Lead card */}
      {isLead && alert.AI_Reason && (
        <div className="mt-4 px-3.5 py-2.5 bg-paper border-l-2 border-amber-rust text-xs sm:text-sm text-ink-muted flex items-start gap-2">
          <Sparkles className="size-4 text-amber-rust shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            <strong className="text-ink font-semibold">เหตุผลที่ AI คัดข่าวนี้มาให้:</strong>{' '}
            {alert.AI_Reason}
          </span>
        </div>
      )}

      {/* Source & Tags */}
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-ink-subtle">
        <span className="font-medium text-ink-muted">แหล่งข่าว: {alert.Source_Name}</span>
        {tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            {tags.map((tag) => (
              <span
                key={tag}
                className="px-1.5 py-0.5 bg-stone-warm/80 text-ink-muted text-[11px]"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
        {alert.Source_URL && (
          <a
            href={alert.Source_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-amber-rust hover:text-amber-rust-dark underline underline-offset-2"
          >
            <span>ต้นฉบับ</span>
            <ExternalLink className="size-3" aria-hidden="true" />
          </a>
        )}
      </div>

      {/* Touch-friendly 44px Actions Row */}
      <div className="mt-4 pt-3 border-t border-divider/60 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onTogglePin(alert.Alert_ID)}
            aria-pressed={alert.Pinned}
            className={`touch-target px-3 py-2 inline-flex items-center gap-1.5 text-xs font-medium border transition-colors cursor-pointer ${
              alert.Pinned
                ? 'bg-amber-rust-soft border-amber-rust text-amber-rust-dark'
                : 'bg-paper border-divider text-ink-muted hover:text-ink hover:bg-stone-soft'
            }`}
          >
            <Pin className={`size-4 ${alert.Pinned ? 'fill-current' : ''}`} aria-hidden="true" />
            <span>{alert.Pinned ? 'ปักหมุดแล้ว' : 'ปักหมุด'}</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleRead(alert.Alert_ID)}
            aria-pressed={!isUnread}
            className={`touch-target px-3 py-2 inline-flex items-center gap-1.5 text-xs font-medium border transition-colors cursor-pointer ${
              isUnread
                ? 'bg-paper border-divider text-ink hover:bg-stone-soft'
                : 'bg-stone-warm border-divider text-ink-muted hover:text-ink'
            }`}
          >
            {isUnread ? (
              <Circle className="size-4 text-amber-rust" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="size-4 text-forest" aria-hidden="true" />
            )}
            <span>{isUnread ? 'ทำเครื่องหมายอ่านแล้ว' : 'อ่านแล้ว'}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onFeedback(alert, 'like')}
            aria-pressed={alert.Feedback === 'like'}
            className={`touch-target px-3 py-2 inline-flex items-center gap-1.5 text-xs font-medium border transition-colors cursor-pointer ${
              alert.Feedback === 'like'
                ? 'bg-forest-soft border-forest text-forest font-semibold'
                : 'bg-paper border-divider text-ink-muted hover:text-forest hover:border-forest'
            }`}
          >
            <ThumbsUp className="size-4" aria-hidden="true" />
            <span>เก็บแนวนี้ไว้</span>
          </button>

          <button
            type="button"
            onClick={() => onFeedback(alert, 'dislike')}
            aria-pressed={alert.Feedback === 'dislike'}
            className={`touch-target px-3 py-2 inline-flex items-center gap-1.5 text-xs font-medium border transition-colors cursor-pointer ${
              alert.Feedback === 'dislike'
                ? 'bg-crimson-soft border-crimson text-crimson font-semibold'
                : 'bg-paper border-divider text-ink-muted hover:text-crimson hover:border-crimson'
            }`}
          >
            <ThumbsDown className="size-4" aria-hidden="true" />
            <span>ไม่ต้องส่งแนวนี้</span>
          </button>
        </div>
      </div>
    </article>
  );
}
