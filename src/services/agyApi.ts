import type {
  AgyResetEvent,
  AgyResetsResponse,
  AgyStatusResponse,
  AlertItem,
} from '../types/radar';
import { formatBangkokDisplay, formatBangkokSheetStamp, isWithinLast24Hours } from '../utils/datetime';

export const AGY_BASE_URL = 'https://agyresets.com';
export const AGY_STATUS_ENDPOINT = `${AGY_BASE_URL}/api/v1/status`;
export const AGY_RESETS_ENDPOINT = `${AGY_BASE_URL}/api/v1/resets?limit=15`;

function translateTriggerLabel(trigger?: string): string {
  switch (trigger) {
    case 'celebration':
      return 'ฉลอง / ของขวัญพิเศษ';
    case 'product_release':
      return 'เปิดตัวหรือปรับโมเดล';
    case 'outage_recovery':
      return 'ชดเชยหลังระบบขัดข้อง';
    case 'scheduled':
      return 'ตามกำหนดการ';
    default:
      return trigger ? trigger.replace(/_/g, ' ') : 'อัปเดตทั่วไป';
  }
}

function deriveHeadline(event: AgyResetEvent): string {
  const modelsText = event.models && event.models.length > 0
    ? event.models.map((m) => m.charAt(0).toUpperCase() + m.slice(1)).join(', ')
    : 'Antigravity';
  const plansText = event.plans && event.plans.length > 0
    ? (event.plans.includes('all') ? 'ผู้ใช้ทุกคน' : event.plans.join(', '))
    : 'ไม่ระบุแผน';
  const firstSentence = event.text.split(/\n+/)[0]?.trim() || '';

  if (firstSentence.length > 0 && firstSentence.length <= 92) {
    return `รีเซ็ตโควต้า ${modelsText} (${plansText}) — ${firstSentence}`;
  }
  return `รีเซ็ตโควต้า ${modelsText} สำหรับ${plansText} (${translateTriggerLabel(event.trigger)})`;
}

function buildTags(event: AgyResetEvent): string {
  const tags = new Set<string>(['Antigravity', 'Quota Reset']);
  event.models?.forEach((m) => tags.add(m));
  if (event.plans?.includes('all')) {
    tags.add('All Users');
  } else {
    event.plans?.forEach((p) => {
      if (p && p !== 'unspecified') tags.add(p);
    });
  }
  if (event.trigger) tags.add(event.trigger);
  return [...tags].join(', ');
}

function buildAiReason(event: AgyResetEvent, isBreaking: boolean): string {
  const parts: string[] = [];
  if (isBreaking) {
    parts.push('ประกาศภายใน 24 ชั่วโมงล่าสุด — จัดเป็นข่าวด่วน (BREAKING) เพื่อให้รีบใช้โควต้าได้คุ้มค่าที่สุด');
  } else {
    parts.push('บันทึกประวัติการรีเซ็ตโควต้าจากแหล่งข้อมูลสาธารณะที่ตรวจสอบยืนยันแล้ว');
  }
  if (event.source?.author) {
    parts.push(`ต้นทางโดย @${event.source.author}`);
  }
  if (event.sources && event.sources.length > 1) {
    parts.push(`ยืนยันซ้ำจาก ${event.sources.length} โพสต์`);
  }
  if (event.note) {
    parts.push(`หมายเหตุ: ${event.note}`);
  }
  return parts.join(' · ');
}

export function mapAgyResetToAlert(event: AgyResetEvent): AlertItem {
  const isBreaking = isWithinLast24Hours(event.announced_at);
  const author = event.source?.author || 'agyresets';
  const sourceUrl = event.source?.url || AGY_BASE_URL;

  return {
    Alert_ID: `agy-${event.id}`,
    Timestamp_ICT: formatBangkokSheetStamp(event.announced_at),
    ISO_Timestamp: event.announced_at,
    Category: 'antigravity',
    Urgency: isBreaking ? 'urgent' : 'high',
    Title: deriveHeadline(event),
    Summary: event.text.trim(),
    Tags: buildTags(event),
    Source_Name: `AGY Resets (@${author})`,
    Source_URL: sourceUrl,
    AI_Reason: buildAiReason(event, isBreaking),
    Status: 'unread',
    Pinned: false,
    Feedback: '',
    origin: 'agy_live',
    rawAuthor: author,
    rawTrigger: translateTriggerLabel(event.trigger),
    rawModels: event.models ?? [],
    rawPlans: event.plans ?? [],
    echoCount: event.sources ? Math.max(0, event.sources.length - 1) : 0,
  };
}

export interface AgyBundleResult {
  status: AgyStatusResponse;
  resets: AlertItem[];
  fetchedAtDisplay: string;
}

export async function fetchAgyLiveBundle(signal?: AbortSignal): Promise<AgyBundleResult> {
  const [statusRes, resetsRes] = await Promise.all([
    fetch(AGY_STATUS_ENDPOINT, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    }),
    fetch(AGY_RESETS_ENDPOINT, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal,
    }),
  ]);

  if (!statusRes.ok) {
    throw new Error(`AGY status API error: HTTP ${statusRes.status}`);
  }
  if (!resetsRes.ok) {
    throw new Error(`AGY resets API error: HTTP ${resetsRes.status}`);
  }

  const statusJson = (await statusRes.json()) as AgyStatusResponse;
  const resetsJson = (await resetsRes.json()) as AgyResetsResponse;

  const list = Array.isArray(resetsJson.data) ? resetsJson.data : [];
  const mapped = list.map(mapAgyResetToAlert);

  return {
    status: statusJson,
    resets: mapped,
    fetchedAtDisplay: formatBangkokDisplay(new Date()),
  };
}
