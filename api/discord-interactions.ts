type HeaderValue = string | string[] | undefined;

type ApiRequest = {
  method?: string;
  body?: unknown;
  rawBody?: string | Uint8Array;
  headers?: Record<string, HeaderValue>;
  [Symbol.asyncIterator]?: () => AsyncIterator<unknown>;
  on?: (event: string, listener: (...args: unknown[]) => void) => void;
};

type ApiResponse = {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
};

interface CryptoKeyObject {
  readonly type: string;
}

interface NodeCryptoModule {
  createPublicKey: (key: {
    key: Uint8Array;
    format: 'der';
    type: 'spki';
  }) => CryptoKeyObject;
  verify: (
    algorithm: null,
    data: Uint8Array,
    key: CryptoKeyObject,
    signature: Uint8Array
  ) => boolean;
}

interface AgyResetEntry {
  id?: string;
  announced_at?: string;
  models?: string[];
  plans?: string[];
  trigger?: string;
  text?: string;
  source?: {
    url?: string;
    author?: string;
  };
}

interface AgyStatusPayload {
  data?: {
    latest_reset?: AgyResetEntry | null;
    stats?: {
      total?: number | null;
      last_reset_at?: string | null;
      days_since_last?: number | null;
      avg_interval_days?: number | null;
      median_interval_days?: number | null;
    };
  };
}

interface DiscordOption {
  name?: string;
  type?: number;
  value?: unknown;
}

interface DiscordInteractionPayload {
  type?: number;
  data?: {
    name?: string;
    options?: DiscordOption[];
  };
}

export const config = {
  api: {
    bodyParser: false,
  },
};

const LIVE_APP_URL = 'https://daily-radar-sepia.vercel.app';
const AGY_RESETS_STATUS_URL = 'https://agyresets.com/api/v1/status';
const AGY_SITE_URL = 'https://agyresets.com/';
const ED25519_SPKI_PREFIX_HEX = '302a300506032b6570032100';
const WEBHOOK_URL_REGEX = /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+$/;
const MAX_BODY_BYTES = 1024 * 1024;
const AGY_FETCH_TIMEOUT_MS = 2400;
const SIDE_EFFECT_TIMEOUT_MS = 1800;
const EPHEMERAL_FLAG = 64;

const CATEGORY_LABELS: Record<string, string> = {
  science: '🧪 ไอเดียคลิปวิทย์',
  antigravity: '🤖 Antigravity & AI',
  gold: '🪙 ทองคำ & ข่าวแดง',
  general: '📰 ทั่วไป',
};

let cachedCryptoModule: NodeCryptoModule | null = null;

async function loadNodeCrypto(): Promise<NodeCryptoModule> {
  if (cachedCryptoModule) return cachedCryptoModule;
  const specifier = 'node:crypto';
  const mod = (await import(specifier)) as unknown as NodeCryptoModule;
  cachedCryptoModule = mod;
  return mod;
}

function getEnvVar(name: string): string {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  const val = proc?.env?.[name];
  return typeof val === 'string' ? val.trim() : '';
}

