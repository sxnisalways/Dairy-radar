/**
 * The Daily Radar — Google Apps Script 2-Way Sync & Polling Backend
 * Target Spreadsheet ID: 1oRmZUihmCq7r2CjSvextJ4h8ZDEB1MbEJTtps0QnmFY
 *
 * Tabs & Exact Column Schemas:
 * - Alerts_Feed:     Alert_ID, Timestamp_ICT, Category, Urgency, Title, Summary, Tags, Source_Name, Source_URL, AI_Reason, Status, Pinned, Feedback
 * - AI_Preferences:  Rule_ID, Category, Rule_Type, Rule_Text, Active, Source, Updated_At
 * - Watchlist_Rules: Watch_ID, Title, Category, Priority, Filter_Criteria, Active, Schedule_Mode
 * - Projects_Index:  Project_ID, Name, Category, Status, Summary, Latest_Task, Commit_SHA, Live_URL, Repo_URL, Relay_URL, Updated_At
 *
 * Optional Script Properties (Project Settings -> Script Properties):
 * - SPREADSHEET_ID              (defaults to 1oRmZUihmCq7r2CjSvextJ4h8ZDEB1MbEJTtps0QnmFY)
 * - DISCORD_WEBHOOK_URGENT      (primary fallback for urgent/antigravity & unmatched alerts)
 * - DISCORD_WEBHOOK_ANTIGRAVITY (optional per-category webhook)
 * - DISCORD_WEBHOOK_GOLD        (optional per-category webhook)
 * - DISCORD_WEBHOOK_SCIENCE     (optional per-category webhook)
 * - DISCORD_WEBHOOK_GENERAL     (optional per-category webhook)
 * - DISCORD_SENT_ALERT_IDS      (auto-managed JSON array of last 200 dispatched Alert_IDs)
 * - TELEGRAM_BOT_TOKEN          (optional, enables Telegram alerts on new AGY resets)
 * - TELEGRAM_CHAT_ID            (optional, target Telegram chat or channel ID)
 */

var DEFAULT_SPREADSHEET_ID = '1oRmZUihmCq7r2CjSvextJ4h8ZDEB1MbEJTtps0QnmFY';
var AGY_RESETS_URL = 'https://agyresets.com/api/v1/resets?limit=5';
var LIVE_APP_URL = 'https://daily-radar-sepia.vercel.app';
var BANGKOK_TZ = 'Asia/Bangkok';
var DISCORD_WEBHOOK_REGEX = /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\/\d+\/[\w-]+$/;
var DISCORD_SENT_IDS_PROP = 'DISCORD_SENT_ALERT_IDS';
var DISCORD_SENT_IDS_MAX = 200;
var DISCORD_FIRST_RUN_MAX = 3;

var SCHEMAS = {
  Alerts_Feed: [
    'Alert_ID',
    'Timestamp_ICT',
    'Category',
    'Urgency',
    'Title',
    'Summary',
    'Tags',
    'Source_Name',
    'Source_URL',
    'AI_Reason',
    'Status',
    'Pinned',
    'Feedback',
  ],
  AI_Preferences: [
    'Rule_ID',
    'Category',
    'Rule_Type',
    'Rule_Text',
    'Active',
    'Source',
    'Updated_At',
  ],
  Watchlist_Rules: [
    'Watch_ID',
    'Title',
    'Category',
    'Priority',
    'Filter_Criteria',
    'Active',
    'Schedule_Mode',
  ],
  Projects_Index: [
    'Project_ID',
    'Name',
    'Category',
    'Status',
    'Summary',
    'Latest_Task',
    'Commit_SHA',
    'Live_URL',
    'Repo_URL',
    'Relay_URL',
    'Updated_At',
  ],
};

function getSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var sheetId = props.getProperty('SPREADSHEET_ID') || DEFAULT_SPREADSHEET_ID;
  return SpreadsheetApp.openById(sheetId);
}

