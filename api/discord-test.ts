type ApiRequest = {
  method?: string;
  body?: unknown;
};

type ApiResponse = {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
};

const WEBHOOK_URL_REGEX = /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+$/;
const LIVE_APP_URL = 'https://daily-radar-sepia.vercel.app';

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
  if (typeof value !== 'string') return LIVE_APP_URL;
  const trimmed = value.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // Fallback below
  }
  return LIVE_APP_URL;
}

function formatNowIct(): string {
  return (
    new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date()) + ' น. (ICT)'
  );
}

export default async function handler(req: ApiRequest, res: ApiResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ status: 'error', message: 'Method not allowed. Use POST.' });
    return;
  }

  const body = parseRequestBody(req.body);
  if (!body) {
    res.status(400).json({ status: 'error', message: 'Invalid JSON request body.' });
    return;
  }

  const webhookUrl = typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : '';
  if (!WEBHOOK_URL_REGEX.test(webhookUrl)) {
    res.status(400).json({
      status: 'error',
      message: 'Webhook URL ไม่ถูกต้อง (ต้องตรงรูปแบบ https://discord.com/api/webhooks/{id}/{token})',
    });
    return;
  }

  const titleRaw =
    typeof body.title === 'string' && body.title.trim()
      ? body.title.trim()
      : 'ทดสอบการแจ้งเตือนจาก The Daily Radar';
  const summaryRaw =
    typeof body.summary === 'string' && body.summary.trim()
      ? body.summary.trim()
      : 'การเชื่อมต่อ Discord Webhook ทำงานปกติ พร้อมรับแจ้งเตือนข่าวด่วนและรีเซ็ตโควต้า Antigravity';
  const timestampIct =
    typeof body.timestampIct === 'string' && body.timestampIct.trim()
      ? body.timestampIct.trim()
      : formatNowIct();
  const sourceUrl = sanitizeHttpUrl(body.sourceUrl);

  const isBreaking = /breaking|รีเซ็ต|reset|urgent|ด่วน/i.test(titleRaw);

  try {
    const discordRes = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'The Daily Radar',
        embeds: [
          {
            title: titleRaw.slice(0, 256),
            description: `${summaryRaw.slice(0, 1800)}\n\nเปิดแอป: [The Daily Radar](${LIVE_APP_URL})`,
            url: sourceUrl,
            color: isBreaking ? 0xb91c1c : 0xb45309,
            fields: [
              {
                name: 'เวลา (ICT)',
                value: timestampIct.slice(0, 120),
                inline: true,
              },
              {
                name: 'ลิงก์ข่าว',
                value: `[เปิดต้นฉบับ](${sourceUrl})`,
                inline: true,
              },
            ],
            footer: {
              text: 'Data from AGY Resets • agyresets.com',
            },
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });

    if (!discordRes.ok) {
      res.status(discordRes.status === 404 || discordRes.status === 401 ? 400 : 502).json({
        status: 'error',
        message: `Discord ปฏิเสธการส่งข้อความ (HTTP ${discordRes.status})`,
      });
      return;
    }

    res.status(200).json({ status: 'ok' });
  } catch {
    res.status(502).json({
      status: 'error',
      message: 'ไม่สามารถส่งข้อความเข้า Discord Webhook ได้ในขณะนี้',
    });
  }
}