function getHeader(req: ApiRequest, name: string): string {
  const headers = req.headers;
  if (!headers) return '';
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === target) {
      if (typeof value === 'string') return value.trim();
      if (Array.isArray(value) && typeof value[0] === 'string') {
        return value[0].trim();
      }
      return '';
    }
  }
  return '';
}

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(hex)) {
    return null;
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function toUint8Array(chunk: unknown): Uint8Array {
  if (chunk instanceof Uint8Array) return chunk;
  if (typeof chunk === 'string') return new TextEncoder().encode(chunk);
  if (chunk instanceof ArrayBuffer) return new Uint8Array(chunk);
  return new TextEncoder().encode(String(chunk ?? ''));
}

async function readRawBodyBytes(req: ApiRequest): Promise<Uint8Array> {
  if (typeof req[Symbol.asyncIterator] === 'function') {
    const chunks: Uint8Array[] = [];
    let total = 0;
    for await (const chunk of req as AsyncIterable<unknown>) {
      const part = toUint8Array(chunk);
      total += part.length;
      if (total > MAX_BODY_BYTES) {
        throw new Error('Request body exceeds limit');
      }
      chunks.push(part);
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const part of chunks) {
      merged.set(part, offset);
      offset += part.length;
    }
    return merged;
  }

  if (typeof req.on === 'function') {
    return await new Promise<Uint8Array>((resolve, reject) => {
      const chunks: Uint8Array[] = [];
      let total = 0;
      req.on?.('data', (chunk: unknown) => {
        const part = toUint8Array(chunk);
        total += part.length;
        if (total > MAX_BODY_BYTES) {
          reject(new Error('Request body exceeds limit'));
          return;
        }
        chunks.push(part);
      });
      req.on?.('end', () => {
        const merged = new Uint8Array(total);
        let offset = 0;
        for (const part of chunks) {
          merged.set(part, offset);
          offset += part.length;
        }
        resolve(merged);
      });
      req.on?.('error', (err: unknown) => {
        reject(err instanceof Error ? err : new Error('Failed to read body'));
      });
    });
  }

  if (req.rawBody !== undefined) {
    return toUint8Array(req.rawBody);
  }
  if (typeof req.body === 'string' || req.body instanceof Uint8Array) {
    return toUint8Array(req.body);
  }
  if (req.body && typeof req.body === 'object') {
    return new TextEncoder().encode(JSON.stringify(req.body));
  }
  return new Uint8Array(0);
}

async function verifyDiscordSignature(
  publicKeyHex: string,
  signatureHex: string,
  timestamp: string,
  rawBodyBytes: Uint8Array
): Promise<boolean> {
  if (!/^[0-9a-fA-F]{64}$/.test(publicKeyHex)) return false;
  if (!/^[0-9a-fA-F]{128}$/.test(signatureHex)) return false;
  if (!timestamp) return false;

  const prefixBytes = hexToBytes(ED25519_SPKI_PREFIX_HEX);
  const pubKeyBytes = hexToBytes(publicKeyHex);
  const sigBytes = hexToBytes(signatureHex);
  if (!prefixBytes || !pubKeyBytes || !sigBytes) return false;

  const spkiDer = concatBytes(prefixBytes, pubKeyBytes);
  const messageBytes = concatBytes(new TextEncoder().encode(timestamp), rawBodyBytes);

  try {
    const cryptoMod = await loadNodeCrypto();
    const publicKey = cryptoMod.createPublicKey({
      key: spkiDer,
      format: 'der',
      type: 'spki',
    });
    return cryptoMod.verify(null, messageBytes, publicKey, sigBytes);
  } catch {
    return false;
  }
}

function formatIctDateTime(isoOrDate?: string | Date | null): string {
  const date = isoOrDate ? new Date(isoOrDate) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  return (
    new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(safeDate) + ' น. (ICT)'
  );
}

function truncate(text: string, maxLen: number): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

function getStringOption(options: DiscordOption[] | undefined, name: string): string {
  if (!Array.isArray(options)) return '';
  const match = options.find((opt) => opt?.name === name);
  return typeof match?.value === 'string' ? match.value.trim() : '';
}

function isValidAppsScriptUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'script.google.com' ||
        parsed.hostname.endsWith('.googleusercontent.com') ||
        parsed.hostname.endsWith('.google.com'))
    );
  } catch {
    return false;
  }
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