function ensureSheet_(ss, tabName) {
  var sheet = ss.getSheetByName(tabName);
  var headers = SCHEMAS[tabName];
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/**
 * Optional one-time initializer to ensure all 3 tabs and exact headers exist.
 */
function setupSheets() {
  var ss = getSpreadsheet_();
  Object.keys(SCHEMAS).forEach(function (tabName) {
    ensureSheet_(ss, tabName);
  });
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function readTabAsObjects_(ss, tabName) {
  var sheet = ensureSheet_(ss, tabName);
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];

  var headers = values[0].map(function (h) {
    return String(h).trim();
  });
  var rows = [];

  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    var isEmpty = row.every(function (cell) {
      return cell === '' || cell === null || cell === undefined;
    });
    if (isEmpty) continue;

    var record = {};
    for (var c = 0; c < headers.length; c++) {
      var val = row[c];
      if (val instanceof Date) {
        record[headers[c]] = formatBangkokStamp_(val);
      } else {
        record[headers[c]] = val;
      }
    }
    rows.push(record);
  }
  return rows;
}

function findRowIndexById_(sheet, idColumnName, targetId) {
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) return -1;
  var headers = values[0].map(function (h) {
    return String(h).trim();
  });
  var colIdx = headers.indexOf(idColumnName);
  if (colIdx === -1) return -1;

  for (var i = 1; i < values.length; i++) {
    if (String(values[i][colIdx]).trim() === String(targetId).trim()) {
      return i + 1; // 1-indexed sheet row
    }
  }
  return -1;
}

function upsertRecord_(sheet, tabName, idColumnName, record) {
  var headers = SCHEMAS[tabName];
  var targetId = record[idColumnName];
  var rowValues = headers.map(function (h) {
    var val = record[h];
    return val === undefined || val === null ? '' : val;
  });

  var rowIndex = findRowIndexById_(sheet, idColumnName, targetId);
  if (rowIndex > 0) {
    sheet.getRange(rowIndex, 1, 1, headers.length).setValues([rowValues]);
    return { updated: true, row: rowIndex };
  }
  sheet.appendRow(rowValues);
  return { inserted: true, row: sheet.getLastRow() };
}

function setFieldById_(sheet, tabName, idColumnName, targetId, fieldName, value) {
  var headers = SCHEMAS[tabName];
  var colIdx = headers.indexOf(fieldName);
  if (colIdx === -1) return false;
  var rowIndex = findRowIndexById_(sheet, idColumnName, targetId);
  if (rowIndex === -1) return false;
  sheet.getRange(rowIndex, colIdx + 1).setValue(value);
  return true;
}

function deleteRowById_(sheet, idColumnName, targetId) {
  var rowIndex = findRowIndexById_(sheet, idColumnName, targetId);
  if (rowIndex === -1) return false;
  sheet.deleteRow(rowIndex);
  return true;
}

function formatBangkokStamp_(dateObj) {
  var d = dateObj instanceof Date ? dateObj : new Date(dateObj);
  if (isNaN(d.getTime())) {
    d = new Date();
  }
  return Utilities.formatDate(d, BANGKOK_TZ, 'yyyy-MM-dd HH:mm') + ' ICT';
}

/**
 * HTTP GET handler — serves complete structured JSON payload across all 4 tabs.
 */
function doGet(e) {
  try {
    var ss = getSpreadsheet_();
    var payload = {
      status: 'ok',
      spreadsheet_id: ss.getId(),
      updated_at: new Date().toISOString(),
      Alerts_Feed: readTabAsObjects_(ss, 'Alerts_Feed'),
      AI_Preferences: readTabAsObjects_(ss, 'AI_Preferences'),
      Watchlist_Rules: readTabAsObjects_(ss, 'Watchlist_Rules'),
      Projects_Index: readTabAsObjects_(ss, 'Projects_Index'),
    };
    return jsonResponse_(payload);
  } catch (err) {
    return jsonResponse_({
      status: 'error',
      message: String(err),
    });
  }
}

