const BANGKOK_TZ = 'Asia/Bangkok';

/**
 * Formats an ISO or Date value into an explicit Asia/Bangkok (ICT +07:00) display string.
 * Example: "29 ธ.ค. 2569 · 04:11 น. (ICT)"
 */
export function formatBangkokDisplay(input: string | Date): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    return typeof input === 'string' ? input : '—';
  }

  const datePart = new Intl.DateTimeFormat('th-TH', {
    timeZone: BANGKOK_TZ,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);

  const timePart = new Intl.DateTimeFormat('th-TH', {
    timeZone: BANGKOK_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);

  return `${datePart} · ${timePart} น. (ICT)`;
}

/**
 * Produces a sortable Asia/Bangkok timestamp string: "YYYY-MM-DD HH:mm ICT"
 */
export function formatBangkokSheetStamp(input: string | Date = new Date()): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) {
    return String(input);
  }

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BANGKOK_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute} ICT`;
}

/**
 * Formats today's masthead edition date in Thai Buddhist calendar with Bangkok timezone.
 */
export function formatMastheadDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: BANGKOK_TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);
}

/**
 * Returns true if the given timestamp is within the trailing 24 hours.
 */
export function isWithinLast24Hours(isoTimestamp: string, referenceMs: number = Date.now()): boolean {
  const ts = Date.parse(isoTimestamp);
  if (Number.isNaN(ts)) return false;
  const diff = referenceMs - ts;
  return diff >= -60_000 && diff <= 24 * 60 * 60 * 1000;
}

/**
 * Relative Thai elapsed time label (e.g., "8 ชม. ที่แล้ว", "3 วันก่อน").
 */
export function formatRelativeThai(isoTimestamp: string, referenceMs: number = Date.now()): string {
  const ts = Date.parse(isoTimestamp);
  if (Number.isNaN(ts)) return '';
  const diffMinutes = Math.max(0, Math.round((referenceMs - ts) / 60_000));
  if (diffMinutes < 1) return 'เมื่อสักครู่';
  if (diffMinutes < 60) return `${diffMinutes} นาทีที่แล้ว`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} ชม. ที่แล้ว`;
  const diffDays = Math.round(diffHours / 24);
  if (diffDays < 30) return `${diffDays} วันที่แล้ว`;
  const diffMonths = Math.round(diffDays / 30);
  return `${diffMonths} เดือนที่แล้ว`;
}

/**
 * Parses either an ISO string or a Sheet ICT string ("YYYY-MM-DD HH:mm ICT") into epoch ms.
 */
export function parseAnyTimestampToIso(value: string): string {
  if (!value) return new Date().toISOString();
  const trimmed = value.trim();
  const direct = Date.parse(trimmed);
  if (!Number.isNaN(direct)) {
    return new Date(direct).toISOString();
  }
  // Handle "YYYY-MM-DD HH:mm ICT" or "YYYY-MM-DD HH:mm:ss ICT"
  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::(\d{2}))?/);
  if (match) {
    const sec = match[3] || '00';
    const candidate = `${match[1]}T${match[2]}:${sec}+07:00`;
    const parsed = Date.parse(candidate);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return new Date().toISOString();
}