async function handleCheckCommand(): Promise<Record<string, unknown>> {
  try {
    const apiRes = await fetchWithTimeout(
      AGY_RESETS_STATUS_URL,
      {
        method: 'GET',
        headers: { Accept: 'application/json' },
      },
      AGY_FETCH_TIMEOUT_MS
    );

    if (!apiRes.ok) {
      throw new Error(`HTTP ${apiRes.status}`);
    }

    const payload = (await apiRes.json()) as AgyStatusPayload;
    const latest = payload.data?.latest_reset ?? null;
    const stats = payload.data?.stats;

    const resetIso = latest?.announced_at || stats?.last_reset_at || null;
    const resetMs = resetIso ? Date.parse(resetIso) : Number.NaN;
    const isBreaking =
      !Number.isNaN(resetMs) && Date.now() - resetMs <= 24 * 60 * 60 * 1000;

    const daysSince =
      typeof stats?.days_since_last === 'number'
        ? `${Number(stats.days_since_last.toFixed(1))} วัน`
        : '—';
    const medianInterval =
      typeof stats?.median_interval_days === 'number'
        ? `${Number(stats.median_interval_days.toFixed(1))} วัน`
        : '—';

    const modelsText =
      Array.isArray(latest?.models) && latest.models.length > 0
        ? latest.models.join(', ')
        : '';
    const plansText =
      Array.isArray(latest?.plans) && latest.plans.length > 0
        ? latest.plans.join(', ')
        : '';
    const summaryText = latest?.text
      ? truncate(latest.text, 500)
      : 'ยังไม่มีรายละเอียดเพิ่มเติมของรอบรีเซ็ตล่าสุด';

    const fields: Array<{ name: string; value: string; inline?: boolean }> = [
      {
        name: 'รีเซ็ตล่าสุด (ICT)',
        value: resetIso ? formatIctDateTime(resetIso) : 'ไม่ทราบเวลา',
        inline: true,
      },
      {
        name: 'ผ่านมาแล้ว',
        value: daysSince,
        inline: true,
      },
      {
        name: 'ค่ามัธยฐานรอบรีเซ็ต',
        value: medianInterval,
        inline: true,
      },
    ];

    if (modelsText || plansText) {
      fields.push({
        name: 'รุ่นโมเดล / แพลน',
        value: truncate(
          [modelsText, plansText ? `(${plansText})` : ''].filter(Boolean).join(' '),
          256
        ),
        inline: false,
      });
    }

    const descriptionParts = [
      isBreaking ? '🚨 **มีการรีเซ็ตใหม่ภายใน 24 ชม. ล่าสุด!**' : 'อัปเดตสถานะรีเซ็ตโควต้า Antigravity ล่าสุด',
      '',
      summaryText,
      '',
      `แหล่งข้อมูล: [Data from AGY Resets](${AGY_SITE_URL}) · [เปิด The Daily Radar](${LIVE_APP_URL})`,
    ];

    return {
      type: 4,
      data: {
        embeds: [
          {
            title: isBreaking
              ? '🚨 รีเซ็ตโควต้า Antigravity ล่าสุด (BREAKING)'
              : '📊 สถานะรีเซ็ตโควต้า Antigravity ล่าสุด',
            description: descriptionParts.join('\n'),
            url: latest?.source?.url || AGY_SITE_URL,
            color: isBreaking ? 0xb91c1c : 0xb45309,
            fields,
            footer: {
              text: 'Data from AGY Resets • agyresets.com',
            },
            timestamp: new Date().toISOString(),
          },
        ],
      },
    };
  } catch {
    return {
      type: 4,
      data: {
        embeds: [
          {
            title: '⚠️ ดึงสถานะจาก AGY Resets ไม่ทันเวลา',
            description:
              'API ปลายทางตอบกลับช้าหรือขัดข้องชั่วคราว กรุณาลอง `/check` อีกครั้งในอีกสักครู่\n\n' +
              `ตรวจสอบโดยตรง: [Data from AGY Resets](${AGY_SITE_URL}) · [เปิด The Daily Radar](${LIVE_APP_URL})`,
            color: 0xb45309,
            footer: {
              text: 'Data from AGY Resets • agyresets.com',
            },
            timestamp: new Date().toISOString(),
          },
        ],
      },
    };
  }
}

async function forwardToAppsScript(payload: Record<string, unknown>): Promise<boolean> {
  const gasUrl = getEnvVar('APPS_SCRIPT_WEBAPP_URL');
  if (!isValidAppsScriptUrl(gasUrl)) return false;

  try {
    const res = await fetchWithTimeout(
      gasUrl,
      {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      },
      SIDE_EFFECT_TIMEOUT_MS
    );
    return res.ok;
  } catch {
    return false;
  }
}