/**
 * HTTP POST handler — processes two-way transactional mutations from The Daily Radar PWA.
 * Accepts JSON body (sent as text/plain;charset=utf-8 to avoid GAS CORS preflight issues).
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({ status: 'error', message: 'Missing POST body' });
    }

    var body = JSON.parse(e.postData.contents);
    var action = String(body.action || '').trim();
    var ss = getSpreadsheet_();

    if (action === 'toggle_read') {
      var alertsSheet = ensureSheet_(ss, 'Alerts_Feed');
      var statusVal = body.Status === 'read' ? 'read' : 'unread';
      var updated = setFieldById_(alertsSheet, 'Alerts_Feed', 'Alert_ID', body.Alert_ID, 'Status', statusVal);
      return jsonResponse_({ status: 'ok', action: action, updated: updated });
    }

    if (action === 'mark_all_read') {
      var feedSheet = ensureSheet_(ss, 'Alerts_Feed');
      var ids = Array.isArray(body.Alert_IDs) ? body.Alert_IDs : [];
      var count = 0;
      ids.forEach(function (id) {
        if (setFieldById_(feedSheet, 'Alerts_Feed', 'Alert_ID', id, 'Status', 'read')) {
          count += 1;
        }
      });
      return jsonResponse_({ status: 'ok', action: action, updated_count: count });
    }

    if (action === 'toggle_pin') {
      var pinSheet = ensureSheet_(ss, 'Alerts_Feed');
      var pinnedVal = Boolean(body.Pinned);
      var pinOk = setFieldById_(pinSheet, 'Alerts_Feed', 'Alert_ID', body.Alert_ID, 'Pinned', pinnedVal);
      return jsonResponse_({ status: 'ok', action: action, updated: pinOk });
    }

    if (action === 'set_feedback') {
      var fbSheet = ensureSheet_(ss, 'Alerts_Feed');
      var fbVal = body.Feedback === 'like' || body.Feedback === 'dislike' ? body.Feedback : '';
      var fbOk = setFieldById_(fbSheet, 'Alerts_Feed', 'Alert_ID', body.Alert_ID, 'Feedback', fbVal);
      return jsonResponse_({ status: 'ok', action: action, updated: fbOk });
    }

    if (action === 'upsert_preference') {
      var prefSheet = ensureSheet_(ss, 'AI_Preferences');
      var prefRule = body.rule || {};
      if (!prefRule.Rule_ID) {
        prefRule.Rule_ID = 'pref-' + Date.now();
      }
      if (!prefRule.Updated_At) {
        prefRule.Updated_At = formatBangkokStamp_(new Date());
      }
      var prefRes = upsertRecord_(prefSheet, 'AI_Preferences', 'Rule_ID', prefRule);
      return jsonResponse_({ status: 'ok', action: action, result: prefRes });
    }

    if (action === 'delete_preference') {
      var delPrefSheet = ensureSheet_(ss, 'AI_Preferences');
      var delPrefOk = deleteRowById_(delPrefSheet, 'Rule_ID', body.Rule_ID);
      return jsonResponse_({ status: 'ok', action: action, deleted: delPrefOk });
    }

    if (action === 'upsert_watchlist') {
      var watchSheet = ensureSheet_(ss, 'Watchlist_Rules');
      var watchRule = body.rule || {};
      if (!watchRule.Watch_ID) {
        watchRule.Watch_ID = 'watch-' + Date.now();
      }
      var watchRes = upsertRecord_(watchSheet, 'Watchlist_Rules', 'Watch_ID', watchRule);
      return jsonResponse_({ status: 'ok', action: action, result: watchRes });
    }

    if (action === 'delete_watchlist') {
      var delWatchSheet = ensureSheet_(ss, 'Watchlist_Rules');
      var delWatchOk = deleteRowById_(delWatchSheet, 'Watch_ID', body.Watch_ID);
      return jsonResponse_({ status: 'ok', action: action, deleted: delWatchOk });
    }

    if (action === 'upsert_project') {
      var projSheet = ensureSheet_(ss, 'Projects_Index');
      var projectRecord = body.project || {};
      if (!projectRecord.Project_ID) {
        projectRecord.Project_ID = 'proj-' + Date.now();
      }
      if (!projectRecord.Updated_At) {
        projectRecord.Updated_At = formatBangkokStamp_(new Date());
      }
      var projRes = upsertRecord_(projSheet, 'Projects_Index', 'Project_ID', projectRecord);
      return jsonResponse_({ status: 'ok', action: action, result: projRes });
    }

    if (action === 'delete_project') {
      var delProjSheet = ensureSheet_(ss, 'Projects_Index');
      var delProjOk = deleteRowById_(delProjSheet, 'Project_ID', body.Project_ID);
      return jsonResponse_({ status: 'ok', action: action, deleted: delProjOk });
    }

    return jsonResponse_({ status: 'error', message: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse_({ status: 'error', message: String(err) });
  } finally {
    try {
      lock.releaseLock();
    } catch (ignore) {}
  }
}

/**
 * Scheduled Time-Driven Trigger function:
 * Fetches the 5 newest Antigravity quota resets from AGY Resets Public API,
 * deduplicates against existing Alerts_Feed rows using Alert_ID ("agy-<id>"),
 * appends novel resets, and optionally notifies Telegram Bot if configured.
 */
