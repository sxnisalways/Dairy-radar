import { useEffect, useRef } from 'react';
import {
  CheckCircle2,
  Circle,
  ExternalLink,
  Pin,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  X,
} from 'lucide-react';
import { CATEGORY_META, type AlertItem, type FeedbackValue } from '../types/radar';
import { formatBangkokDisplay, formatRelativeThai } from '../utils/datetime';

interface ReadingModalProps {
  alert: AlertItem | null;
  onClose: () => void;
  onToggleRead: (alertId: string) => void;
  onTogglePin: (alertId: string) => void;
  onFeedback: (alert: AlertItem, value: Exclude<FeedbackValue, ''>) => void;
}

export function ReadingModal({
  alert,
  onClose,
  onToggleRead,
  onTogglePin,
  onFeedback,
}: ReadingModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (alert) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [alert]);

  // Fallback light-dismiss for browsers without <dialog closedby="any">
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
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const tags = alert?.Tags
    ? alert.Tags.split(',')
        .map((t) => t.trim())
        .filter(Boolean)
    : [];

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="reading-modal-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
    >
      {alert && (
        <div className="p-5 sm:p-8 space-y-5">
          {/* Header & Close Button */}
          <div className="flex items-start justify-between gap-4 pb-4 border-b border-divider">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {alert.Urgency === 'urgent' && (
                <span className="px-2 py-0.5 bg-crimson text-paper font-bold uppercase tracking-wider text-[11px]">
                  BREAKING
                </span>
              )}
              <span className="px-2 py-0.5 border border-divider bg-stone-soft text-ink font-medium">
                {CATEGORY_META[alert.Category].label}
              </span>
              <span className="text-ink-subtle">
                {formatBangkokDisplay(alert.ISO_Timestamp)} ({formatRelativeThai(alert.ISO_Timestamp)})
              </span>
            </div>

            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label="ปิดหน้าต่างอ่านข่าว"
              autoFocus
              className="touch-target shrink-0 inline-flex items-center justify-center border border-divider bg-stone-soft text-ink hover:bg-stone-warm transition-colors cursor-pointer"
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>

          {/* Headline */}
          <div>
            <h1
              id="reading-modal-title"
              className="editorial-serif text-2xl sm:text-3xl font-bold text-ink leading-snug"
            >
              {alert.Title}
            </h1>
            <p className="mt-2 text-xs text-ink-muted">
              แหล่งข่าว: <strong className="text-ink">{alert.Source_Name}</strong>
              {alert.origin === 'agy_live' && ' · ดึงสดจาก AGY Resets Public API'}
              {alert.origin === 'seed' && ' · ข้อมูลตัวอย่างเริ่มต้น'}
              {alert.origin === 'google_sheet' && ' · ซิงก์จาก Google Sheets'}
              {alert.echoCount && alert.echoCount > 0
                ? ` · ยืนยันซ้ำจาก ${alert.echoCount + 1} แหล่ง`
                : ''}
            </p>
          </div>

          {/* Full Narrative */}
          <div className="text-base text-ink leading-relaxed whitespace-pre-line border-y border-divider/70 py-5">
            {alert.Summary}
          </div>

          {/* AI Reason Callout Box */}
          <div className="bg-stone-soft border border-divider border-l-4 border-l-amber-rust p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-rust">
              <Sparkles className="size-4" aria-hidden="true" />
              <span>เหตุผลที่ AI คัดข่าวนี้มาให้</span>
            </div>
            <p className="text-sm text-ink leading-relaxed">
              {alert.AI_Reason || 'คัดเลือกตามหัวข้อและกฎแจ้งเตือนที่เปิดใช้งานอยู่'}
            </p>
          </div>

          {/* Structured AGY Metadata if available */}
          {(alert.rawTrigger || (alert.rawModels && alert.rawModels.length > 0)) && (
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-stone-soft/60 border border-divider p-3.5">
              {alert.rawModels && alert.rawModels.length > 0 && (
                <div>
                  <dt className="text-ink-subtle">โมเดลที่เกี่ยวข้อง</dt>
                  <dd className="font-semibold text-ink mt-0.5">
                    {alert.rawModels.join(', ')}
                  </dd>
                </div>
              )}
              {alert.rawPlans && alert.rawPlans.length > 0 && (
                <div>
                  <dt className="text-ink-subtle">แผนผู้ใช้</dt>
                  <dd className="font-semibold text-ink mt-0.5">
                    {alert.rawPlans.join(', ')}
                  </dd>
                </div>
              )}
              {alert.rawTrigger && (
                <div>
                  <dt className="text-ink-subtle">ประเภทประกาศ</dt>
                  <dd className="font-semibold text-ink mt-0.5">{alert.rawTrigger}</dd>
                </div>
              )}
            </dl>
          )}

          {/* Tags */}
          {tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2.5 py-1 bg-stone-warm text-ink-muted text-xs font-medium"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}

          {/* Direct External Link & Actions */}
          <div className="pt-4 border-t border-divider flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onTogglePin(alert.Alert_ID)}
                className={`touch-target px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-medium border cursor-pointer ${
                  alert.Pinned
                    ? 'bg-amber-rust-soft border-amber-rust text-amber-rust-dark'
                    : 'bg-paper border-divider text-ink hover:bg-stone-soft'
                }`}
              >
                <Pin className={`size-4 ${alert.Pinned ? 'fill-current' : ''}`} aria-hidden="true" />
                <span>{alert.Pinned ? 'ปักหมุดแล้ว' : 'ปักหมุด'}</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleRead(alert.Alert_ID)}
                className="touch-target px-3.5 py-2 inline-flex items-center gap-1.5 text-xs font-medium border border-divider bg-paper text-ink hover:bg-stone-soft cursor-pointer"
              >
                {alert.Status === 'unread' ? (
                  <Circle className="size-4 text-amber-rust" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="size-4 text-forest" aria-hidden="true" />
                )}
                <span>{alert.Status === 'unread' ? 'อ่านแล้ว' : 'ทำเป็นยังไม่อ่าน'}</span>
              </button>

              <button
                type="button"
                onClick={() => onFeedback(alert, 'like')}
                className={`touch-target px-3 py-2 inline-flex items-center gap-1.5 text-xs font-medium border cursor-pointer ${
                  alert.Feedback === 'like'
                    ? 'bg-forest-soft border-forest text-forest font-semibold'
                    : 'bg-paper border-divider text-ink-muted hover:text-forest'
                }`}
              >
                <ThumbsUp className="size-4" aria-hidden="true" />
                <span>เก็บแนวนี้ไว้</span>
              </button>

              <button
                type="button"
                onClick={() => onFeedback(alert, 'dislike')}
                className={`touch-target px-3 py-2 inline-flex items-center gap-1.5 text-xs font-medium border cursor-pointer ${
                  alert.Feedback === 'dislike'
                    ? 'bg-crimson-soft border-crimson text-crimson font-semibold'
                    : 'bg-paper border-divider text-ink-muted hover:text-crimson'
                }`}
              >
                <ThumbsDown className="size-4" aria-hidden="true" />
                <span>ไม่ต้องส่งแนวนี้</span>
              </button>
            </div>

            {alert.Source_URL && (
              <a
                href={alert.Source_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="touch-target px-4 py-2 inline-flex items-center justify-center gap-2 bg-ink text-paper hover:bg-amber-rust transition-colors text-xs font-semibold shrink-0"
              >
                <span>เปิดแหล่งข่าวต้นฉบับ</span>
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </a>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}