async function echoIdeaToScienceWebhook(
  topic: string,
  categoryLabel: string,
  ictNow: string
): Promise<boolean> {
  const webhookUrl = getEnvVar('DISCORD_WEBHOOK_SCIENCE');
  if (!WEBHOOK_URL_REGEX.test(webhookUrl)) return false;

  try {
    const res = await fetchWithTimeout(
      webhookUrl,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'The Daily Radar',
          embeds: [
            {
              title: '🧪 ไอเดียใหม่จากคำสั่ง /idea',
              description: `${truncate(topic, 1000)}\n\nเปิดแอป: [The Daily Radar](${LIVE_APP_URL})`,
              color: 0xb45309,
              fields: [
                { name: 'หมวดหมู่', value: categoryLabel, inline: true },
                { name: 'เวลา (ICT)', value: ictNow, inline: true },
              ],
              footer: { text: 'The Daily Radar • /idea capture' },
              timestamp: new Date().toISOString(),
            },
          ],
        }),
      },
      SIDE_EFFECT_TIMEOUT_MS
    );
    return res.ok;
  } catch {
    return false;
  }
}

async function handleIdeaCommand(options?: DiscordOption[]): Promise<Record<string, unknown>> {
  const topic = getStringOption(options, 'topic');
  if (!topic) {
    return {
      type: 4,
      data: {
        flags: EPHEMERAL_FLAG,
        content: 'กรุณาระบุหัวข้อไอเดียในตัวเลือก `topic` เช่น `/idea topic: หลุมดำเล็กสุดในจักรวาล`',
      },
    };
  }

  const rawCategory = getStringOption(options, 'category').toLowerCase();
  const normalizedCategory =
    rawCategory === 'antigravity' ||
    rawCategory === 'gold' ||
    rawCategory === 'science' ||
    rawCategory === 'general'
      ? rawCategory
      : 'science';
  const categoryLabel =
    CATEGORY_LABELS[normalizedCategory] ||
    (rawCategory ? truncate(rawCategory, 40) : CATEGORY_LABELS.science);
  const ictNow = formatIctDateTime();
  const hasGas = isValidAppsScriptUrl(getEnvVar('APPS_SCRIPT_WEBAPP_URL'));
  const hasScienceWebhook = WEBHOOK_URL_REGEX.test(getEnvVar('DISCORD_WEBHOOK_SCIENCE'));

  const [sheetSaved, echoed] = await Promise.all([
    hasGas
      ? forwardToAppsScript({
          action: 'upsert_watchlist',
          rule: {
            Watch_ID: `idea-${Date.now()}`,
            Title: truncate(topic, 120),
            Category: normalizedCategory,
            Priority: 'normal',
            Filter_Criteria: truncate(topic, 300),
            Active: true,
            Schedule_Mode: 'manual_idea',
          },
        })
      : Promise.resolve(false),
    hasScienceWebhook
      ? echoIdeaToScienceWebhook(topic, categoryLabel, ictNow)
      : Promise.resolve(false),
  ]);

  const statusNotes: string[] = ['บันทึกใน Discord แล้ว'];
  if (sheetSaved) statusNotes.push('ซิงก์เข้า Google Sheets แล้ว');
  if (echoed) statusNotes.push('ส่งต่อเข้า #🧪-science-ideas แล้ว');

  return {
    type: 4,
    data: {
      embeds: [
        {
          title: '🧪 บันทึกไอเดียเรียบร้อยแล้ว',
          description: `**${truncate(topic, 1000)}**\n\nเปิดดูภาพรวมได้ที่ [The Daily Radar](${LIVE_APP_URL})`,
          color: 0xb45309,
          fields: [
            { name: 'หมวดหมู่', value: categoryLabel, inline: true },
            { name: 'เวลา (ICT)', value: ictNow, inline: true },
            { name: 'สถานะการบันทึก', value: statusNotes.join(' · '), inline: false },
          ],
          footer: {
            text: 'The Daily Radar • /idea',
          },
          timestamp: new Date().toISOString(),
        },
      ],
    },
  };
}