function pollAgyResetsToSheet() {
  var ss = getSpreadsheet_();
  var sheet = ensureSheet_(ss, 'Alerts_Feed');

  var existingValues = sheet.getDataRange().getValues();
  var existingIds = {};
  for (var i = 1; i < existingValues.length; i++) {
    var existingId = String(existingValues[i][0] || '').trim();
    if (existingId) {
      existingIds[existingId] = true;
    }
  }

  var response = UrlFetchApp.fetch(AGY_RESETS_URL, {
    method: 'get',
    muteHttpExceptions: true,
    headers: { Accept: 'application/json' },
  });

  if (response.getResponseCode() !== 200) {
    Logger.log('AGY Resets API returned HTTP ' + response.getResponseCode());
    return { status: 'error', code: response.getResponseCode() };
  }

  var parsed = JSON.parse(response.getContentText());
  var events = Array.isArray(parsed.data) ? parsed.data : [];
  var added = [];

  // Iterate oldest-to-newest among the 5 fetched so appends remain chronological
  for (var j = events.length - 1; j >= 0; j--) {
    var ev = events[j];
    var alertId = 'agy-' + String(ev.id);
    if (existingIds[alertId]) continue;

    var announcedMs = Date.parse(ev.announced_at || '');
    var isRecent = !isNaN(announcedMs) && (Date.now() - announcedMs) <= 24 * 60 * 60 * 1000;
    var models = Array.isArray(ev.models) ? ev.models.join(', ') : 'Antigravity';
    var plans = Array.isArray(ev.plans) ? ev.plans.join(', ') : 'unspecified';
    var author = ev.source && ev.source.author ? ev.source.author : 'agyresets';
    var sourceUrl = ev.source && ev.source.url ? ev.source.url : 'https://agyresets.com/';
    var timestampIct = formatBangkokStamp_(ev.announced_at || new Date());
    var title = 'รีเซ็ตโควต้า ' + models + ' (' + plans + ')';
    var summary = String(ev.text || '').trim();
    var tags = ['Antigravity', 'Quota Reset', models, ev.trigger || 'update']
      .filter(Boolean)
      .join(', ');
    var aiReason = isRecent
      ? 'ประกาศรีเซ็ตโควต้าภายใน 24 ชม. ล่าสุดจาก AGY Resets (@' + author + ')'
      : 'บันทึกประวัติรีเซ็ตโควต้าจาก AGY Resets (@' + author + ')';

    var newRow = [
      alertId,
      timestampIct,
      'antigravity',
      isRecent ? 'urgent' : 'high',
      title,
      summary,
      tags,
      'AGY Resets (@' + author + ')',
      sourceUrl,
      aiReason,
      'unread',
      false,
      '',
    ];

    sheet.appendRow(newRow);
    existingIds[alertId] = true;
    added.push({
      Alert_ID: alertId,
      Title: title,
      Timestamp_ICT: timestampIct,
      Summary: summary,
      Source_URL: sourceUrl,
    });
  }

  if (added.length > 0) {
    dispatchTelegramAlerts_(added);
  }

  var discordResult = syncAlertsFeedToDiscord();

  return {
    status: 'ok',
    added_count: added.length,
    discord: discordResult,
  };
}

function getDiscordWebhookForItem_(props, item) {
  var urgency = String(item.Urgency || '').trim().toLowerCase();
  var category = String(item.Category || '').trim().toLowerCase();
  var urgentUrl = String(props.getProperty('DISCORD_WEBHOOK_URGENT') || '').trim();

  var selectedUrl = '';
  if (urgency === 'urgent') {
    selectedUrl = urgentUrl;
  } else {
    var categoryPropMap = {
      antigravity: 'DISCORD_WEBHOOK_ANTIGRAVITY',
      gold: 'DISCORD_WEBHOOK_GOLD',
      science: 'DISCORD_WEBHOOK_SCIENCE',
      general: 'DISCORD_WEBHOOK_GENERAL',
    };
    var propName = categoryPropMap[category] || '';
    if (propName) {
      selectedUrl = String(props.getProperty(propName) || '').trim();
    }
    if (!selectedUrl) {
      selectedUrl = urgentUrl;
    }
  }

  if (!selectedUrl || !DISCORD_WEBHOOK_REGEX.test(selectedUrl)) {
    return '';
  }
  return selectedUrl;
}

