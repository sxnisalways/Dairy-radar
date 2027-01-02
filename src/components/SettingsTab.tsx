import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Bug,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  FolderSync,
  KeyRound,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Terminal,
  ToggleLeft,
  ToggleRight,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  CATEGORY_META,
  CENTRAL_SHEET_ID,
  CENTRAL_SHEET_URL,
  DEFAULT_DISCORD_APP_ID,
  DISCORD_CHANNEL_META,
  DISCORD_CHANNEL_ORDER,
  DISCORD_GROUP_META,
  type DiscordChannelGroup,
  type DiscordChannelKey,
  type DiscordChannelStatus,
  type DiscordWebhooks,
  type ProjectItem,
  type WatchlistRule,
} from '../types/radar';
import { AGY_BASE_URL } from '../services/agyApi';
import { fetchFromAppsScript, isValidAppsScriptUrl } from '../services/sheetsSync';

const DISCORD_WEBHOOK_REGEX = /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+$/;
const GITHUB_SECRETS_URL = 'https://github.com/sxnisalways/Dairy-radar/settings/secrets/actions';
const INTERACTIONS_ENDPOINT_URL = 'https://daily-radar-sepia.vercel.app/api/discord-interactions';
const DISCORD_GROUP_ORDER: DiscordChannelGroup[] = ['radar', 'system', 'projects'];
const TOTAL_DISCORD_ROOMS = DISCORD_CHANNEL_ORDER.length;

interface SettingsTabProps {
  watchlist: WatchlistRule[];
  onOpenNewWatchlist: () => void;
  onToggleWatchlist: (watchId: string) => void;
  onDeleteWatchlist: (watchId: string) => void;
  appsScriptUrl: string;
  onSaveAppsScriptUrl: (url: string) => void;
  onSyncNow: () => void;
  onResetLocalCache: () => void;
  discordServerId: string;
  onSaveDiscordServerId: (serverId: string) => void;
  discordWebhooks: DiscordWebhooks;
  onSaveDiscordWebhooks: (webhooks: DiscordWebhooks) => void;
  projects: ProjectItem[];
}

const SCHEDULE_LABELS: Record<string, string> = {
  realtime_5m: 'เรียลไทม์ (5 นาที)',
  hourly: 'ทุก 1 ชั่วโมง',
  scheduled_daily: 'สรุปรายวัน',
  scheduled_weekly: 'สรุปรายสัปดาห์',
};