async function handleNoteCommand(options?: DiscordOption[]): Promise<Record<string, unknown>> {
  const text = getStringOption(options, 'text');
  if (!text) {
    return {
      type: 4,
      data: {
        flags: EPHEMERAL_FLAG,
        content: 'กรุณาระบุข้อความโน้ตในตัวเลือก `text` เช่น `/note text: เช็กข่าว CPI คืนวันพุธ`',
      },
    };
  }

  const ictNow = formatIctDateTime();
  const hasGas = isValidAppsScriptUrl(getEnvVar('APPS_SCRIPT_WEBAPP_URL'));
  const sheetSaved = hasGas
    ? await forwardToAppsScript({
        action: 'upsert_watchlist',
        rule: {
          Watch_ID: `note-${Date.now()}`,
          Title: truncate(text, 120),
          Category: 'general',
          Priority: 'normal',
          Filter_Criteria: truncate(text, 300),
          Active: true,
          Schedule_Mode: 'manual_note',
        },
      })
    : false;

  return {
    type: 4,
    data: {
      embeds: [
        {
          title: '📝 จดโน้ตเข้ากล่องข้อความแล้ว',
          description: `${truncate(text, 1500)}\n\n[เปิด The Daily Radar](${LIVE_APP_URL})`,
          color: 0x0f766e,
          fields: [
            { name: 'เวลา (ICT)', value: ictNow, inline: true },
            {
              name: 'การซิงก์',
              value: sheetSaved
                ? 'บันทึกใน Discord + Google Sheets แล้ว'
                : 'บันทึกใน Discord Scratchpad แล้ว',
              inline: true,
            },
          ],
          footer: {
            text: 'The Daily Radar • /note',
          },
          timestamp: new Date().toISOString(),
        },
      ],
    },
  };
}

interface ProjectDirectoryEntry {
  id: string;
  name: string;
  category: 'web' | 'game' | 'content' | 'trading' | 'iot';
  status: 'live' | 'in_progress' | 'complete' | 'planned' | 'paused';
  summary: string;
  latestTask: string;
  commitSha?: string;
  liveUrl?: string;
  repoUrl?: string;
  relayUrl?: string;
}

const PROJECT_STATUS_EMOJI: Record<ProjectDirectoryEntry['status'], string> = {
  live: '🟢',
  in_progress: '🟡',
  complete: '✅',
  planned: '📋',
  paused: '⏸️',
};

const PROJECT_STATUS_LABEL: Record<ProjectDirectoryEntry['status'], string> = {
  live: 'LIVE',
  in_progress: 'IN PROGRESS',
  complete: 'COMPLETE',
  planned: 'PLANNED',
  paused: 'PAUSED',
};

const PROJECT_CATEGORY_LABEL: Record<ProjectDirectoryEntry['category'], string> = {
  web: 'Web/PWA',
  game: 'Game/Roblox',
  content: 'Content',
  trading: 'Trading',
  iot: 'IoT/Hardware',
};