function readSentDiscordIds_(props) {
  var raw = props.getProperty(DISCORD_SENT_IDS_PROP);
  if (!raw || String(raw).trim() === '') {
    return { isFirstRun: true, ids: [] };
  }
  try {
    var parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return { isFirstRun: true, ids: [] };
    }
    var cleaned = [];
    for (var i = 0; i < parsed.length; i++) {
      var id = String(parsed[i] || '').trim();
      if (id) cleaned.push(id);
    }
    return { isFirstRun: cleaned.length === 0, ids: cleaned };
  } catch (err) {
    Logger.log('Failed to parse ' + DISCORD_SENT_IDS_PROP + ', resetting state.');
    return { isFirstRun: true, ids: [] };
  }
}

function writeSentDiscordIds_(props, ids) {
  var uniqueMap = {};
  var deduped = [];
  for (var i = 0; i < ids.length; i++) {
    var id = String(ids[i] || '').trim();
    if (!id || uniqueMap[id]) continue;
    uniqueMap[id] = true;
    deduped.push(id);
  }
  if (deduped.length > DISCORD_SENT_IDS_MAX) {
    deduped = deduped.slice(deduped.length - DISCORD_SENT_IDS_MAX);
  }
  props.setProperty(DISCORD_SENT_IDS_PROP, JSON.stringify(deduped));
  return deduped;
}

function dispatchDiscordAlerts_(items) {
  var props = PropertiesService.getScriptProperties();
  var sentIds = [];
  var skippedCount = 0;
  var failedCount = 0;

  if (!Array.isArray(items) || items.length === 0) {
    return { sent_count: 0, skipped_count: 0, failed_count: 0, sent_ids: sentIds };
  }

  for (var i = 0; i < items.length; i++) {
    var item = items[i] || {};
    var alertId = String(item.Alert_ID || '').trim();
    var webhookUrl = getDiscordWebhookForItem_(props, item);
    if (!webhookUrl) {
      skippedCount += 1;
      Logger.log(
        'Discord dispatch skipped for ' + (alertId || 'unknown') + ': missing or invalid webhook URL.'
      );
      continue;
    }

    var isUrgent = String(item.Urgency || '').trim().toLowerCase() === 'urgent';
    var color = isUrgent ? 0xb91c1c : 0x1d4ed8;
    var title = String(item.Title || 'แจ้งเตือนใหม่จาก The Daily Radar').trim().slice(0, 250);
    var rawSummary = String(item.Summary || '').trim();
    var summary = rawSummary.length > 1500 ? rawSummary.slice(0, 1500) : rawSummary;
    var timestampIct = String(item.Timestamp_ICT || formatBangkokStamp_(new Date())).trim();
    var sourceName = String(item.Source_Name || 'The Daily Radar').trim();
    var sourceUrl = String(item.Source_URL || LIVE_APP_URL).trim();
    var hasHttpSource = /^https?:\/\//i.test(sourceUrl);
    var embedUrl = hasHttpSource ? sourceUrl : LIVE_APP_URL;

    var description = summary
      ? summary + '\n\nเปิดเว็บแอป: [The Daily Radar](' + LIVE_APP_URL + ')'
      : 'เปิดเว็บแอป: [The Daily Radar](' + LIVE_APP_URL + ')';

    var payload = {
      username: 'The Daily Radar',
      embeds: [
        {
          title: title,
          description: description,
          url: embedUrl,
          color: color,
          fields: [
            {
              name: 'เวลา (ICT)',
              value: timestampIct,
              inline: true,
            },
            {
              name: 'แหล่งข่าว',
              value: hasHttpSource ? '[' + sourceName + '](' + sourceUrl + ')' : sourceName,
              inline: true,
            },
          ],
          footer: {
            text: 'The Daily Radar • Alerts_Feed',
          },
        },
      ],
    };

    try {
      var res = UrlFetchApp.fetch(webhookUrl, {
        method: 'post',
        contentType: 'application/json',
        muteHttpExceptions: true,
        payload: JSON.stringify(payload),
      });
      var code = res && typeof res.getResponseCode === 'function' ? res.getResponseCode() : 0;
      if (code >= 200 && code < 300) {
        if (alertId) sentIds.push(alertId);
      } else {
        failedCount += 1;
        Logger.log('Discord dispatch failed for ' + (alertId || 'unknown') + ': HTTP ' + code);
      }
    } catch (err) {
      failedCount += 1;
      Logger.log('Discord dispatch error for ' + (alertId || 'unknown') + '.');
    }
  }

  return {
    sent_count: sentIds.length,
    skipped_count: skippedCount,
    failed_count: failedCount,
    sent_ids: sentIds,
  };
}

