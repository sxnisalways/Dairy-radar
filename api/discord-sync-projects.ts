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

type ProjectCategory = 'web' | 'game' | 'trading' | 'content' | 'iot';

interface IncomingProject {
  Project_ID?: string;
  Name?: string;
  Category?: string;
  Status?: string;
  Summary?: string;
  Latest_Task?: string;
  Commit_SHA?: string;
  Live_URL?: string;
  Repo_URL?: string;
  Relay_URL?: string;
  Updated_At?: string;
}

interface DiscordChannel {
  id: string;
  name: string;
  type: number;
  parent_id?: string | null;
}

interface DiscordEmbedField {
  name: string;
  value: string;
  inline?: boolean;
}

interface DiscordEmbed {
  title: string;
  description?: string;
  url?: string;
  color: number;
  fields?: DiscordEmbedField[];
  footer?: { text: string };
  timestamp?: string;
}

interface DiscordMessage {
  id: string;
  author?: { id?: string; bot?: boolean };
  embeds?: Array<{ footer?: { text?: string } }>;
}

const DISCORD_API_BASE = 'https://discord.com/api/v10';
const DISCORD_USER_AGENT = 'DiscordBot (https://daily-radar-sepia.vercel.app, 1.0)';
const DIRECTORY_FOOTER_PREFIX = 'The Daily Radar • Projects Hub';
const MAX_EMBEDS_PER_MESSAGE = 10;
const MAX_CHARS_PER_MESSAGE = 5600; // safe margin under Discord's 6,000-char embed limit

const CATEGORY_CHANNEL_MAP: Record<
  ProjectCategory,
  { channelName: string; label: string; color: number }
> = {
  web: { channelName: '🌐-web-apps', label: 'Web/PWA & 3D Studio', color: 0xb45309 },
  game: { channelName: '🎮-games-roblox', label: 'Roblox & Games', color: 0x2563eb },
  trading: { channelName: '🪙-trading-bot', label: 'Trading & Risk Guard', color: 0x047857 },
  content: { channelName: '🎬-content-radar', label: 'YouTube & Content Radar', color: 0xdc2626 },
  iot: { channelName: '⌚-iot-music', label: 'Smartwatch & AI Music', color: 0x7c3aed },
};

const CATEGORY_ORDER: ProjectCategory[] = ['web', 'game', 'trading', 'content', 'iot'];

const STATUS_BADGES: Record<string, { label: string; color: number }> = {
  live: { label: '🟢 LIVE', color: 0x047857 },
  in_progress: { label: '🟡 IN PROGRESS', color: 0xb45309 },
  complete: { label: '🔵 COMPLETE', color: 0x2563eb },
  planned: { label: '⚪ PLANNED', color: 0x6b7280 },
  paused: { label: '⏸️ PAUSED', color: 0x57534e },
};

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

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

