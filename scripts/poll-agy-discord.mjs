#!/usr/bin/env node
/**
 * Zero-cost 24/7 AGY Resets -> Discord Webhook Poller
 * Intended for GitHub Actions (.github/workflows/radar-discord-poll.yml)
 *
 * Environment variables:
 * - DISCORD_WEBHOOK_URGENT: Discord Webhook URL for #🚨-breaking-urgent (optional; exits 0 cleanly if unset)
 * - STATE_FILE: Path to cache last seen reset ID (default: .cache/last-agy-reset-id.txt)
 */

import fs from 'node:fs';
import path from 'node:path';

const AGY_RESETS_URL = 'https://agyresets.com/api/v1/resets?limit=5';
const LIVE_APP_URL = 'https://daily-radar-sepia.vercel.app';
const WEBHOOK_URL_REGEX = /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+$/;
const WINDOW_MS = 12 * 60 * 60 * 1000; // 12 hours
const STATE_FILE = process.env.STATE_FILE || '.cache/last-agy-reset-id.txt';

function formatBangkokDisplay(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return (
    new Intl.DateTimeFormat('th-TH', {
      timeZone: 'Asia/Bangkok',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date) + ' น. (ICT)'
  );
}

function readSeenIds() {
  try {
    if (!fs.existsSync(STATE_FILE)) return new Set();
    const raw = fs.readFileSync(STATE_FILE, 'utf8').trim();
    if (!raw) return new Set();
    return new Set(
      raw
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean)
    );
  } catch {
    return new Set();
  }
}

function writeSeenIds(idSet) {
  try {
    fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
    const recent = [...idSet].slice(-50);
    fs.writeFileSync(STATE_FILE, recent.join('\n') + '\n', 'utf8');
  } catch (err) {
    console.warn('Warning: could not persist state file:', err?.message || err);
  }
}

async function main() {
  const webhookUrl = (process.env.DISCORD_WEBHOOK_URGENT || '').trim();

  if (!webhookUrl) {
    console.log(
      'DISCORD_WEBHOOK_URGENT is not set — skipping Discord push (dry-run mode). ' +
        'Add it under GitHub Repository Settings -> Secrets and variables -> Actions to enable 24/7 alerts.'
    );
    process.exit(0);
  }

  if (!WEBHOOK_URL_REGEX.test(webhookUrl)) {
    console.error('Error: DISCORD_WEBHOOK_URGENT does not match a valid Discord Webhook URL format.');
    process.exit(1);
  }

  const res = await fetch(AGY_RESETS_URL, {
    headers: { Accept: 'application/json' },
  });

  if (!res.ok) {
    console.error(`AGY Resets API returned HTTP ${res.status}`);
    process.exit(1);
  }

  const payload = await res.json();
  const events = Array.isArray(payload?.data) ? payload.data : [];
  if (events.length === 0) {
    console.log('No reset events returned by AGY Resets API.');
    return;
  }

  const seenIds = readSeenIds();
  const hasState = seenIds.size > 0;
  const nowMs = Date.now();

  // Select events that are either within the last 12 hours OR unseen relative to cached state
  const toNotify = events
    .filter((ev) => {
      const id = String(ev?.id || '').trim();
      if (!id || seenIds.has(id)) return false;
      const announcedMs = Date.parse(ev?.announced_at || '');
      if (!Number.isNaN(announcedMs) && nowMs - announcedMs <= WINDOW_MS) {
        return true;
      }
      // If we already have prior state, also notify if a brand-new ID appeared even if slightly delayed
      return hasState && events.indexOf(ev) === 0;
    })
    .reverse(); // send oldest-to-newest

  for (const ev of toNotify) {
    const id = String(ev.id);
    const models = Array.isArray(ev.models) && ev.models.length > 0 ? ev.models.join(', ') : 'Antigravity';
    const plans = Array.isArray(ev.plans) && ev.plans.length > 0 ? ev.plans.join(', ') : 'unspecified';
    const sourceUrl = ev?.source?.url || 'https://agyresets.com/';
    const author = ev?.source?.author ? `@${ev.source.author}` : 'AGY Resets';
    const summary = String(ev?.text || 'ตรวจพบประกาศรีเซ็ตโควต้าใหม่').trim().slice(0, 1500);

    const embed = {
      username: 'The Daily Radar',
      embeds: [
        {
          title: `🚨 รีเซ็ตโควต้า ${models} (${plans})`,
          description: `${summary}\n\nเปิดเว็บแอป: [The Daily Radar](${LIVE_APP_URL})`,
          url: sourceUrl,
          color: 0xb91c1c,
          fields: [
            {
              name: 'เวลาประกาศ (ICT)',
              value: formatBangkokDisplay(ev.announced_at),
              inline: true,
            },
            {
              name: 'แหล่งข่าว',
              value: `[${author}](${sourceUrl})`,
              inline: true,
            },
          ],
          footer: {
            text: 'Data from AGY Resets • agyresets.com',
          },
          timestamp: ev.announced_at || new Date().toISOString(),
        },
      ],
    };

    const postRes = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(embed),
    });

    if (!postRes.ok) {
      console.error(`Failed to send reset ${id} to Discord: HTTP ${postRes.status}`);
      process.exit(1);
    }

    console.log(`Dispatched AGY reset ${id} to Discord.`);
    seenIds.add(id);
  }

  // Always seed latest seen IDs so future runs can accurately detect newly published events
  for (const ev of events) {
    if (ev?.id) seenIds.add(String(ev.id));
  }
  writeSeenIds(seenIds);

  console.log(`Done. Checked ${events.length} events, notified ${toNotify.length}.`);
}

main().catch((err) => {
  console.error('Poller failed:', err?.message || err);
  process.exit(1);
});
