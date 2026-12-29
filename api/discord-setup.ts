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

type ChannelGroup = 'radar' | 'system' | 'projects';

type ChannelKey =
  | 'urgent'
  | 'antigravity'
  | 'gold'
  | 'science'
  | 'general'
  | 'deploys'
  | 'logs'
  | 'proj_web'
  | 'proj_game'
  | 'proj_trading'
  | 'proj_content'
  | 'proj_iot';

interface CategorySpec {
  group: ChannelGroup;
  name: string;
}

interface ChannelSpec {
  key: ChannelKey;
  group: ChannelGroup;
  name: string;
  topic: string;
}

interface DiscordChannel {
  id: string;
  name: string;
  type: number;
  parent_id?: string | null;
}

interface DiscordWebhook {
  id: string;
  name?: string;
  token?: string;
}

const DISCORD_API_BASE = 'https://discord.com/api/v10';
const DISCORD_USER_AGENT = 'DiscordBot (https://daily-radar-sepia.vercel.app, 1.0)';
const WEBHOOK_NAME = 'The Daily Radar';
const LIVE_APP_URL = 'https://daily-radar-sepia.vercel.app';

const CATEGORY_SPECS: CategorySpec[] = [
  { group: 'radar', name: '📡 THE DAILY RADAR' },
  { group: 'system', name: '🛠️ SYSTEM & DEPLOYS' },
  { group: 'projects', name: '📁 PROJECTS HUB' },
];

