type ApiRequest = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
};

type ApiResponse = {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  end?: () => void;
};

type LogLevel = 'error' | 'warn' | 'info';

const WEBHOOK_URL_REGEX = /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+$/;
const LIVE_APP_URL = 'https://daily-radar-sepia.vercel.app';
const MAX_FIELD_LEN = 1000;

const LEVEL_META: Record<LogLevel, { label: string; color: number }> = {
  error: { label: 'ERROR', color: 0xb91c1c },
  warn: { label: 'WARN', color: 0xb45309 },
  info: { label: 'INFO', color: 0x0f766e },
};

function setCorsHeaders(res: ApiResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 'no-store');
}

function getEnvLogsWebhook(): string {
  const proc = (
    globalThis as { process?: { env?: Record<string, string | undefined> } }
  ).process;
  const val = proc?.env?.DISCORD_WEBHOOK_LOGS;
  return typeof val === 'string' ? val.trim() : '';
}

function parseRequestBody(rawBody: unknown): Record<string, unknown> | null {
  if (!rawBody) return null;
  if (typeof rawBody === 'object' && !Array.isArray(rawBody)) {
    return rawBody as Record<string, unknown>;
  }
  if (typeof rawBody === 'string') {
    try {
      const parsed = JSON.parse(rawBody);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  }
  return null;
}

function sanitizeHttpUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().slice(0, 500);
    }
  } catch {
    // Ignore invalid URL
  }
  return '';
}

function truncate(text: string, maxLen = MAX_FIELD_LEN): string {
  if (text.length <= maxLen) return text;
  return `${text.slice(0, maxLen - 1)}…`;
}

function formatNowIct(): string {
  return (
    new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      dateStyle: 'medium',
      timeStyle: 'medium',
    }).format(new Date()) + ' น. (ICT)'
  );
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  setCorsHeaders(res);

  if (req.method === 'OPTIONS') {
    const r = res.status(204);
    if (typeof r.end === 'function') {
      r.end();
    } else {
      r.json(undefined);
    }
    return;
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({ status: 'error', message: 'Method not allowed. Use POST.' });
    return;
  }

  const body = parseRequestBody(req.body);
  if (!body) {
    res.status(400).json({ status: 'error', message: 'Invalid JSON request body.' });
    return;
  }

  const explicitWebhook =
    typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
  const fallbackWebhook = getEnvLogsWebhook();
  const targetWebhook = explicitWebhook || fallbackWebhook;

  if (!targetWebhook || !WEBHOOK_URL_REGEX.test(targetWebhook)) {
    res.status(400).json({
      status: 'error',
      message:
        'Webhook URL ไม่ถูกต้องหรือยังไม่ได้ตั้งค่า (ต้องตรงรูปแบบ https://discord.com/api/webhooks/{id}/{token} หรือกำหนด DISCORD_WEBHOOK_LOGS)',
    });
    return;
  }

  const appName =
    typeof body.appName === 'string' ? body.appName.trim().slice(0, 80) : '';
  const rawMessage =
    typeof body.message === 'string' ? body.message.trim() : '';

  if (!appName || !rawMessage) {
    res.status(400).json({
      status: 'error',
      message: 'ต้องระบุ appName และ message ที่ไม่เป็นค่าว่าง',
    });
    return;
  }

  const levelRaw = typeof body.level === 'string' ? body.level.trim().toLowerCase() : 'error';
  const level: LogLevel =
    levelRaw === 'warn' || levelRaw === 'info' || levelRaw === 'error'
      ? levelRaw
      : 'error';
  const meta = LEVEL_META[level];

  const pageUrl = sanitizeHttpUrl(body.url);
  const rawStack = typeof body.stack === 'string' ? body.stack.trim() : '';
  const message = truncate(rawMessage, MAX_FIELD_LEN);
  const stack = rawStack ? truncate(rawStack, MAX_FIELD_LEN) : '';

  const fields: Array<{ name: string; value: string; inline?: boolean }> = [
    { name: 'แอปพลิเคชัน', value: `\`${appName}\``, inline: true },
    { name: 'ระดับ (Level)', value: meta.label, inline: true },
    { name: 'เวลา (ICT)', value: formatNowIct(), inline: true },
  ];

  if (pageUrl) {
    fields.push({ name: 'หน้า / URL', value: pageUrl, inline: false });
  }

  if (stack) {
    fields.push({
      name: 'Stack Trace',
      value: `\`\`\`\n${stack.slice(0, 990).replace(/```/g, "'''")}\n\`\`\``,
      inline: false,
    });
  }

  try {
    const discordRes = await fetch(targetWebhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'The Daily Radar System Monitor',
        embeds: [
          {
            title: `[${meta.label}] ${appName}`.slice(0, 256),
            description: message,
            url: pageUrl || LIVE_APP_URL,
            color: meta.color,
            fields,
            footer: {
              text: 'The Daily Radar System Monitor',
            },
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });

    if (!discordRes.ok) {
      res.status(discordRes.status === 404 || discordRes.status === 401 ? 400 : 502).json({
        status: 'error',
        message: `Discord ปฏิเสธการส่ง log (HTTP ${discordRes.status})`,
      });
      return;
    }

    res.status(200).json({ status: 'ok', level, appName });
  } catch {
    res.status(502).json({
      status: 'error',
      message: 'ไม่สามารถส่ง log เข้า Discord Webhook ได้ในขณะนี้',
    });
  }
}