const PROJECTS_DIRECTORY: ProjectDirectoryEntry[] = [
  {
    id: 'proj-01-daily-radar',
    name: 'The Daily Radar',
    category: 'web',
    status: 'live',
    summary: 'ศูนย์รวมเรดาร์ข่าว AI, โควต้า Antigravity, ทองคำ, Discord Hub 12 ห้อง (3 หมวดหมู่) และคลังโปรเจค',
    latestTask: 'TASK-005 PASS',
    commitSha: 'd4454b3',
    liveUrl: 'https://daily-radar-sepia.vercel.app',
    repoUrl: 'https://github.com/sxnisalways/Dairy-radar',
    relayUrl: 'https://drive.google.com/drive/folders/1EQp339r0iigKk5hPTTS59iD23ao3EpzL',
  },
  {
    id: 'proj-02-sxnos',
    name: 'SxnOS v3.0',
    category: 'web',
    status: 'live',
    summary: 'ระบบปฏิบัติการหน้าเว็บส่วนตัว (Personal OS Dashboard)',
    latestTask: 'TASK-005 PASS',
    commitSha: '5b6fe19',
    liveUrl: 'https://sxnos.vercel.app',
    repoUrl: 'https://github.com/sxnisalways/MyOs',
  },
  {
    id: 'proj-03-handwriting-studio',
    name: 'Handwriting Studio',
    category: 'web',
    status: 'live',
    summary: 'เว็บแอปฝึกและแปลงลายมือ พร้อมสติกเกอร์ PNG โปร่งใส 4x/แยกบล็อก, หัวข้อขีดเส้นแดง และ Gemini 2.5 Flash OCR',
    latestTask: 'TASK-008 PASS',
    commitSha: 'bda3d63',
    liveUrl: 'https://handwriting-studio-ten.vercel.app',
    repoUrl: 'https://github.com/sxnisalways/handwriting-studio',
  },
  {
    id: 'proj-04-abyssal-reef-3d',
    name: 'Abyssal Reef 3D',
    category: 'web',
    status: 'live',
    summary: 'ฉากโลกใต้ทะเล 3 มิติแบบอินเทอร์แอกทีฟ',
    latestTask: 'TASK-002 PASS',
    commitSha: '4a4e89a',
    liveUrl: 'https://abyssal-reef-3d.vercel.app',
    repoUrl: 'https://github.com/sxnisalways/abyssal-reef-3d',
  },
  {
    id: 'proj-05-ineedafatcat-3d',
    name: 'Ineedafatcat 3D Studio',
    category: 'web',
    status: 'live',
    summary: 'สตูดิโอ 3D ประจำช่อง Ineedafatcat',
    latestTask: 'TASK-002 PASS',
    commitSha: 'd5ec5e8',
    liveUrl: 'https://ineedafatcat-3d-studio.vercel.app',
    repoUrl: 'https://github.com/sxnisalways/Ineedafatcat3dstudio',
  },
  {
    id: 'proj-06-guesssong',
    name: 'GuessSong 0.5s',
    category: 'web',
    status: 'live',
    summary: 'เกมเว็บทายเพลงจากอินโทร 0.5 วินาที',
    latestTask: 'TASK-004 PASS',
    commitSha: '0e87a68',
    liveUrl: 'https://guessong05s.vercel.app',
    repoUrl: 'https://github.com/sxnisalways/guessong0.5s',
  },
  {
    id: 'proj-07-biomind-terrarium',
    name: 'BioMind Terrarium',
    category: 'web',
    status: 'live',
    summary: 'จำลองระบบนิเวศเทอราเรียมอัจฉริยะแบบอินเทอร์แอกทีฟ',
    latestTask: 'TASK-005 PASS',
    liveUrl: 'https://biomindterrarium.vercel.app',
  },
  {
    id: 'proj-08-christmas-wonderland',
    name: 'Christmas Wonderland',
    category: 'web',
    status: 'live',
    summary: 'เว็บประสบการณ์บรรยากาศคริสต์มาสแบบอินเทอร์แอกทีฟ',
    latestTask: 'v0.16.6+',
  },
  {
    id: 'proj-09-hfm-pretrade-guard',
    name: 'HFM Cent Pre-Trade Guard',
    category: 'trading',
    status: 'live',
    summary: 'เครื่องมือเช็กความเสี่ยงและวินัยก่อนเปิดออเดอร์บัญชี HFM Cent',
    latestTask: 'TASK-002 PASS',
  },
  {
    id: 'proj-10-flashpoint-hotel',
    name: 'Flashpoint Hotel (Roblox)',
    category: 'game',
    status: 'complete',
    summary: 'โปรเจคเกม Roblox แนวโรงแรม Flashpoint',
    latestTask: 'TASK-009 PASS',
  },
  {
    id: 'proj-11-biolab-hatchery',
    name: 'Bio-Lab Hatchery (Roblox)',
    category: 'game',
    status: 'in_progress',
    summary: 'โปรเจคเกม Roblox แนวห้องแล็บฟักไข่สิ่งมีชีวิต',
    latestTask: 'Blueprint',
  },
  {
    id: 'proj-12-solivolve',
    name: 'Solivolve',
    category: 'game',
    status: 'in_progress',
    summary: 'โปรเจคเกม Solivolve อยู่ระหว่างดำเนินงานแก้ไขตาม TASK-003',
    latestTask: 'TASK-003 APPROVED_FIX',
  },
  {
    id: 'proj-13-gold-demo-trader',
    name: 'Gold Demo Trader',
    category: 'trading',
    status: 'live',
    summary: 'ระบบติดตามและวิเคราะห์เทรดทองคำเดโม XAUUSD อัตโนมัติ',
    latestTask: 'Scheduled 09:00/19:00',
  },
  {
    id: 'proj-14-ineedafatcat-radar',
    name: 'Ineedafatcat YouTube & Content Radar',
    category: 'content',
    status: 'live',
    summary: 'เรดาร์ติดตามเทรนด์และไอเดียคลิปวิทย์ประจำช่อง Ineedafatcat',
    latestTask: 'Weekly Sun 10:00',
  },
  {
    id: 'proj-15-amazfit-bip6',
    name: 'Amazfit Bip 6 Ecosystem',
    category: 'iot',
    status: 'live',
    summary: 'ชุดแอปบนสมาร์ตวอทช์ Amazfit Bip 6 รวม 4 แอป Zepp OS',
    latestTask: '4 Zepp OS Apps',
  },
  {
    id: 'proj-16-ai-music-tankg',
    name: 'AI Music Tank-G Studio',
    category: 'iot',
    status: 'planned',
    summary: 'เชื่อมต่อเอฟเฟกต์กีตาร์ Tank-G กับเวิร์กโฟลว์เพลง AI (รอซ่อม PC)',
    latestTask: 'Pending PC Repair',
  },
];