const CHANNEL_SPECS: ChannelSpec[] = [
  {
    key: 'urgent',
    group: 'radar',
    name: '🚨-breaking-urgent',
    topic: 'แจ้งเตือนด่วนพิเศษ: รีเซ็ตโควต้า Antigravity & ข่าวแดงสำคัญ',
  },
  {
    key: 'antigravity',
    group: 'radar',
    name: '🤖-antigravity-ai',
    topic: 'อัปเดตโมเดล ฟีเจอร์ใหม่ และประกาศจากทีม Google Antigravity & AI',
  },
  {
    key: 'gold',
    group: 'radar',
    name: '🪙-gold-red-news',
    topic: 'ข่าวแดงเศรษฐกิจสหรัฐฯ (FOMC, CPI, NFP) และทิศทางทองคำ XAUUSD',
  },
  {
    key: 'science',
    group: 'radar',
    name: '🧪-science-ideas',
    topic: 'ข่าววิทยาศาสตร์แปลกใหม่ ปรากฏการณ์ดาราศาสตร์ และไอเดียคลิป Ineedafatcat',
  },
  {
    key: 'general',
    group: 'radar',
    name: '📰-general-radar',
    topic: 'ข่าวสารทั่วไปและการแจ้งเตือนอื่นๆ จาก The Daily Radar',
  },
  {
    key: 'deploys',
    group: 'system',
    name: '🚀-vercel-deploys',
    topic: 'แจ้งเตือน GitHub Push & Vercel Production Deploy อัตโนมัติ',
  },
  {
    key: 'logs',
    group: 'system',
    name: '🪵-system-logs',
    topic: 'แจ้งเตือน Error, API ล่ม และสถานะระบบของเว็บแอปทุกตัว',
  },
  {
    key: 'proj_web',
    group: 'projects',
    name: '🌐-web-apps',
    topic: 'รวมการ์ดโปรเจคหมวด Web/PWA & 3D Studio พร้อมลิงก์ Live / GitHub / Drive Relay',
  },
  {
    key: 'proj_game',
    group: 'projects',
    name: '🎮-games-roblox',
    topic: 'รวมการ์ดโปรเจคหมวด Roblox & Game พร้อมสถานะงานล่าสุด',
  },
  {
    key: 'proj_trading',
    group: 'projects',
    name: '🪙-trading-bot',
    topic: 'รวมการ์ดโปรเจคหมวด Trading & Risk Guard พร้อมรอบเวลาทำงาน',
  },
  {
    key: 'proj_content',
    group: 'projects',
    name: '🎬-content-radar',
    topic: 'รวมการ์ดโปรเจคหมวด YouTube & Content Radar ช่อง Ineedafatcat',
  },
  {
    key: 'proj_iot',
    group: 'projects',
    name: '⌚-iot-music',
    topic: 'รวมการ์ดโปรเจคหมวด Smartwatch & AI Music Hardware',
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

async function discordRequest<T>(
  botToken: string,
  path: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T | null; errorMessage: string }> {
  const res = await fetch(`${DISCORD_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bot ${botToken}`,
      'User-Agent': DISCORD_USER_AGENT,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });

  if (res.status === 204) {
    return { ok: true, status: 204, data: null, errorMessage: '' };
  }

  let parsed: unknown = null;
  try {
    parsed = await res.json();
  } catch {
    parsed = null;
  }

  if (!res.ok) {
    const errObj = parsed as { message?: string; code?: number } | null;
    const msg = errObj?.message
      ? `Discord API error (${res.status}): ${errObj.message}`
      : `Discord API error (${res.status})`;
    return { ok: false, status: res.status, data: null, errorMessage: msg };
  }

  return { ok: true, status: res.status, data: parsed as T, errorMessage: '' };
}

function normalizeChannelName(name: string): string {
  return name.trim().toLowerCase();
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
  const serverId = typeof body.serverId === 'string' ? body.serverId.trim() : '';

  if (!botToken || botToken.length < 20 || /[\r\n\s]/.test(botToken)) {
    res.status(400).json({
      status: 'error',
      message: 'Bot Token ไม่ถูกต้อง กรุณาตรวจสอบและวาง Token อีกครั้ง',
    });
    return;
  }

  if (!/^\d{10,25}$/.test(serverId)) {
    res.status(400).json({
      status: 'error',
      message: 'Server ID ต้องเป็นตัวเลข Discord Snowflake ที่ถูกต้อง',
    });
    return;
  }

  try {
    // 1. Fetch existing guild channels
    const existingRes = await discordRequest<DiscordChannel[]>(
      botToken,
      `/guilds/${serverId}/channels`,
      { method: 'GET' }
    );

    if (!existingRes.ok || !Array.isArray(existingRes.data)) {
      const httpStatus = existingRes.status === 401 || existingRes.status === 403 ? existingRes.status : 502;
      const hint =
        existingRes.status === 401
          ? 'Bot Token ไม่ถูกต้องหรือหมดอายุ'
          : existingRes.status === 403
            ? 'Bot ไม่มีสิทธิ์เข้าถึงเซิร์ฟเวอร์นี้ (ต้องเปิด Manage Channels & Manage Webhooks)'
            : existingRes.errorMessage;
      res.status(httpStatus).json({ status: 'error', message: hint });
      return;
    }

    const existingChannels = existingRes.data;

    // 2. Find or create both categories idempotently
    const categoryMap = new Map<ChannelGroup, DiscordChannel>();
    const categoriesResult: Array<{
      group: ChannelGroup;
      id: string;
      name: string;
      created: boolean;
    }> = [];

    for (const catSpec of CATEGORY_SPECS) {
      let category = existingChannels.find(
        (c) => c.type === 4 && normalizeChannelName(c.name) === normalizeChannelName(catSpec.name)
      );
      let catCreated = false;

      if (!category) {
        const createCat = await discordRequest<DiscordChannel>(
          botToken,
          `/guilds/${serverId}/channels`,
          {
            method: 'POST',
            body: JSON.stringify({
              name: catSpec.name,
              type: 4,
            }),
          }
        );

        if (!createCat.ok || !createCat.data) {
          res.status(createCat.status === 403 ? 403 : 502).json({
            status: 'error',
            message: `สร้างหมวดหมู่ ${catSpec.name} ไม่สำเร็จ: ${createCat.errorMessage}`,
          });
          return;
        }
        category = createCat.data;
        catCreated = true;
      }

      categoryMap.set(catSpec.group, category);
      categoriesResult.push({
        group: catSpec.group,
        id: category.id,
        name: category.name,
        created: catCreated,
      });
    }

    const radarCategory = categoryMap.get('radar')!;

    // 3. Idempotently ensure all 7 text channels and 1 webhook per channel
    const channelsResult: Array<{
      key: ChannelKey;
      group: ChannelGroup;
      id: string;
      name: string;
      created: boolean;
      webhookReused: boolean;
    }> = [];

    const webhooks: Record<ChannelKey, string> = {
      urgent: '',
      antigravity: '',
      gold: '',
      science: '',
      general: '',
      deploys: '',
      logs: '',
      proj_web: '',
      proj_game: '',
      proj_trading: '',
      proj_content: '',
      proj_iot: '',
    };

    for (const spec of CHANNEL_SPECS) {
      const parentCategory = categoryMap.get(spec.group)!;

      let channel = existingChannels.find(
        (c) =>
          c.type === 0 &&
          normalizeChannelName(c.name) === normalizeChannelName(spec.name) &&
          (!c.parent_id || c.parent_id === parentCategory.id)
      );

      let channelCreated = false;
      if (!channel) {
        // Fallback match by name anywhere in guild to stay idempotent
        channel = existingChannels.find(
          (c) => c.type === 0 && normalizeChannelName(c.name) === normalizeChannelName(spec.name)
        );
      }

      if (!channel) {
        const createdCh = await discordRequest<DiscordChannel>(
          botToken,
          `/guilds/${serverId}/channels`,
          {
            method: 'POST',
            body: JSON.stringify({
              name: spec.name,
              type: 0,
              parent_id: parentCategory.id,
              topic: spec.topic,
            }),
          }
        );

        if (!createdCh.ok || !createdCh.data) {
          res.status(createdCh.status === 403 ? 403 : 502).json({
            status: 'error',
            message: `สร้างห้อง #${spec.name} ไม่สำเร็จ: ${createdCh.errorMessage}`,
          });
          return;
        }
        channel = createdCh.data;
        channelCreated = true;
      }

      // 4. Find or create webhook named "The Daily Radar"
      const whListRes = await discordRequest<DiscordWebhook[]>(
        botToken,
        `/channels/${channel.id}/webhooks`,
        { method: 'GET' }
      );

      if (!whListRes.ok || !Array.isArray(whListRes.data)) {
        res.status(whListRes.status === 403 ? 403 : 502).json({
          status: 'error',
          message: `ตรวจสอบ Webhook ห้อง #${spec.name} ไม่สำเร็จ: ${whListRes.errorMessage}`,
        });
        return;
      }

      let webhook = whListRes.data.find(
        (w) => w.name === WEBHOOK_NAME && typeof w.token === 'string' && w.token.length > 0
      );
      let webhookReused = Boolean(webhook);

      if (!webhook) {
        const createWh = await discordRequest<DiscordWebhook>(
          botToken,
          `/channels/${channel.id}/webhooks`,
          {
            method: 'POST',
            body: JSON.stringify({ name: WEBHOOK_NAME }),
          }
        );

        if (!createWh.ok || !createWh.data || !createWh.data.token) {
          res.status(createWh.status === 403 ? 403 : 502).json({
            status: 'error',
            message: `สร้าง Webhook ห้อง #${spec.name} ไม่สำเร็จ: ${createWh.errorMessage}`,
          });
          return;
        }
        webhook = createWh.data;
        webhookReused = false;
      }

      const webhookUrl = `https://discord.com/api/webhooks/${webhook.id}/${webhook.token}`;
      webhooks[spec.key] = webhookUrl;

      channelsResult.push({
        key: spec.key,
        group: spec.group,
        id: channel.id,
        name: channel.name,
        created: channelCreated,
        webhookReused,
      });
    }

    // 5. Send 1 welcome embed to #🚨-breaking-urgent
    if (webhooks.urgent) {
      const bangkokNow = new Intl.DateTimeFormat('th-TH', {
        timeZone: 'Asia/Bangkok',
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date());

      await fetch(webhooks.urgent, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: WEBHOOK_NAME,
          embeds: [
            {
              title: '✅ เชื่อมต่อ The Daily Radar Discord Hub (12 ห้อง) สำเร็จ!',
              description:
                'จัดโครงสร้าง 3 หมวดหมู่ พร้อม 12 ห้องข่าว ระบบแจ้งเตือน และคลังโปรเจคเรียบร้อยแล้ว\n\n' +
                `เปิดเว็บแอป: [The Daily Radar](${LIVE_APP_URL})\n\n` +
                '**📡 THE DAILY RADAR**\n' +
                '• `🚨-breaking-urgent` — ข่าวด่วน & รีเซ็ตโควต้า Antigravity\n' +
                '• `🤖-antigravity-ai` — อัปเดตโมเดลและฟีเจอร์ AI\n' +
                '• `🪙-gold-red-news` — ข่าวแดงสหรัฐฯ และทองคำ XAUUSD\n' +
                '• `🧪-science-ideas` — ไอเดียคลิปวิทย์ Ineedafatcat\n' +
                '• `📰-general-radar` — ข่าวทั่วไปอื่นๆ\n\n' +
                '**🛠️ SYSTEM & DEPLOYS**\n' +
                '• `🚀-vercel-deploys` — แจ้งเตือน GitHub Push & Vercel Deploy\n' +
                '• `🪵-system-logs` — แจ้งเตือน Error, API ล่ม และสถานะระบบ\n\n' +
                '**📁 PROJECTS HUB**\n' +
                '• `🌐-web-apps` — โปรเจค Web/PWA & 3D Studio\n' +
                '• `🎮-games-roblox` — โปรเจค Roblox & Games\n' +
                '• `🪙-trading-bot` — โปรเจค Trading & Risk Guard\n' +
                '• `🎬-content-radar` — YouTube & Content Radar\n' +
                '• `⌚-iot-music` — Smartwatch & AI Music Hardware',
              url: LIVE_APP_URL,
              color: 0xb45309,
              fields: [
                {
                  name: 'เวลาติดตั้ง (ICT)',
                  value: `${bangkokNow} น.`,
                  inline: true,
                },
                {
                  name: 'จำนวนห้องที่พร้อมใช้งาน',
                  value: '12 ห้อง + 12 Webhooks',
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
      }).catch(() => {
        // Non-fatal if welcome embed dispatch hiccups after setup succeeded
      });
    }

    res.status(200).json({
      status: 'ok',
      category: { id: radarCategory.id, name: radarCategory.name },
      categories: categoriesResult,
      channels: channelsResult,
      webhooks,
    });
  } catch {
    res.status(502).json({
      status: 'error',
      message: 'เกิดข้อผิดพลาดระหว่างเชื่อมต่อ Discord API กรุณาลองใหม่อีกครั้ง',
    });
  }
}