/**
 * Forwards new unread Alerts_Feed rows (written by pollAgyResetsToSheet or
 * Gemini Scheduled Actions) to Discord Webhooks with Script Property dedup.
 */
function syncAlertsFeedToDiscord() {
  var ss = getSpreadsheet_();
  var props = PropertiesService.getScriptProperties();
  var rows = readTabAsObjects_(ss, 'Alerts_Feed');
  if (rows.length === 0) {
    return { status: 'ok', dispatched_count: 0, skipped_count: 0, failed_count: 0 };
  }

  var state = readSentDiscordIds_(props);
  var seenMap = {};
  for (var i = 0; i < state.ids.length; i++) {
    seenMap[state.ids[i]] = true;
  }

  var updatedIds = state.ids.slice();
  var toDispatch = [];

  if (state.isFirstRun) {
    var unreadRows = [];
    for (var r = 0; r < rows.length; r++) {
      var row = rows[r];
      var id = String(row.Alert_ID || '').trim();
      if (!id) continue;
      var status = String(row.Status || '').trim().toLowerCase();
      if (status === 'read') {
        seenMap[id] = true;
        updatedIds.push(id);
      } else if (status === 'unread') {
        unreadRows.push(row);
      } else {
        seenMap[id] = true;
        updatedIds.push(id);
      }
    }

    // Cap first-run dispatch to at most the 3 newest unread rows
    var startIdx = unreadRows.length > DISCORD_FIRST_RUN_MAX
      ? unreadRows.length - DISCORD_FIRST_RUN_MAX
      : 0;
    for (var u = 0; u < unreadRows.length; u++) {
      var uRow = unreadRows[u];
      var uId = String(uRow.Alert_ID || '').trim();
      if (u >= startIdx) {
        toDispatch.push(uRow);
      } else {
        // Record older unread rows as already seen to prevent spam on the second run
        seenMap[uId] = true;
        updatedIds.push(uId);
      }
    }
  } else {
    for (var k = 0; k < rows.length; k++) {
      var nextRow = rows[k];
      var nextId = String(nextRow.Alert_ID || '').trim();
      if (!nextId || seenMap[nextId]) continue;
      var nextStatus = String(nextRow.Status || '').trim().toLowerCase();
      if (nextStatus === 'unread') {
        toDispatch.push(nextRow);
      }
    }
  }

  var dispatchRes = dispatchDiscordAlerts_(toDispatch);
  for (var s = 0; s < dispatchRes.sent_ids.length; s++) {
    updatedIds.push(dispatchRes.sent_ids[s]);
  }

  if (state.isFirstRun || dispatchRes.sent_ids.length > 0) {
    writeSentDiscordIds_(props, updatedIds);
  }

  return {
    status: 'ok',
    dispatched_count: dispatchRes.sent_count,
    skipped_count: dispatchRes.skipped_count,
    failed_count: dispatchRes.failed_count,
  };
}

function dispatchTelegramAlerts_(items) {
  var props = PropertiesService.getScriptProperties();
  var token = props.getProperty('TELEGRAM_BOT_TOKEN');
  var chatId = props.getProperty('TELEGRAM_CHAT_ID');
  if (!token || !chatId) return;

  var endpoint = 'https://api.telegram.org/bot' + token + '/sendMessage';

  items.forEach(function (item) {
    var message =
      '🚨 The Daily Radar\n' +
      item.Title + '\n' +
      'เวลา: ' + item.Timestamp_ICT + '\n\n' +
      item.Summary.slice(0, 500) + '\n\n' +
      'ต้นฉบับ: ' + item.Source_URL + '\n' +
      'Data from AGY Resets: https://agyresets.com/';

    try {
      UrlFetchApp.fetch(endpoint, {
        method: 'post',
        contentType: 'application/json',
        muteHttpExceptions: true,
        payload: JSON.stringify({
          chat_id: chatId,
          text: message,
          disable_web_page_preview: false,
        }),
      });
    } catch (err) {
      Logger.log('Telegram dispatch error: ' + err);
    }
  });
}
