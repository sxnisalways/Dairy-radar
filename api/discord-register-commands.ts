type ApiRequest = {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
};

type ApiResponse = {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
};

const DISCORD_API_BASE = 'https://discord.com/api/v10';
const DISCORD_USER_AGENT = 'DiscordBot (https://daily-radar-sepia.vercel.app, 1.0)';
const SNOWFLAKE_REGEX = /^\d{10,25}$/;

const GUILD_COMMANDS = [
  {
    name: 'check',
    description: 'เช็กรีเซ็ตโควต้า Antigravity ล่าสุดจาก AGY Resets',
    type: 1,
  },
  {
    name: 'idea',
    description: 'จดไอเดียคลิปวิทย์หรือโปรเจกต์ใหม่',
    type: 1,
    options: [
      {
        name: 'topic',
        description: 'หัวข้อไอเดียคลิปวิทย์หรือโปรเจกต์',
        type: 3,
        required: true,
      },
      {
        name: 'category',
        description: 'หมวดหมู่ของไอเดีย (ไม่บังคับ)',
        type: 3,
        required: false,
        choices: [
          { name: '🧪 ไอเดียคลิปวิทย์', value: 'science' },
          { name: '🤖 Antigravity & AI', value: 'antigravity' },
          { name: '🪙 ทองคำ & ข่าวแดง', value: 'gold' },
          { name: '📰 ทั่วไป', value: 'general' },
        ],
      },
    ],
  },
  {
    name: 'note',
    description: 'จดโน้ตด่วนหรือรายการเฝ้าติดตาม',
    type: 1,
    options: [
      {
        name: 'text',
        description: 'ข้อความโน้ตที่ต้องการบันทึก',
        type: 3,
        required: true,
      },
    ],
  },
  {
    name: 'project',
    description: 'ค้นหาหรือดูสรุปคลังโปรเจคทั้งหมด 16 โปรเจค พร้อมลิงก์เว็บและ GitHub',
    type: 1,
    options: [
      {
        name: 'query',
        description: 'ชื่อโปรเจค หมวดหมู่ หรือสถานะ (ไม่ใส่ = ดูสรุปทั้งหมด)',
        type: 3,
        required: false,
      },
    ],
  },
];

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

  const botToken = typeof body.botToken === 'string' ? body.botToken.trim() : '';
  const applicationId =
    typeof body.applicationId === 'string' ? body.applicationId.trim() : '';
  const guildId = typeof body.guildId === 'string' ? body.guildId.trim() : '';

  if (!botToken || botToken.length < 20 || /[\r\n\s]/.test(botToken)) {
    res.status(400).json({
      status: 'error',
      message: 'Bot Token ไม่ถูกต้อง กรุณาตรวจสอบและวาง Token อีกครั้ง',
    });
    return;
  }

  if (!SNOWFLAKE_REGEX.test(applicationId)) {
    res.status(400).json({
      status: 'error',
      message: 'Application ID ต้องเป็นตัวเลข Discord Snowflake ที่ถูกต้อง',
    });
    return;
  }

  if (!SNOWFLAKE_REGEX.test(guildId)) {
    res.status(400).json({
      status: 'error',
      message: 'Server ID (Guild ID) ต้องเป็นตัวเลข Discord Snowflake ที่ถูกต้อง',
    });
    return;
  }

  try {
    const discordRes = await fetch(
      `${DISCORD_API_BASE}/applications/${applicationId}/guilds/${guildId}/commands`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bot ${botToken}`,
          'User-Agent': DISCORD_USER_AGENT,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(GUILD_COMMANDS),
      }
    );

    let parsed: unknown = null;
    try {
      parsed = await discordRes.json();
    } catch {
      parsed = null;
    }

    if (!discordRes.ok) {
      const errObj = parsed as { message?: string } | null;
      const status =
        discordRes.status === 401 || discordRes.status === 403
          ? discordRes.status
          : 502;
      const message =
        discordRes.status === 401
          ? 'Bot Token ไม่ถูกต้องหรือหมดอายุ'
          : discordRes.status === 403
            ? 'Bot ไม่มีสิทธิ์ลงทะเบียนคำสั่งในเซิร์ฟเวอร์นี้ (เชิญ Bot ด้วย scope applications.commands)'
            : errObj?.message
              ? `Discord API error (${discordRes.status}): ${errObj.message}`
              : `Discord API error (${discordRes.status})`;
      res.status(status).json({ status: 'error', message });
      return;
    }

    const registered = Array.isArray(parsed)
      ? parsed
          .map((item) =>
            item && typeof item === 'object' && 'name' in item
              ? String((item as { name: unknown }).name)
              : ''
          )
          .filter(Boolean)
      : GUILD_COMMANDS.map((cmd) => cmd.name);

    res.status(200).json({
      status: 'ok',
      count: registered.length,
      commands: registered,
    });
  } catch {
    res.status(502).json({
      status: 'error',
      message: 'ไม่สามารถเชื่อมต่อ Discord API เพื่อลงทะเบียนคำสั่งได้ในขณะนี้',
    });
  }
}