function formatProjectLinks(p: ProjectDirectoryEntry): string {
  const links: string[] = [];
  if (p.liveUrl) links.push(`[เปิดเว็บ](${p.liveUrl})`);
  if (p.repoUrl) links.push(`[GitHub](${p.repoUrl})`);
  if (p.relayUrl) links.push(`[Drive Relay](${p.relayUrl})`);
  return links.join(' · ');
}

function handleProjectCommand(options?: DiscordOption[]): Record<string, unknown> {
  const query = getStringOption(options, 'query');
  const nowIso = new Date().toISOString();

  if (!query) {
    let liveCount = 0;
    let inProgressCount = 0;
    let completeCount = 0;
    let plannedCount = 0;
    for (const p of PROJECTS_DIRECTORY) {
      if (p.status === 'live') liveCount += 1;
      else if (p.status === 'in_progress') inProgressCount += 1;
      else if (p.status === 'complete') completeCount += 1;
      else if (p.status === 'planned') plannedCount += 1;
    }

    const lines = PROJECTS_DIRECTORY.map((p, idx) => {
      const emoji = PROJECT_STATUS_EMOJI[p.status];
      const sha = p.commitSha ? ` \`${p.commitSha}\`` : '';
      const links = formatProjectLinks(p);
      return `${idx + 1}. ${emoji} **${p.name}** — ${p.latestTask}${sha}${links ? `\n   ${links}` : ''}`;
    });

    return {
      type: 4,
      data: {
        embeds: [
          {
            title: `📁 คลังโปรเจคทั้งหมด (${PROJECTS_DIRECTORY.length} โปรเจค)`,
            description: truncate(
              lines.join('\n') +
                `\n\nพิมพ์ \`/project query:<ชื่อ>\` เพื่อดูรายละเอียดเฉพาะโปรเจค · [เปิดคลังโปรเจคบนเว็บ](${LIVE_APP_URL})`,
              4000
            ),
            color: 0xb45309,
            fields: [
              { name: '🟢 LIVE', value: `${liveCount}`, inline: true },
              { name: '🟡 IN PROGRESS', value: `${inProgressCount}`, inline: true },
              { name: '✅ COMPLETE / 📋 PLANNED', value: `${completeCount} / ${plannedCount}`, inline: true },
            ],
            footer: {
              text: 'The Daily Radar • /project overview',
            },
            timestamp: nowIso,
          },
        ],
      },
    };
  }

  const q = query.toLowerCase();
  const matches = PROJECTS_DIRECTORY.filter((p) => {
    const haystack = [
      p.id,
      p.name,
      p.category,
      PROJECT_CATEGORY_LABEL[p.category],
      p.status,
      PROJECT_STATUS_LABEL[p.status],
      p.summary,
      p.latestTask,
      p.commitSha || '',
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  if (matches.length === 0) {
    return {
      type: 4,
      data: {
        flags: EPHEMERAL_FLAG,
        embeds: [
          {
            title: `🔎 ไม่พบโปรเจคที่ตรงกับ "${truncate(query, 80)}"`,
            description:
              'ลองใช้คำค้นสั้นลง เช่น `radar`, `sxnos`, `roblox`, `trading`, `iot` หรือพิมพ์ `/project` (ไม่ใส่ query) เพื่อดูรายการทั้งหมด 16 โปรเจค',
            color: 0xb45309,
            footer: {
              text: 'The Daily Radar • /project search',
            },
            timestamp: nowIso,
          },
        ],
      },
    };
  }

  const shown = matches.slice(0, 10);
  const fields = shown.map((p) => {
    const emoji = PROJECT_STATUS_EMOJI[p.status];
    const sha = p.commitSha ? ` (\`${p.commitSha}\`)` : '';
    const links = formatProjectLinks(p);
    const valParts = [
      `สถานะ: **${PROJECT_STATUS_LABEL[p.status]}** · หมวด: ${PROJECT_CATEGORY_LABEL[p.category]}`,
      `ล่าสุด: ${p.latestTask}${sha}`,
      p.summary,
      links,
    ].filter(Boolean);
    return {
      name: `${emoji} ${p.name}`,
      value: truncate(valParts.join('\n'), 1000),
      inline: false,
    };
  });

  return {
    type: 4,
    data: {
      embeds: [
        {
          title: `🔎 ผลการค้นหาโปรเจค: "${truncate(query, 60)}" (${matches.length} รายการ)`,
          description:
            matches.length > shown.length
              ? `แสดง ${shown.length} จาก ${matches.length} โปรเจคที่ตรงกัน · [เปิด The Daily Radar](${LIVE_APP_URL})`
              : `พบ ${matches.length} โปรเจคที่ตรงกับคำค้น · [เปิด The Daily Radar](${LIVE_APP_URL})`,
          color: 0x166534,
          fields,
          footer: {
            text: 'The Daily Radar • /project search',
          },
          timestamp: nowIso,
        },
      ],
    },
  };
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed. Use POST.' });
    return;
  }

  let rawBodyBytes: Uint8Array;
  try {
    rawBodyBytes = await readRawBodyBytes(req);
  } catch {
    res.status(400).json({ error: 'Failed to read request body' });
    return;
  }

  const publicKey = getEnvVar('DISCORD_PUBLIC_KEY');
  const signature = getHeader(req, 'x-signature-ed25519');
  const timestamp = getHeader(req, 'x-signature-timestamp');

  const isValid =
    Boolean(publicKey) &&
    (await verifyDiscordSignature(publicKey, signature, timestamp, rawBodyBytes));

  if (!isValid) {
    res.status(401).json({ error: 'Invalid request signature' });
    return;
  }

  let payload: DiscordInteractionPayload;
  try {
    const rawText = new TextDecoder('utf-8').decode(rawBodyBytes);
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      res.status(400).json({ error: 'Invalid JSON payload' });
      return;
    }
    payload = parsed as DiscordInteractionPayload;
  } catch {
    res.status(400).json({ error: 'Invalid JSON payload' });
    return;
  }

  // PING (type: 1) — required by Discord Developer Portal endpoint verification
  if (payload.type === 1) {
    res.status(200).json({ type: 1 });
    return;
  }

  // APPLICATION_COMMAND (type: 2)
  if (payload.type === 2) {
    const commandName =
      typeof payload.data?.name === 'string'
        ? payload.data.name.trim().toLowerCase()
        : '';

    if (commandName === 'check') {
      const response = await handleCheckCommand();
      res.status(200).json(response);
      return;
    }

    if (commandName === 'idea') {
      const response = await handleIdeaCommand(payload.data?.options);
      res.status(200).json(response);
      return;
    }

    if (commandName === 'note') {
      const response = await handleNoteCommand(payload.data?.options);
      res.status(200).json(response);
      return;
    }

    if (commandName === 'project') {
      const response = handleProjectCommand(payload.data?.options);
      res.status(200).json(response);
      return;
    }

    res.status(200).json({
      type: 4,
      data: {
        flags: EPHEMERAL_FLAG,
        content:
          'ไม่รู้จักคำสั่งนี้ — ลองใช้ `/check` (เช็กรีเซ็ตโควต้า), `/idea` (จดไอเดียคลิปวิทย์), `/note` (จดโน้ตด่วน) หรือ `/project` (ดูคลังโปรเจคทั้งหมด)',
      },
    });
    return;
  }

  res.status(400).json({ error: 'Unsupported interaction type' });
}
