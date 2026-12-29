import { loadDiscordWebhooks } from './storage';

const DISCORD_WEBHOOK_REGEX = /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+$/;
const APP_NAME = 'daily-radar';
const MAX_UNIQUE_ERRORS_PER_SESSION = 5;

const seenSignatures = new Set<string>();
let installed = false;

export interface SystemLogPayload {
  webhookUrl?: string;
  appName?: string;
  level?: 'error' | 'warn' | 'info';
  message: string;
  url?: string;
  stack?: string;
}

function normalizeErrorReason(reason: unknown): { message: string; stack?: string } {
  if (reason instanceof Error) {
    return {
      message: reason.message || reason.name || 'Unhandled Error',
      stack: reason.stack,
    };
  }
  if (typeof reason === 'string') {
    return { message: reason };
  }
  try {
    return { message: JSON.stringify(reason) || 'Unhandled rejection' };
  } catch {
    return { message: String(reason ?? 'Unhandled rejection') };
  }
}

export async function reportSystemLog(payload: SystemLogPayload): Promise<Response | null> {
  const webhookUrl = (payload.webhookUrl ?? loadDiscordWebhooks().logs ?? '').trim();
  if (!DISCORD_WEBHOOK_REGEX.test(webhookUrl)) {
    return null;
  }

  return fetch('/api/system-log', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
    body: JSON.stringify({
      webhookUrl,
      appName: payload.appName || APP_NAME,
      level: payload.level ?? 'error',
      message: payload.message.slice(0, 1000),
      url: payload.url ?? (typeof window !== 'undefined' ? window.location.href : ''),
      stack: payload.stack ? payload.stack.slice(0, 1000) : undefined,
    }),
  });
}

function forwardRuntimeError(message: string, stack?: string, sourceHint?: string): void {
  const cleanMsg = (message || '').trim();
  if (!cleanMsg) return;
  // Prevent self-reporting loops if the system-log endpoint itself fails
  if (cleanMsg.includes('/api/system-log') || (sourceHint && sourceHint.includes('/api/system-log'))) {
    return;
  }

  const webhookUrl = (loadDiscordWebhooks().logs || '').trim();
  if (!DISCORD_WEBHOOK_REGEX.test(webhookUrl)) {
    return;
  }

  const signature = `${cleanMsg.slice(0, 160)}::${(stack ?? sourceHint ?? '').slice(0, 160)}`;
  if (seenSignatures.has(signature) || seenSignatures.size >= MAX_UNIQUE_ERRORS_PER_SESSION) {
    return;
  }
  seenSignatures.add(signature);

  void reportSystemLog({
    webhookUrl,
    appName: APP_NAME,
    level: 'error',
    message: cleanMsg,
    stack: stack || sourceHint,
  }).catch(() => {
    // Non-fatal: never throw inside global error handler
  });
}

export function installErrorReporter(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  window.addEventListener('error', (event: ErrorEvent) => {
    const err = event.error instanceof Error ? event.error : null;
    const message = event.message || err?.message || 'Runtime window error';
    const sourceHint = event.filename
      ? `${event.filename}:${event.lineno ?? 0}:${event.colno ?? 0}`
      : undefined;
    forwardRuntimeError(message, err?.stack, sourceHint);
  });

  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    const { message, stack } = normalizeErrorReason(event.reason);
    forwardRuntimeError(`Unhandled Promise Rejection: ${message}`, stack);
  });
}