export function SettingsTab({
  watchlist,
  onOpenNewWatchlist,
  onToggleWatchlist,
  onDeleteWatchlist,
  appsScriptUrl,
  onSaveAppsScriptUrl,
  onSyncNow,
  onResetLocalCache,
  discordServerId,
  onSaveDiscordServerId,
  discordWebhooks,
  onSaveDiscordWebhooks,
  projects,
}: SettingsTabProps) {
  // Google Sheets state
  const [urlInput, setUrlInput] = useState(appsScriptUrl);
  const [testState, setTestState] = useState<'idle' | 'testing' | 'ok' | 'error'>('idle');
  const [testMessage, setTestMessage] = useState('');

  // Discord Hub state (botToken lives in React memory ONLY — never persisted to localStorage)
  const [serverIdInput, setServerIdInput] = useState(discordServerId);
  const [botToken, setBotToken] = useState('');
  const [setupState, setSetupState] = useState<'idle' | 'running' | 'ok' | 'error'>('idle');
  const [setupMessage, setSetupMessage] = useState('');
  const [setupChannels, setSetupChannels] = useState<DiscordChannelStatus[]>([]);

  const [webhookDraft, setWebhookDraft] = useState<DiscordWebhooks>(discordWebhooks);
  const [discordTestState, setDiscordTestState] = useState<'idle' | 'sending' | 'ok' | 'error'>('idle');
  const [discordTestMessage, setDiscordTestMessage] = useState('');
  const [copiedSecret, setCopiedSecret] = useState<'urgent' | 'deploys' | null>(null);
  const [syncProjState, setSyncProjState] = useState<'idle' | 'running' | 'ok' | 'error'>('idle');
  const [syncProjMessage, setSyncProjMessage] = useState('');

  // Discord Slash Commands state (uses memory-only botToken above)
  const [appIdInput, setAppIdInput] = useState(DEFAULT_DISCORD_APP_ID);
  const [registerState, setRegisterState] = useState<'idle' | 'running' | 'ok' | 'error'>('idle');
  const [registerMessage, setRegisterMessage] = useState('');
  const [copiedEndpoint, setCopiedEndpoint] = useState(false);

  useEffect(() => {
    setUrlInput(appsScriptUrl);
  }, [appsScriptUrl]);

  useEffect(() => {
    setServerIdInput(discordServerId);
  }, [discordServerId]);

  useEffect(() => {
    setWebhookDraft(discordWebhooks);
  }, [discordWebhooks]);

  const connectedCount = DISCORD_CHANNEL_ORDER.filter((k) =>
    DISCORD_WEBHOOK_REGEX.test(discordWebhooks[k] || '')
  ).length;

  const handleSaveUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      onSaveAppsScriptUrl('');
      setTestState('idle');
      setTestMessage('ล้าง URL แล้ว — กลับสู่โหมด AGY Live + แคชภายในเครื่อง');
      return;
    }
    if (!isValidAppsScriptUrl(trimmed)) {
      setTestState('error');
      setTestMessage('URL ต้องขึ้นต้นด้วย https:// และอยู่บนโดเมน google.com (เช่น script.google.com/macros/s/.../exec)');
      return;
    }
    onSaveAppsScriptUrl(trimmed);
    setTestState('ok');
    setTestMessage('บันทึก Web App URL ลง localStorage แล้ว กด "ทดสอบการเชื่อมต่อ" เพื่อยืนยันข้อมูล');
  };

  const handleTestConnection = async () => {
    const trimmed = urlInput.trim();
    if (!isValidAppsScriptUrl(trimmed)) {
      setTestState('error');
      setTestMessage('กรุณากรอก Google Apps Script Web App URL ให้ถูกต้องก่อนทดสอบ');
      return;
    }

    setTestState('testing');
    setTestMessage('กำลังทดสอบการเชื่อมต่อกับ Google Apps Script...');
    try {
      const data = await fetchFromAppsScript(trimmed);
      onSaveAppsScriptUrl(trimmed);
      setTestState('ok');
      setTestMessage(
        `เชื่อมต่อสำเร็จ! พบ Alerts_Feed ${data.alerts.length} แถว · AI_Preferences ${data.preferences.length} กฎ · Watchlist_Rules ${data.watchlist.length} กฎ · Projects_Index ${data.projects.length} โปรเจค`
      );
      onSyncNow();
    } catch (err) {
      setTestState('error');
      setTestMessage(
        err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อ URL ที่ระบุได้'
      );
    }
  };

  const handleAutoSetupDiscord = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanServerId = serverIdInput.trim();
    const cleanToken = botToken.trim();

    if (!/^\d{10,25}$/.test(cleanServerId)) {
      setSetupState('error');
      setSetupMessage('Server ID ต้องเป็นตัวเลข Discord Snowflake ที่ถูกต้อง');
      return;
    }
    if (!cleanToken) {
      setSetupState('error');
      setSetupMessage('กรุณาวาง Bot Token จาก Discord Developer Portal ก่อนเริ่มจัดห้อง');
      return;
    }

    onSaveDiscordServerId(cleanServerId);
    setSetupState('running');
    setSetupMessage(
      'กำลังสร้างหมวดหมู่ 📡 THE DAILY RADAR, 🛠️ SYSTEM & DEPLOYS และ 📁 PROJECTS HUB (ครบ 12 ห้อง + Webhook)...'
    );
    setSetupChannels([]);

    try {
      const res = await fetch('/api/discord-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          botToken: cleanToken,
          serverId: cleanServerId,
        }),
      });

      const data = (await res.json()) as {
        status?: string;
        message?: string;
        channels?: DiscordChannelStatus[];
        webhooks?: Partial<DiscordWebhooks>;
      };

      if (!res.ok || data.status !== 'ok' || !data.webhooks) {
        setSetupState('error');
        setSetupMessage(data.message || `จัดห้องไม่สำเร็จ (HTTP ${res.status})`);
        return;
      }

      const nextWebhooks: DiscordWebhooks = {
        urgent: data.webhooks.urgent || '',
        antigravity: data.webhooks.antigravity || '',
        gold: data.webhooks.gold || '',
        science: data.webhooks.science || '',
        general: data.webhooks.general || '',
        deploys: data.webhooks.deploys || '',
        logs: data.webhooks.logs || '',
        proj_web: data.webhooks.proj_web || '',
        proj_game: data.webhooks.proj_game || '',
        proj_trading: data.webhooks.proj_trading || '',
        proj_content: data.webhooks.proj_content || '',
        proj_iot: data.webhooks.proj_iot || '',
      };

      onSaveDiscordWebhooks(nextWebhooks);
      setWebhookDraft(nextWebhooks);
      setSetupChannels(Array.isArray(data.channels) ? data.channels : []);
      // Clear bot token from React memory immediately after successful setup
      setBotToken('');
      setSetupState('ok');
      setSetupMessage(
        'จัดห้อง Discord ครบ 12 ห้อง (3 หมวดหมู่) + Webhook เรียบร้อยแล้ว! ล้าง Bot Token ออกจากหน้าจอเพื่อความปลอดภัยแล้ว'
      );
    } catch {
      setSetupState('error');
      setSetupMessage('ไม่สามารถเรียก /api/discord-setup ได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  const handleSyncProjectsToDiscord = async () => {
    const cleanServerId = serverIdInput.trim();
    const cleanToken = botToken.trim();

    if (!/^\d{10,25}$/.test(cleanServerId)) {
      setSyncProjState('error');
      setSyncProjMessage('Server ID ต้องเป็นตัวเลข Discord Snowflake ที่ถูกต้อง');
      return;
    }
    if (!cleanToken) {
      setSyncProjState('error');
      setSyncProjMessage('กรุณาวาง Bot Token ในช่องด้านบนก่อนกดซิงค์การ์ดโปรเจค');
      return;
    }
    if (!projects || projects.length === 0) {
      setSyncProjState('error');
      setSyncProjMessage('ไม่พบรายการโปรเจคในคลังสำหรับซิงค์เข้าห้อง Discord');
      return;
    }

    setSyncProjState('running');
    setSyncProjMessage(`กำลังซิงค์การ์ดโปรเจค ${projects.length} รายการเข้าห้อง 📁 PROJECTS HUB...`);

    try {
      const res = await fetch('/api/discord-sync-projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          botToken: cleanToken,
          serverId: cleanServerId,
          projects,
        }),
      });

      const data = (await res.json()) as {
        status?: string;
        message?: string;
        totalProjects?: number;
        categoriesSynced?: number;
        messagesSent?: number;
        deletedMessages?: number;
        missingChannels?: string[];
        cleanupSkipped?: string[];
      };

      if (!res.ok || data.status !== 'ok') {
        setSyncProjState('error');
        setSyncProjMessage(data.message || `ซิงค์การ์ดโปรเจคไม่สำเร็จ (HTTP ${res.status})`);
        return;
      }

      const extras: string[] = [];
      if (data.deletedMessages && data.deletedMessages > 0) {
        extras.push(`ล้างการ์ดเดิม ${data.deletedMessages} ข้อความ`);
      }
      if (Array.isArray(data.cleanupSkipped) && data.cleanupSkipped.length > 0) {
        extras.push(`ข้ามการลบข้อความเก่าใน ${data.cleanupSkipped.join(', ')} (ขาดสิทธิ์ Manage Messages)`);
      }
      if (Array.isArray(data.missingChannels) && data.missingChannels.length > 0) {
        extras.push(`ยังไม่พบห้อง ${data.missingChannels.join(', ')} กรุณากดจัดห้องก่อน`);
      }

      setBotToken('');
      setSyncProjState('ok');
      setSyncProjMessage(
        `ซิงค์การ์ดโปรเจคสำเร็จ! (${data.totalProjects ?? projects.length} โปรเจค · ${data.categoriesSynced ?? 0} หมวด · ส่ง ${data.messagesSent ?? 0} ข้อความ)${extras.length ? ` — ${extras.join(' · ')}` : ''} · ล้าง Bot Token ออกจากหน้าจอแล้ว`
      );
    } catch {
      setSyncProjState('error');
      setSyncProjMessage('ไม่สามารถเรียก /api/discord-sync-projects ได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  const handleSaveManualWebhooks = () => {
    const cleaned: DiscordWebhooks = { ...webhookDraft };
    for (const key of DISCORD_CHANNEL_ORDER) {
      const val = (cleaned[key] || '').trim();
      if (val && !DISCORD_WEBHOOK_REGEX.test(val)) {
        setDiscordTestState('error');
        setDiscordTestMessage(
          `Webhook ของ ${DISCORD_CHANNEL_META[key].roomName} ไม่ถูกต้อง (ต้องขึ้นต้นด้วย https://discord.com/api/webhooks/...)`
        );
        return;
      }
      cleaned[key] = val;
    }
    onSaveDiscordWebhooks(cleaned);
    setDiscordTestState('ok');
    setDiscordTestMessage('บันทึก Webhook URL ทั้งหมดลงเครื่องเรียบร้อยแล้ว');
  };

  const handleTestSystemLog = async () => {
    const targetUrl = (webhookDraft.logs || discordWebhooks.logs || '').trim();
    if (!DISCORD_WEBHOOK_REGEX.test(targetUrl)) {
      setDiscordTestState('error');
      setDiscordTestMessage(
        'ยังไม่มี Webhook URL ที่ถูกต้องสำหรับห้อง #🪵-system-logs กรุณากดจัดห้องอัตโนมัติหรือวาง URL ก่อนทดสอบ'
      );
      return;
    }

    setDiscordTestState('sending');
    setDiscordTestMessage('กำลังส่งทดสอบ Error Log เข้าห้อง #🪵-system-logs...');

    try {
      const res = await fetch('/api/system-log', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl: targetUrl,
          appName: 'daily-radar',
          level: 'warn',
          message:
            'ทดสอบส่ง Error Log จากปุ่ม "ทดสอบส่ง Error Log" — ระบบ /api/system-log พร้อมรับแจ้งเตือนข้ามเว็บแอปแล้ว',
          url: window.location.href,
          stack: 'ManualDiagnosticCheck: triggered from SettingsTab (no real error occurred)',
        }),
      });
      const data = (await res.json()) as { status?: string; message?: string };
      if (!res.ok || data.status !== 'ok') {
        setDiscordTestState('error');
        setDiscordTestMessage(data.message || `ส่งไม่สำเร็จ (HTTP ${res.status})`);
        return;
      }
      setDiscordTestState('ok');
      setDiscordTestMessage('ส่งทดสอบ Error Log เข้า #🪵-system-logs สำเร็จ!');
    } catch {
      setDiscordTestState('error');
      setDiscordTestMessage('เกิดข้อผิดพลาดระหว่างเรียก /api/system-log');
    }
  };

  const handleTestDiscordAlert = async (channelKey: DiscordChannelKey = 'urgent') => {
    if (channelKey === 'logs') {
      await handleTestSystemLog();
      return;
    }

    const targetUrl = (webhookDraft[channelKey] || discordWebhooks[channelKey] || '').trim();
    if (!DISCORD_WEBHOOK_REGEX.test(targetUrl)) {
      setDiscordTestState('error');
      setDiscordTestMessage(
        `ยังไม่มี Webhook URL ที่ถูกต้องสำหรับ ${DISCORD_CHANNEL_META[channelKey].roomName}`
      );
      return;
    }

    setDiscordTestState('sending');
    setDiscordTestMessage(`กำลังส่งข้อความทดสอบเข้า ${DISCORD_CHANNEL_META[channelKey].roomName}...`);

    try {
      const res = await fetch('/api/discord-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          webhookUrl: targetUrl,
          title: `ทดสอบแจ้งเตือน ${DISCORD_CHANNEL_META[channelKey].roomName}`,
          summary: `ทดสอบส่งแจ้งเตือนจากเว็บแอป The Daily Radar — หมวด ${DISCORD_CHANNEL_META[channelKey].label} พร้อมใช้งานบน iPad และมือถือ`,
          sourceUrl: 'https://daily-radar-sepia.vercel.app',
        }),
      });
      const data = (await res.json()) as { status?: string; message?: string };
      if (!res.ok || data.status !== 'ok') {
        setDiscordTestState('error');
        setDiscordTestMessage(data.message || `ส่งไม่สำเร็จ (HTTP ${res.status})`);
        return;
      }
      setDiscordTestState('ok');
      setDiscordTestMessage(`ส่งแจ้งเตือนทดสอบเข้า ${DISCORD_CHANNEL_META[channelKey].roomName} สำเร็จ!`);
    } catch {
      setDiscordTestState('error');
      setDiscordTestMessage('เกิดข้อผิดพลาดระหว่างส่งทดสอบเข้า Discord');
    }
  };

  const handleCopyWebhookSecret = async (key: 'urgent' | 'deploys') => {
    const secretName =
      key === 'urgent' ? 'DISCORD_WEBHOOK_URGENT' : 'DISCORD_WEBHOOK_DEPLOYS';
    const roomName = DISCORD_CHANNEL_META[key].roomName;
    const target = (webhookDraft[key] || discordWebhooks[key] || '').trim();
    if (!target) {
      setDiscordTestState('error');
      setDiscordTestMessage(`ยังไม่มี Webhook ของห้อง ${roomName} ให้คัดลอก`);
      return;
    }
    try {
      await navigator.clipboard.writeText(target);
      setCopiedSecret(key);
      setDiscordTestState('ok');
      setDiscordTestMessage(
        `คัดลอก Webhook แล้ว — นำไปวางใน GitHub Secrets ชื่อ ${secretName} ได้เลย`
      );
      window.setTimeout(() => setCopiedSecret(null), 2500);
    } catch {
      setDiscordTestState('error');
      setDiscordTestMessage('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาคัดลอก URL จากช่องด้านล่างด้วยตนเอง');
    }
  };

  const handleRegisterCommands = async () => {
    const cleanAppId = appIdInput.trim();
    const cleanGuildId = serverIdInput.trim();
    const cleanToken = botToken.trim();

    if (!/^\d{10,25}$/.test(cleanAppId)) {
      setRegisterState('error');
      setRegisterMessage('Application ID ต้องเป็นตัวเลข Discord Snowflake ที่ถูกต้อง');
      return;
    }
    if (!/^\d{10,25}$/.test(cleanGuildId)) {
      setRegisterState('error');
      setRegisterMessage('Server ID (Guild ID) ต้องเป็นตัวเลข Discord Snowflake ที่ถูกต้อง');
      return;
    }
    if (!cleanToken) {
      setRegisterState('error');
      setRegisterMessage('กรุณาวาง Bot Token ในช่องด้านบนก่อนกดลงทะเบียนคำสั่ง');
      return;
    }

    setRegisterState('running');
    setRegisterMessage('กำลังลงทะเบียนคำสั่ง /check, /idea, /note, /project ในเซิร์ฟเวอร์ Discord...');

    try {
      const res = await fetch('/api/discord-register-commands', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          botToken: cleanToken,
          applicationId: cleanAppId,
          guildId: cleanGuildId,
        }),
      });

      const data = (await res.json()) as {
        status?: string;
        count?: number;
        commands?: string[];
        message?: string;
      };

      if (!res.ok || data.status !== 'ok') {
        setRegisterState('error');
        setRegisterMessage(data.message || `ลงทะเบียนคำสั่งไม่สำเร็จ (HTTP ${res.status})`);
        return;
      }

      const cmdList = Array.isArray(data.commands)
        ? data.commands.map((c) => `/${c}`).join(', ')
        : '/check, /idea, /note, /project';
      setBotToken('');
      setRegisterState('ok');
      setRegisterMessage(
        `ลงทะเบียนสำเร็จ ${data.count ?? 4} คำสั่ง (${cmdList})! ล้าง Bot Token ออกจากหน้าจอแล้ว คำสั่งพร้อมใช้งานใน Discord ทันที`
      );
    } catch {
      setRegisterState('error');
      setRegisterMessage('ไม่สามารถเรียก /api/discord-register-commands ได้ กรุณาลองใหม่อีกครั้ง');
    }
  };

  const handleCopyInteractionsUrl = async () => {
    try {
      await navigator.clipboard.writeText(INTERACTIONS_ENDPOINT_URL);
      setCopiedEndpoint(true);
      window.setTimeout(() => setCopiedEndpoint(false), 2500);
    } catch {
      setRegisterState('error');
      setRegisterMessage('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาคัดลอก Interactions Endpoint URL ด้วยตนเอง');
    }
  };

  return (
    <div className="space-y-6">
      {/* Discord Hub (TASK-002 + TASK-003) */}
      <section
        aria-label="Discord Hub แจ้งเตือนเด้งขึ้นจอ iPad และมือถือ"
        className="bg-paper border-2 border-ink p-5 sm:p-6 space-y-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-rust flex items-center gap-1.5">
              <MessageSquare className="size-3.5" aria-hidden="true" />
              <span>Discord Hub · Push Alerts & System Monitor</span>
            </p>
            <h2 className="editorial-serif text-2xl font-bold text-ink mt-0.5">
              Discord Hub (แจ้งเตือนเด้งขึ้นจอ iPad/มือถือ)
            </h2>
            <p className="text-sm text-ink-muted mt-1">
              สร้าง 3 หมวดหมู่ <strong>📡 THE DAILY RADAR</strong> (5 ห้องข่าว),{' '}
              <strong>🛠️ SYSTEM &amp; DEPLOYS</strong> (2 ห้องระบบ) และ{' '}
              <strong>📁 PROJECTS HUB</strong> (5 ห้องคลังโปรเจค) พร้อม Webhook อัตโนมัติในคลิกเดียว
            </p>
          </div>

          <span
            className={`px-2.5 py-1 text-xs font-semibold border tabular-nums shrink-0 ${
              connectedCount === TOTAL_DISCORD_ROOMS
                ? 'bg-forest-soft border-forest text-forest'
                : connectedCount > 0
                  ? 'bg-amber-rust-soft border-amber-rust text-amber-rust-dark'
                  : 'bg-stone-soft border-divider text-ink-muted'
            }`}
          >
            เชื่อมแล้ว {connectedCount}/{TOTAL_DISCORD_ROOMS} ห้อง
          </span>
        </div>

        {/* 1-Click Auto Setup Form */}
        <form
          onSubmit={handleAutoSetupDiscord}
          className="bg-stone-soft border border-divider p-4 sm:p-5 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="discord-server-id" className="block text-sm font-semibold text-ink mb-1">
                Discord Server ID (Guild ID)
              </label>
              <input
                id="discord-server-id"
                type="text"
                inputMode="numeric"
                value={serverIdInput}
                onChange={(e) => {
                  setServerIdInput(e.target.value);
                  onSaveDiscordServerId(e.target.value.trim());
                }}
                placeholder="1587346254889877557"
                className="w-full min-h-[44px] px-3 py-2 bg-paper border border-divider text-sm text-ink font-mono placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust"
              />
            </div>

            <div>
              <label htmlFor="discord-bot-token" className="block text-sm font-semibold text-ink mb-1">
                Discord Bot Token (ใช้ครั้งเดียว)
              </label>
              <input
                id="discord-bot-token"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder="วาง Bot Token ที่นี่..."
                className="w-full min-h-[44px] px-3 py-2 bg-paper border border-divider text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust"
              />
            </div>
          </div>

          <p className="text-xs text-ink-muted flex items-start gap-1.5 leading-relaxed">
            <ShieldCheck className="size-4 text-forest shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              <strong>ความปลอดภัย:</strong> Bot Token จะถูกส่งไปใช้งานครั้งเดียวเพื่อสร้างห้องและ Webhook แล้วล้างออกจากหน่วยความจำหน้าจอทันที <strong>ไม่เคยถูกบันทึกลง localStorage หรือฐานข้อมูลใดๆ</strong>
            </span>
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={setupState === 'running'}
              className="touch-target px-5 py-2.5 bg-amber-rust text-paper hover:bg-amber-rust-dark text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {setupState === 'running' ? (
                <RefreshCw className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Wand2 className="size-4" aria-hidden="true" />
              )}
              <span>จัดห้อง Discord อัตโนมัติ (12 ห้อง + Webhook)</span>
            </button>

            <button
              type="button"
              data-testid="sync-projects-discord-btn"
              onClick={() => void handleSyncProjectsToDiscord()}
              disabled={syncProjState === 'running'}
              className="touch-target px-4 py-2.5 bg-forest text-paper hover:opacity-90 text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              {syncProjState === 'running' ? (
                <RefreshCw className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <FolderSync className="size-4" aria-hidden="true" />
              )}
              <span>ซิงค์การ์ดโปรเจคเข้าห้อง Discord</span>
            </button>

            <button
              type="button"
              onClick={() => void handleTestDiscordAlert('urgent')}
              disabled={discordTestState === 'sending'}
              className="touch-target px-4 py-2.5 bg-ink text-paper hover:bg-amber-rust text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              <Send className="size-4" aria-hidden="true" />
              <span>ทดสอบส่งเข้า Discord</span>
            </button>

            <button
              type="button"
              onClick={() => void handleTestSystemLog()}
              disabled={discordTestState === 'sending'}
              className="touch-target px-4 py-2.5 border border-ink bg-paper text-ink hover:bg-stone-warm text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              <Bug className="size-4 text-crimson" aria-hidden="true" />
              <span>ทดสอบส่ง Error Log</span>
            </button>
          </div>

          {syncProjMessage && (
            <div
              role="status"
              data-testid="sync-projects-status"
              className={`p-3 border text-xs sm:text-sm flex items-start gap-2 ${
                syncProjState === 'ok'
                  ? 'bg-forest-soft border-forest text-forest'
                  : syncProjState === 'error'
                    ? 'bg-crimson-soft border-crimson text-crimson'
                    : 'bg-paper border-divider text-ink'
              }`}
            >
              {syncProjState === 'ok' ? (
                <CheckCircle2 className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : syncProjState === 'error' ? (
                <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <RefreshCw className="size-4 shrink-0 mt-0.5 animate-spin" aria-hidden="true" />
              )}
              <span>{syncProjMessage}</span>
            </div>
          )}

          {setupMessage && (
            <div
              role="status"
              className={`p-3 border text-xs sm:text-sm flex items-start gap-2 ${
                setupState === 'ok'
                  ? 'bg-forest-soft border-forest text-forest'
                  : setupState === 'error'
                    ? 'bg-crimson-soft border-crimson text-crimson'
                    : 'bg-paper border-divider text-ink'
              }`}
            >
              {setupState === 'ok' ? (
                <CheckCircle2 className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : setupState === 'error' ? (
                <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <RefreshCw className="size-4 shrink-0 mt-0.5 animate-spin" aria-hidden="true" />
              )}
              <span>{setupMessage}</span>
            </div>
          )}

          {setupChannels.length > 0 && (
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {setupChannels.map((ch) => (
                <li
                  key={ch.key}
                  className="px-3 py-2 bg-forest-soft border border-forest/40 text-forest text-xs flex items-center justify-between gap-2"
                >
                  <span className="font-semibold truncate">#{ch.name}</span>
                  <span className="shrink-0">
                    {ch.created ? 'สร้างใหม่' : 'มีอยู่แล้ว'} · Webhook พร้อม
                  </span>
                </li>
              ))}
            </ul>
          )}
        </form>

        {/* Compact 24/7 GitHub Secrets Quick-Links Helper Box */}
        <div className="bg-amber-rust-soft/45 border border-amber-rust/50 p-4 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-rust-dark flex items-center gap-1.5">
                <KeyRound className="size-3.5 shrink-0" aria-hidden="true" />
                <span>เปิดแจ้งเตือน 24 ชม. (GitHub Secrets)</span>
              </p>
              <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                คัดลอก Webhook ด้านล่างแล้วนำไปเพิ่มเป็น Repository Secret ใน GitHub Actions เพื่อเปิดแจ้งเตือนรีเซ็ตโควต้าและ Deploy อัตโนมัติตลอด 24 ชม.
              </p>
            </div>

            <a
              href={GITHUB_SECRETS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="touch-target px-3.5 py-2 bg-ink text-paper hover:bg-amber-rust text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <span>เปิดหน้า GitHub Secrets</span>
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleCopyWebhookSecret('urgent')}
              className="touch-target px-3.5 py-2 border border-divider bg-paper text-ink hover:bg-stone-warm text-xs font-medium inline-flex items-center justify-between gap-2 cursor-pointer min-w-0"
            >
              <span className="truncate font-mono font-semibold text-ink">
                DISCORD_WEBHOOK_URGENT
              </span>
              <span className="inline-flex items-center gap-1 shrink-0 text-amber-rust-dark">
                {copiedSecret === 'urgent' ? (
                  <>
                    <Check className="size-4 text-forest" aria-hidden="true" />
                    <span className="text-forest">คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-4" aria-hidden="true" />
                    <span>คัดลอก</span>
                  </>
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyWebhookSecret('deploys')}
              className="touch-target px-3.5 py-2 border border-divider bg-paper text-ink hover:bg-stone-warm text-xs font-medium inline-flex items-center justify-between gap-2 cursor-pointer min-w-0"
            >
              <span className="truncate font-mono font-semibold text-ink">
                DISCORD_WEBHOOK_DEPLOYS
              </span>
              <span className="inline-flex items-center gap-1 shrink-0 text-amber-rust-dark">
                {copiedSecret === 'deploys' ? (
                  <>
                    <Check className="size-4 text-forest" aria-hidden="true" />
                    <span className="text-forest">คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-4" aria-hidden="true" />
                    <span>คัดลอก</span>
                  </>
                )}
              </span>
            </button>
          </div>
        </div>

        {/* Slash Commands (/check, /idea, /note) — TASK-004 */}
        <div className="bg-stone-soft border border-divider p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-amber-rust flex items-center gap-1.5">
                <Terminal className="size-3.5 shrink-0" aria-hidden="true" />
                <span>Serverless HTTP Interactions · Zero VPS</span>
              </p>
              <h3 className="editorial-serif text-lg font-bold text-ink mt-0.5">
                Slash Commands (/check, /idea, /note, /project)
              </h3>
              <p className="text-xs text-ink-muted mt-0.5 leading-relaxed">
                ใช้ Bot Token ในช่องด้านบน (เฉพาะในหน่วยความจำ ไม่บันทึกลงเครื่อง) เพื่อลงทะเบียนคำสั่งเข้าเซิร์ฟเวอร์ Discord ของคุณทันที
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto] gap-3 items-end">
            <div className="min-w-0">
              <label
                htmlFor="discord-app-id"
                className="block text-sm font-semibold text-ink mb-1"
              >
                Discord Application ID
              </label>
              <input
                id="discord-app-id"
                type="text"
                inputMode="numeric"
                value={appIdInput}
                onChange={(e) => setAppIdInput(e.target.value)}
                placeholder={DEFAULT_DISCORD_APP_ID}
                className="w-full min-h-[44px] px-3 py-2 bg-paper border border-divider text-sm text-ink font-mono placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust"
              />
            </div>

            <button
              type="button"
              onClick={() => void handleRegisterCommands()}
              disabled={registerState === 'running'}
              className="touch-target px-4 py-2.5 bg-ink text-paper hover:bg-amber-rust text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer shrink-0"
            >
              {registerState === 'running' ? (
                <RefreshCw className="size-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Terminal className="size-4 shrink-0" aria-hidden="true" />
              )}
              <span>ลงทะเบียนคำสั่ง /check, /idea, /note, /project</span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="discord-interactions-url"
              className="block text-xs font-semibold text-ink"
            >
              Interactions Endpoint URL
            </label>
            <div className="flex flex-col sm:flex-row gap-2 min-w-0">
              <input
                id="discord-interactions-url"
                type="text"
                readOnly
                value={INTERACTIONS_ENDPOINT_URL}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 min-w-0 min-h-[44px] px-3 py-2 bg-paper border border-divider text-xs sm:text-sm text-ink font-mono focus:outline-none focus:border-amber-rust"
              />
              <button
                type="button"
                onClick={() => void handleCopyInteractionsUrl()}
                className="touch-target px-4 py-2 border border-ink bg-paper text-ink hover:bg-stone-warm text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
              >
                {copiedEndpoint ? (
                  <>
                    <Check className="size-4 text-forest" aria-hidden="true" />
                    <span className="text-forest">คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="size-4" aria-hidden="true" />
                    <span>คัดลอก URL</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {registerMessage && (
            <div
              role="status"
              className={`p-3 border text-xs sm:text-sm flex items-start gap-2 ${
                registerState === 'ok'
                  ? 'bg-forest-soft border-forest text-forest'
                  : registerState === 'error'
                    ? 'bg-crimson-soft border-crimson text-crimson'
                    : 'bg-paper border-divider text-ink'
              }`}
            >
              {registerState === 'ok' ? (
                <CheckCircle2 className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : registerState === 'error' ? (
                <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <RefreshCw className="size-4 shrink-0 mt-0.5 animate-spin" aria-hidden="true" />
              )}
              <span>{registerMessage}</span>
            </div>
          )}

          <div className="pt-3 border-t border-divider/80 text-xs text-ink-muted space-y-1.5">
            <p className="font-semibold text-ink">ตั้งค่าให้คำสั่งตอบกลับจริง (2 ขั้นตอน):</p>
            <ol className="list-decimal list-inside space-y-1 leading-relaxed">
              <li>
                เพิ่มค่า <code className="bg-stone-warm px-1 text-ink">DISCORD_PUBLIC_KEY</code> (จาก Discord Developer Portal → General Information → Public Key) ลงใน <strong>Vercel Environment Variables</strong> แล้ว Redeploy
              </li>
              <li>
                วาง Interactions Endpoint URL ด้านบนใน <strong>Discord Developer Portal → General Information → Interactions Endpoint URL</strong> แล้วกด Save Changes
              </li>
            </ol>
          </div>
        </div>

        {/* Manual Webhook Override per Channel (Grouped: 5 Radar + 2 System + 5 Projects) */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="editorial-serif text-lg font-bold text-ink">
              Webhook รายห้อง (12 ห้อง · 3 หมวดหมู่)
            </h3>
            <button
              type="button"
              onClick={handleSaveManualWebhooks}
              className="touch-target px-4 py-1.5 bg-paper border border-ink text-ink hover:bg-stone-warm text-xs font-semibold cursor-pointer"
            >
              บันทึก Webhook ทั้งหมด
            </button>
          </div>

          <div className="space-y-4">
            {DISCORD_GROUP_ORDER.map((groupKey) => {
              const group = DISCORD_GROUP_META[groupKey];
              const groupConnected = group.keys.filter((k) =>
                DISCORD_WEBHOOK_REGEX.test(webhookDraft[k] || '')
              ).length;
              return (
                <div key={groupKey} className="border border-divider">
                  <div className="px-3.5 py-2.5 bg-stone-warm border-b border-divider flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-xs sm:text-sm font-bold tracking-wide text-ink">
                        {group.title}
                      </h4>
                      <p className="text-[11px] text-ink-muted">{group.subtitle}</p>
                    </div>
                    <span className="text-[11px] font-semibold tabular-nums px-2 py-0.5 border border-divider bg-paper text-ink-muted">
                      {groupConnected}/{group.keys.length} พร้อมใช้
                    </span>
                  </div>

                  <div className="divide-y divide-divider">
                    {group.keys.map((key) => {
                      const meta = DISCORD_CHANNEL_META[key];
                      const isValid = DISCORD_WEBHOOK_REGEX.test(webhookDraft[key] || '');
                      return (
                        <div
                          key={key}
                          className="p-3.5 bg-paper flex flex-col lg:flex-row lg:items-center gap-2.5"
                        >
                          <div className="lg:w-64 shrink-0">
                            <div className="flex items-center justify-between lg:justify-start gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`size-2 rounded-full shrink-0 ${isValid ? 'bg-forest' : 'bg-ink-subtle/50'}`}
                                  aria-hidden="true"
                                />
                                <span className="text-sm font-semibold text-ink truncate">
                                  {meta.roomName}
                                </span>
                              </div>
                              <span
                                className={`text-[10px] font-semibold px-1.5 py-0.5 border shrink-0 ${
                                  isValid
                                    ? 'bg-forest-soft border-forest/40 text-forest'
                                    : 'bg-stone-soft border-divider text-ink-subtle'
                                }`}
                              >
                                {isValid ? 'พร้อมใช้' : 'ยังไม่เชื่อม'}
                              </span>
                            </div>
                            <p className="text-xs text-ink-muted mt-0.5 pl-4">{meta.label}</p>
                          </div>

                          <div className="flex-1 flex flex-col sm:flex-row gap-2 min-w-0">
                            <input
                              type="url"
                              aria-label={`Webhook URL สำหรับ ${meta.roomName}`}
                              value={webhookDraft[key] || ''}
                              onChange={(e) =>
                                setWebhookDraft((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                              placeholder="https://discord.com/api/webhooks/..."
                              className="flex-1 min-w-0 min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-xs sm:text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust"
                            />
                            <button
                              type="button"
                              onClick={() => void handleTestDiscordAlert(key)}
                              disabled={!isValid || discordTestState === 'sending'}
                              className="touch-target px-3 py-2 border border-divider bg-stone-soft hover:bg-stone-warm text-xs font-medium text-ink shrink-0 disabled:opacity-45 cursor-pointer"
                            >
                              ทดสอบ
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {discordTestMessage && (
            <div
              role="status"
              className={`p-3 border text-xs sm:text-sm flex items-start gap-2 ${
                discordTestState === 'ok'
                  ? 'bg-forest-soft border-forest text-forest'
                  : discordTestState === 'error'
                    ? 'bg-crimson-soft border-crimson text-crimson'
                    : 'bg-stone-soft border-divider text-ink'
              }`}
            >
              {discordTestState === 'ok' ? (
                <CheckCircle2 className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : discordTestState === 'error' ? (
                <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
              ) : (
                <RefreshCw className="size-4 shrink-0 mt-0.5 animate-spin" aria-hidden="true" />
              )}
              <span>{discordTestMessage}</span>
            </div>
          )}

          <p className="text-xs text-ink-subtle leading-relaxed">
            <strong>Cross-App Error Monitor:</strong> เว็บแอปอื่นๆ สามารถส่ง Error เข้ามาที่{' '}
            <code className="bg-stone-warm px-1 text-ink">POST /api/system-log</code> (รองรับ CORS) เพื่อแจ้งเตือนเข้าห้อง{' '}
            <code className="bg-stone-warm px-1 text-ink">#🪵-system-logs</code> ได้ทันที
          </p>
        </div>
      </section>

      {/* Watchlist Rules Manager */}
      <section className="bg-paper border border-divider p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-rust flex items-center gap-1.5">
              <Bell className="size-3.5" aria-hidden="true" />
              <span>Watchlist_Rules</span>
            </p>
            <h2 className="editorial-serif text-2xl font-bold text-ink mt-0.5">
              กฎดักข่าวและการแจ้งเตือน
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenNewWatchlist}
            className="touch-target px-4 py-2 bg-amber-rust text-paper hover:bg-amber-rust-dark text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>+ ตั้งดักข่าว</span>
          </button>
        </div>

        {watchlist.length === 0 ? (
          <div className="p-8 text-center border border-dashed border-divider text-sm text-ink-muted bg-stone-soft/40">
            ยังไม่มีกฎดักข่าว กด &ldquo;+ ตั้งดักข่าว&rdquo; เพื่อเริ่มต้น
          </div>
        ) : (
          <ul className="divide-y divide-divider border border-divider">
            {watchlist.map((rule) => (
              <li
                key={rule.Watch_ID}
                className={`p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                  rule.Active ? 'bg-paper' : 'bg-stone-soft/60 opacity-65'
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`px-2 py-0.5 font-bold uppercase text-[11px] ${
                        rule.Priority === 'urgent'
                          ? 'bg-crimson text-paper'
                          : rule.Priority === 'high'
                            ? 'bg-amber-rust text-paper'
                            : 'bg-stone-warm text-ink'
                      }`}
                    >
                      {rule.Priority === 'urgent' ? 'BREAKING' : rule.Priority.toUpperCase()}
                    </span>
                    <span className="px-2 py-0.5 border border-divider bg-stone-soft text-ink">
                      {CATEGORY_META[rule.Category].label}
                    </span>
                    <span className="text-ink-subtle">
                      รอบเช็ก: {SCHEDULE_LABELS[rule.Schedule_Mode] ?? rule.Schedule_Mode}
                    </span>
                  </div>
                  <h3 className="editorial-serif text-base font-bold text-ink">{rule.Title}</h3>
                  <p className="text-xs text-ink-muted">คำสำคัญ: {rule.Filter_Criteria}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleWatchlist(rule.Watch_ID)}
                    aria-pressed={rule.Active}
                    className="touch-target px-3 py-1.5 inline-flex items-center gap-1.5 border border-divider bg-stone-soft hover:bg-stone-warm text-xs font-medium text-ink cursor-pointer"
                  >
                    {rule.Active ? (
                      <>
                        <ToggleRight className="size-5 text-forest" aria-hidden="true" />
                        <span>เปิดใช้</span>
                      </>
                    ) : (
                      <>
                        <ToggleLeft className="size-5 text-ink-subtle" aria-hidden="true" />
                        <span>ปิดพัก</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteWatchlist(rule.Watch_ID)}
                    aria-label={`ลบกฎดักข่าว ${rule.Title}`}
                    className="touch-target px-3 py-1.5 inline-flex items-center justify-center border border-divider bg-paper hover:bg-crimson-soft hover:border-crimson hover:text-crimson text-ink-muted cursor-pointer"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Google Sheets 2-Way Sync Settings */}
      <section className="bg-stone-soft border border-divider p-5 sm:p-6 space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-amber-rust flex items-center gap-1.5">
            <Database className="size-3.5" aria-hidden="true" />
            <span>Track B · Google Sheets 2-Way Sync</span>
          </p>
          <h2 className="editorial-serif text-2xl font-bold text-ink mt-0.5">
            เชื่อมต่อ Google Apps Script Web App
          </h2>
          <p className="text-sm text-ink-muted mt-1">
            เชื่อมต่อกับสเปรดชีตกลาง{' '}
            <a
              href={CENTRAL_SHEET_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-rust font-medium underline underline-offset-2 inline-flex items-center gap-1"
            >
              <span>The Daily Radar</span>
              <ExternalLink className="size-3" aria-hidden="true" />
            </a>{' '}
            (ID: <code className="text-xs bg-stone-warm px-1 py-0.5">{CENTRAL_SHEET_ID}</code>) หากยังไม่วาง URL ระบบจะทำงานด้วย AGY Resets API สด + แคชบนอุปกรณ์อัตโนมัติ
          </p>
        </div>

        <form onSubmit={handleSaveUrl} className="space-y-3">
          <div>
            <label htmlFor="gas-url" className="block text-sm font-semibold text-ink mb-1">
              Google Apps Script Web App URL
            </label>
            <input
              id="gas-url"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/.../exec"
              className="w-full min-h-[44px] px-3 py-2 bg-paper border border-divider text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              className="touch-target px-4 py-2 bg-ink text-paper hover:bg-amber-rust text-sm font-semibold cursor-pointer"
            >
              บันทึก URL
            </button>

            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testState === 'testing'}
              className="touch-target px-4 py-2 bg-amber-rust text-paper hover:bg-amber-rust-dark text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw
                className={`size-4 ${testState === 'testing' ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>ทดสอบการเชื่อมต่อ</span>
            </button>

            {urlInput && (
              <button
                type="button"
                onClick={() => {
                  setUrlInput('');
                  onSaveAppsScriptUrl('');
                  setTestState('idle');
                  setTestMessage('ล้าง URL แล้ว — กลับสู่โหมดภายในเครื่อง');
                }}
                className="touch-target px-3.5 py-2 border border-divider bg-paper text-ink-muted hover:text-ink text-xs font-medium cursor-pointer"
              >
                ล้าง URL
              </button>
            )}
          </div>
        </form>

        {testMessage && (
          <div
            role="status"
            className={`p-3 border text-xs sm:text-sm flex items-start gap-2 ${
              testState === 'ok'
                ? 'bg-forest-soft border-forest text-forest'
                : testState === 'error'
                  ? 'bg-crimson-soft border-crimson text-crimson'
                  : 'bg-paper border-divider text-ink'
            }`}
          >
            {testState === 'ok' ? (
              <CheckCircle2 className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : testState === 'error' ? (
              <AlertCircle className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{testMessage}</span>
          </div>
        )}

        <div className="pt-3 border-t border-divider/80 text-xs text-ink-muted space-y-1.5">
          <p className="font-semibold text-ink">วิธีติดตั้ง apps-script/Code.gs (5 ขั้นตอน):</p>
          <ol className="list-decimal list-inside space-y-1 leading-relaxed">
            <li>เปิดสเปรดชีต The Daily Radar แล้วไปที่ Extensions → Apps Script</li>
            <li>วางโค้ดจากไฟล์ <code className="bg-stone-warm px-1">apps-script/Code.gs</code> ใน repo นี้</li>
            <li>(แนะนำ) เพิ่ม <code className="bg-stone-warm px-1">DISCORD_WEBHOOK_URGENT</code> ใน Project Settings → Script Properties (รองรับ <code className="bg-stone-warm px-1">TELEGRAM_BOT_TOKEN</code> และ <code className="bg-stone-warm px-1">TELEGRAM_CHAT_ID</code> แบบตัวเลือก)</li>
            <li>Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone)</li>
            <li>ตั้ง Time-driven Trigger ให้ฟังก์ชัน <code className="bg-stone-warm px-1">pollAgyResetsToSheet</code> ทำงานทุก 5 หรือ 10 นาที เพื่อส่งต่อทั้ง AGY Resets และแถวใหม่ใน <code className="bg-stone-warm px-1">Alerts_Feed</code> ไปยัง Discord อัตโนมัติ</li>
          </ol>
        </div>
      </section>

      {/* Attribution & Local Reset */}
      <section className="bg-paper border border-divider p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-ink-muted">
        <div className="space-y-1">
          <p className="font-semibold text-ink">ข้อมูลและลิขสิทธิ์</p>
          <p>
            เรดาร์โควต้า Antigravity:{' '}
            <a
              href={`${AGY_BASE_URL}/`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-amber-rust font-medium underline underline-offset-2"
            >
              Data from AGY Resets
            </a>
          </p>
        </div>

        <button
          type="button"
          onClick={onResetLocalCache}
          className="touch-target px-3.5 py-2 inline-flex items-center gap-1.5 border border-divider bg-stone-soft hover:bg-stone-warm text-ink font-medium cursor-pointer"
        >
          <RotateCcw className="size-3.5" aria-hidden="true" />
          <span>รีเซ็ตแคชบนเครื่อง</span>
        </button>
      </section>
    </div>
  );
}