function truncate(text: string, maxLen: number): string {
  const cleaned = text.trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(1, maxLen - 1))}…`;
}

function isSafeHttpUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  return /^https?:\/\/\S+$/i.test(trimmed);
}

function estimateEmbedChars(embed: DiscordEmbed): number {
  let total = (embed.title || '').length + (embed.description || '').length;
  if (embed.footer?.text) total += embed.footer.text.length;
  if (Array.isArray(embed.fields)) {
    for (const f of embed.fields) {
      total += (f.name || '').length + (f.value || '').length;
    }
  }
  return total;
}

export function chunkEmbedsForDiscord(
  embeds: DiscordEmbed[],
  maxPerMessage: number = MAX_EMBEDS_PER_MESSAGE,
  maxChars: number = MAX_CHARS_PER_MESSAGE
): DiscordEmbed[][] {
  const batches: DiscordEmbed[][] = [];
  let current: DiscordEmbed[] = [];
  let currentChars = 0;

  for (const embed of embeds) {
    const chars = estimateEmbedChars(embed);
    if (
      current.length > 0 &&
      (current.length >= maxPerMessage || currentChars + chars > maxChars)
    ) {
      batches.push(current);
      current = [];
      currentChars = 0;
    }
    current.push(embed);
    currentChars += chars;
  }

  if (current.length > 0) {
    batches.push(current);
  }
  return batches;
}

function buildProjectEmbed(project: IncomingProject, category: ProjectCategory): DiscordEmbed {
  const name = truncate(String(project.Name || project.Project_ID || 'Untitled Project'), 250);
  const statusKey = String(project.Status || 'planned').toLowerCase();
  const statusMeta = STATUS_BADGES[statusKey] ?? STATUS_BADGES.planned;
  const catMeta = CATEGORY_CHANNEL_MAP[category];
  const latestTask = truncate(String(project.Latest_Task || '-'), 200);
  const commitSha = truncate(String(project.Commit_SHA || '-'), 40);
  const summary = truncate(String(project.Summary || 'ไม่มีคำอธิบาย'), 400);

  const linkParts: string[] = [];
  if (isSafeHttpUrl(project.Live_URL)) linkParts.push(`[Live](${project.Live_URL.trim()})`);
  if (isSafeHttpUrl(project.Repo_URL)) linkParts.push(`[GitHub](${project.Repo_URL.trim()})`);
  if (isSafeHttpUrl(project.Relay_URL)) linkParts.push(`[Drive Relay](${project.Relay_URL.trim()})`);

  const fields: DiscordEmbedField[] = [
    { name: 'สถานะ', value: statusMeta.label, inline: true },
    { name: 'งานล่าสุด', value: `\`${latestTask}\``, inline: true },
    { name: 'Commit', value: commitSha !== '-' ? `\`${commitSha}\`` : '-', inline: true },
  ];

  if (linkParts.length > 0) {
    fields.push({ name: 'ลิงก์', value: linkParts.join(' • '), inline: false });
  }

  const embed: DiscordEmbed = {
    title: name,
    description: summary,
    color: statusMeta.color || catMeta.color,
    fields,
    footer: { text: `${DIRECTORY_FOOTER_PREFIX} • ${catMeta.label}` },
  };

  if (isSafeHttpUrl(project.Live_URL)) {
    embed.url = project.Live_URL.trim();
  } else if (isSafeHttpUrl(project.Repo_URL)) {
    embed.url = project.Repo_URL.trim();
  }

  return embed;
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
    const errObj = parsed as { message?: string } | null;
    const msg = errObj?.message
      ? `Discord API error (${res.status}): ${errObj.message}`
      : `Discord API error (${res.status})`;
    return { ok: false, status: res.status, data: null, errorMessage: msg };
  }

  return { ok: true, status: res.status, data: parsed as T, errorMessage: '' };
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
  const rawProjects = Array.isArray(body.projects) ? (body.projects as IncomingProject[]) : [];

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

  if (rawProjects.length === 0) {
    res.status(400).json({
      status: 'error',
      message: 'ไม่พบรายการโปรเจคสำหรับซิงค์เข้าห้อง Discord',
    });
    return;
  }

  try {
    // 1. Resolve bot user ID for safe bot-authored message cleanup
    const meRes = await discordRequest<{ id: string }>(botToken, '/users/@me', { method: 'GET' });
    if (!meRes.ok || !meRes.data?.id) {
      const httpStatus = meRes.status === 401 || meRes.status === 403 ? meRes.status : 502;
      res.status(httpStatus).json({
        status: 'error',
        message: meRes.status === 401 ? 'Bot Token ไม่ถูกต้องหรือหมดอายุ' : meRes.errorMessage,
      });
      return;
    }
    const botUserId = meRes.data.id;

    // 2. Fetch guild channels
    const channelsRes = await discordRequest<DiscordChannel[]>(
      botToken,
      `/guilds/${serverId}/channels`,
      { method: 'GET' }
    );
    if (!channelsRes.ok || !Array.isArray(channelsRes.data)) {
      const httpStatus =
        channelsRes.status === 401 || channelsRes.status === 403 ? channelsRes.status : 502;
      res.status(httpStatus).json({
        status: 'error',
        message:
          channelsRes.status === 403
            ? 'Bot ไม่มีสิทธิ์เข้าถึงรายการห้องในเซิร์ฟเวอร์นี้'
            : channelsRes.errorMessage,
      });
      return;
    }
    const guildChannels = channelsRes.data;

    // 3. Group projects by category
    const grouped: Record<ProjectCategory, IncomingProject[]> = {
      web: [],
      game: [],
      trading: [],
      content: [],
      iot: [],
    };

    for (const p of rawProjects) {
      const cat = String(p?.Category || '').toLowerCase() as ProjectCategory;
      if (CATEGORY_ORDER.includes(cat)) {
        grouped[cat].push(p);
      } else {
        grouped.web.push(p);
      }
    }

    let totalMessagesSent = 0;
    let totalDeletedMessages = 0;
    const missingChannels: string[] = [];
    const cleanupSkipped: string[] = [];
    const channelResults: Array<{
      category: ProjectCategory;
      channelId: string;
      channelName: string;
      projectCount: number;
      messagesSent: number;
      deletedCount: number;
      cleanupStatus: 'ok' | 'skipped_permission' | 'error';
    }> = [];

    for (const category of CATEGORY_ORDER) {
      const spec = CATEGORY_CHANNEL_MAP[category];
      const items = grouped[category];
      if (items.length === 0) continue;

      const channel = guildChannels.find(
        (c) => c.type === 0 && normalizeName(c.name) === normalizeName(spec.channelName)
      );

      if (!channel) {
        missingChannels.push(`#${spec.channelName}`);
        continue;
      }

      // 4. Clean up prior bot-authored directory embeds (skip silently on 403)
      let deletedCount = 0;
      let cleanupStatus: 'ok' | 'skipped_permission' | 'error' = 'ok';
      const msgsRes = await discordRequest<DiscordMessage[]>(
        botToken,
        `/channels/${channel.id}/messages?limit=50`,
        { method: 'GET' }
      );

      if (msgsRes.ok && Array.isArray(msgsRes.data)) {
        const oldDirMsgs = msgsRes.data.filter(
          (m) =>
            m.author?.id === botUserId &&
            Array.isArray(m.embeds) &&
            m.embeds.some((e) => e.footer?.text?.startsWith(DIRECTORY_FOOTER_PREFIX))
        );

        for (const oldMsg of oldDirMsgs) {
          const delRes = await discordRequest<null>(
            botToken,
            `/channels/${channel.id}/messages/${oldMsg.id}`,
            { method: 'DELETE' }
          );
          if (delRes.ok) {
            deletedCount += 1;
            totalDeletedMessages += 1;
          } else if (delRes.status === 403) {
            cleanupStatus = 'skipped_permission';
            cleanupSkipped.push(`#${spec.channelName}`);
            break;
          } else {
            cleanupStatus = 'error';
          }
        }
      } else if (msgsRes.status === 403) {
        cleanupStatus = 'skipped_permission';
        cleanupSkipped.push(`#${spec.channelName}`);
      } else {
        cleanupStatus = 'error';
      }

      // 5. Build and batch embeds safely within Discord limits (<=10 embeds & <=5600 chars)
      const embeds = items.map((proj) => buildProjectEmbed(proj, category));
      const batches = chunkEmbedsForDiscord(embeds);

      let messagesSent = 0;
      for (const batch of batches) {
        const postRes = await discordRequest<{ id: string }>(
          botToken,
          `/channels/${channel.id}/messages`,
          {
            method: 'POST',
            body: JSON.stringify({ embeds: batch }),
          }
        );

        if (!postRes.ok) {
          const httpStatus = postRes.status === 403 ? 403 : 502;
          res.status(httpStatus).json({
            status: 'error',
            message: `ส่งการ์ดโปรเจคเข้าห้อง #${spec.channelName} ไม่สำเร็จ: ${postRes.errorMessage}`,
          });
          return;
        }
        messagesSent += 1;
        totalMessagesSent += 1;
      }

      channelResults.push({
        category,
        channelId: channel.id,
        channelName: channel.name,
        projectCount: items.length,
        messagesSent,
        deletedCount,
        cleanupStatus,
      });
    }

    res.status(200).json({
      status: 'ok',
      totalProjects: rawProjects.length,
      categoriesSynced: channelResults.length,
      messagesSent: totalMessagesSent,
      deletedMessages: totalDeletedMessages,
      missingChannels,
      cleanupSkipped,
      channels: channelResults,
    });
  } catch {
    res.status(502).json({
      status: 'error',
      message: 'เกิดข้อผิดพลาดระหว่างซิงค์การ์ดโปรเจคเข้า Discord กรุณาลองใหม่อีกครั้ง',
    });
  }
}
