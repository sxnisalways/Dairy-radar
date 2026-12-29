# The Daily Radar

Personal AI News & Alert Hub built with the **Warm Editorial Paper** (Style #04) design system, designed for iPad Safari/PWA and Desktop Web.

## Features

- **Style #04 Warm Editorial Paper**: Paper Canvas (`#FAF7F2`), Stone Surfaces (`#F3EEE5`, `#EFE9DE`), Deep Ink (`#1C1917`), Warm Amber-Rust Accent (`#B45309`), Editorial Crimson BREAKING Badges (`#B91C1C`), Hairline Dividers (`#D6CEC2`).
- **Editorial Thai Typography**: `Noto Serif Thai` for masthead/headlines, `IBM Plex Sans Thai` + `Inter` for controls and body.
- **Track A — Live AGY Resets Public API**: Fetches `/api/v1/status` and `/api/v1/resets?limit=15` every 5 minutes (plus manual refresh), converts timestamps to `Asia/Bangkok` (ICT +07:00), marks events within 24h as `BREAKING`, deduplicates by `Alert_ID`, and displays persistent `Data from AGY Resets` attribution linking to https://agyresets.com/.
- **Track B — Google Sheets 2-Way Sync**: Production-ready `apps-script/Code.gs` implementing `doGet`, `doPost`, and `pollAgyResetsToSheet` (with optional Telegram Bot notifications via Script Properties) matching the 3-tab schema (`Alerts_Feed`, `AI_Preferences`, `Watchlist_Rules`).
- **Interactive Flows**: 5 category filter pills with live unread badges, 4 status sub-filters, live search, Reading Detail `<dialog>` modal with `AI_Reason` callout box, Pin/Read toggles (44px touch targets), AI feedback buttons (`เก็บแนวนี้ไว้` / `ไม่ต้องส่งแนวนี้`) that auto-create boost/mute rules in `เทรน AI`, and Watchlist rule management (`+ ตั้งดักข่าว`).
- **PWA & iPad Ready**: `manifest.webmanifest`, service worker (`sw.js`) for offline app shell caching, Apple touch icons, safe-area insets, and zero horizontal overflow across mobile, tablet (820×1180), and desktop (1280×800).

## Local Development

```bash
npm install
npm run dev
npm run typecheck
npm run build
```

## Google Apps Script Setup (`apps-script/Code.gs`)

1. Open Central Google Sheet (`1oRmZUihmCq7r2CjSvextJ4h8ZDEB1MbEJTtps0QnmFY`) → **Extensions → Apps Script**.
2. Paste `apps-script/Code.gs`.
3. Optionally configure Script Properties: `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`.
4. Deploy as **Web app** (`Execute as: Me`, `Who has access: Anyone`).
5. Paste the Web App URL into the **แจ้งเตือน** tab in The Daily Radar and click **ทดสอบการเชื่อมต่อ**.
6. Set a time-driven trigger for `pollAgyResetsToSheet` every 5–10 minutes.

## Attribution

Data from AGY Resets (https://agyresets.com/).
