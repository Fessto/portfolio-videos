#!/usr/bin/env node
/**
 * build-feed-rss.mjs — сборка лент БЕЗ API-ключа (для GitHub Actions / любой машины,
 * где доступен youtube.com).
 *
 * Как работает:
 *   1. @handle канала → channelId (страница канала, RSS-автообнаружение).
 *   2. RSS-лента канала (youtube.com/feeds/videos.xml?channel_id=...) → последние 15 роликов:
 *      название, дата, просмотры, лайки (starRating), описание. Квоты нет.
 *   3. Длительность и признак эфира — через внутренний веб-клиент YouTube (youtubei player),
 *      с запасным вариантом — страница watch. Результат кэшируется в config/video-cache.json,
 *      поэтому каждый ролик проверяется один раз.
 *   4. Фильтры/оценка — те же, что в build-feed.mjs (белый список, Shorts, стоп-слова).
 *
 * Запуск: node generator/build-feed-rss.mjs
 */

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'config', 'channels.json');
const CHAN_CACHE_PATH = path.join(ROOT, 'config', 'channel-cache.json');
const VIDEO_CACHE_PATH = path.join(ROOT, 'config', 'video-cache.json');
const OUT_DIR = path.join(ROOT, 'site');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const HDRS = { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9' };
// публичный ключ веб-клиента YouTube (используется в самом youtube.com)
const INNERTUBE_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';
const INNERTUBE_CLIENT_VERSION = '2.20250701.01.00';
const DEFAULT_CAT = { edu: 'science', tech: 'programming', doc: 'doc-science' };

const log = (...a) => console.log('[feed-rss]', ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ------------------------------------------------------------------ utils */

function thumbUrl(id) {
  return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function shortText(s, n = 240) {
  const t = (s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
}

function decodeXml(s) {
  return String(s || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x?[0-9a-fA-F]+|\w+);/g, (m, e) => {
      if (e[0] === '#') {
        const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        try { return String.fromCodePoint(code); } catch { return m; }
      }
      return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e] ?? m;
    });
}

/** Оценка 0..100: свежесть + вовлечённость (лайки/просмотры) + охват. */
function scoreVideo(v, now) {
  const ageDays = Math.max(0, (now - Date.parse(v.published)) / 86400000);
  const recency = Math.pow(0.5, ageDays / 45);
  const likeRate = v.views > 0 ? v.likes / v.views : 0;
  const engagement = clamp(likeRate / 0.06, 0, 1);
  const reach = clamp(Math.log10(Math.max(v.views, 1)) / 6, 0, 1);
  return Math.round(100 * (0.5 * recency + 0.3 * engagement + 0.2 * reach));
}

async function readJson(p, fallback) {
  try { return JSON.parse(await readFile(p, 'utf8')); } catch { return fallback; }
}

async function fetchText(url, { asJson = false, method = 'GET', body = null, timeoutMs = 20000, attempt = 1 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const headers = { ...HDRS };
    if (body) headers['content-type'] = 'application/json';
    const res = await fetch(url, { method, body, headers, signal: ctrl.signal, redirect: 'follow' });
    const text = await res.text();
    if (!res.ok) {
      const retriable = res.status === 429 || res.status >= 500;
      if (retriable && attempt < 3) {
        await sleep(700 * attempt);
        return fetchText(url, { asJson, method, body, timeoutMs, attempt: attempt + 1 });
      }
      throw new Error(`HTTP ${res.status}`);
    }
    return asJson ? JSON.parse(text) : text;
  } catch (e) {
    if (attempt < 3 && (e.name === 'AbortError' || e.name === 'TypeError' || /HTTP 5|HTTP 429/.test(e.message || ''))) {
      await sleep(700 * attempt);
      return fetchText(url, { asJson, method, body, timeoutMs, attempt: attempt + 1 });
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/* ------------------------------------------------------ channels & rss */

function normalizeHandle(raw) {
  return '@' + String(raw || '').trim().replace(/^@/, '').replace(/^.*youtube\.com\//, '').replace(/[?#/].*$/, '');
}

async function resolveHandle(handle, cache) {
  const raw = String(handle || '').trim();
  if (/^UC[\w-]{22}$/.test(raw)) return raw;
  const key = normalizeHandle(raw);
  if (cache[key]) return cache[key];
  const html = await fetchText(`https://www.youtube.com/${key}`);
  const patterns = [
    /feeds\/videos\.xml\?channel_id=(UC[\w-]{22})/,
    /"externalId":"(UC[\w-]{22})"/,
    /itemprop="channelId"\s+content="(UC[\w-]{22})"/,
    /"channelId":"(UC[\w-]{22})"/,
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m) { cache[key] = m[1]; return m[1]; }
  }
  throw new Error(`не удалось определить channelId для ${key}`);
}

function parseRss(xml) {
  const entries = [];
  const re = /<entry>([\s\S]*?)<\/entry>/g;
  let m;
  while ((m = re.exec(xml))) {
    const e = m[1];
    const g = (r) => { const x = e.match(r); return x ? x[1] : ''; };
    const id = g(/<yt:videoId>([^<]+)<\/yt:videoId>/);
    if (!id) continue;
    const views = Number((e.match(/<media:statistics[^>]*\sviews="(\d+)"/) || [])[1] || 0);
    const likes = Number((e.match(/<media:starRating[^>]*\scount="(\d+)"/) || [])[1] || 0);
    entries.push({
      id,
      title: decodeXml(g(/<title>([\s\S]*?)<\/title>/)),
      published: g(/<published>([^<]+)<\/published>/),
      views,
      likes,
      desc: decodeXml(g(/<media:description>([\s\S]*?)<\/media:description>/)),
    });
  }
  return entries;
}

/* --------------------------------------------------- duration / liveinfo */

async function fetchVideoInfo(id) {
  // 1) внутренний веб-клиент YouTube (youtubei player)
  try {
    const body = JSON.stringify({
      context: { client: { clientName: 'WEB', clientVersion: INNERTUBE_CLIENT_VERSION, hl: 'en', gl: 'US' } },
      videoId: id,
      contentCheckOk: true,
      racyCheckOk: true,
    });
    const j = await fetchText(`https://www.youtube.com/youtubei/v1/player?key=${INNERTUBE_KEY}&prettyPrint=false`, {
      asJson: true, method: 'POST', body, timeoutMs: 15000,
    });
    const vd = j && j.videoDetails;
    const status = j && j.playabilityStatus && j.playabilityStatus.status;
    const mf = j && j.microformat && j.microformat.playerMicroformatRenderer;
    if (vd && vd.lengthSeconds) {
      const live = !!(vd.isLiveContent && !vd.isLive) || !!(mf && mf.liveBroadcastDetails && (mf.liveBroadcastDetails.isLiveNow || mf.liveBroadcastDetails.isUpcoming));
      const dur = Number(vd.lengthSeconds);
      // у завершённых трансляций isLiveContent=true — не считаем их эфиром, если длительность есть
      return { duration: Number.isFinite(dur) ? dur : null, live: !!live, ok: status === 'OK' };
    }
  } catch { /* пробуем запасной вариант */ }

  // 2) страница watch
  try {
    const html = await fetchText(`https://www.youtube.com/watch?v=${encodeURIComponent(id)}&hl=en`, { timeoutMs: 20000 });
    const liveNow = /"isLiveNow":true/.test(html) || /"isLive":true/.test(html);
    const upcoming = /"isUpcoming":true/.test(html) || /"liveBroadcastContent":"upcoming"/.test(html);
    let dur = null;
    const m1 = html.match(/"lengthSeconds":"(\d+)"/);
    if (m1) dur = Number(m1[1]);
    else {
      const m2 = html.match(/"approxDurationMs":"(\d+)"/);
      if (m2) dur = Math.round(Number(m2[1]) / 1000);
    }
    if (dur != null || liveNow || upcoming) return { duration: dur, live: liveNow || upcoming, ok: true };
  } catch { /* ignore */ }

  return { duration: null, live: false, ok: false };
}

/* --------------------------------------------------------------- builder */

async function buildRssFeed(config) {
  const now = Date.now();
  const chanCache = await readJson(CHAN_CACHE_PATH, {});
  const videoCache = await readJson(VIDEO_CACHE_PATH, {});
  const issues = [];

  const blocklist = (config.blocklist || []).map((w) => w.toLowerCase()).filter(Boolean);
  const hasBlocked = (text) => {
    const low = text.toLowerCase();
    return blocklist.some((w) => low.includes(w));
  };

  // 1. handle → channelId
  const resolved = await pool(config.channels, 4, async (ch) => {
    try {
      const id = await resolveHandle(ch.id, chanCache);
      return { ch, id };
    } catch (e) {
      issues.push(`${ch.name || ch.id}: ${e.message}`);
      return null;
    }
  });
  const channels = resolved.filter(Boolean);

  // 2. RSS каждого канала
  const perChannel = config.perChannel || 12;
  const feeds = await pool(channels, 4, async ({ ch, id }) => {
    try {
      const xml = await fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`);
      const entries = parseRss(xml).slice(0, perChannel);
      if (!entries.length) issues.push(`${ch.name || ch.id}: RSS пуст`);
      return { ch, id, entries };
    } catch (e) {
      issues.push(`${ch.name || ch.id}: RSS — ${e.message}`);
      return { ch, id, entries: [] };
    }
  });

  // 3. кандидаты (стоп-слова и минимум просмотров — до запроса длительности)
  const candidates = [];
  for (const f of feeds) {
    for (const e of f.entries) {
      if (!e.title || !e.published) continue;
      if (e.views < (config.minViews || 0)) continue;
      if (hasBlocked(e.title)) continue;
      candidates.push({ ...e, ch: f.ch, channelId: f.id });
    }
  }

  // 4. длительность/эфир — из кэша или запросом (параллельно 6)
  const newCache = {};
  let fetched = 0;
  await pool(candidates, 6, async (c) => {
    const cached = videoCache[c.id];
    if (cached && (cached.duration != null || cached.checkedAt)) {
      c.duration = cached.duration;
      c.live = !!cached.live;
    } else {
      const info = await fetchVideoInfo(c.id);
      if (info.ok) fetched++;
      c.duration = info.duration;
      c.live = info.live;
      await sleep(60); // мягкий троттлинг
    }
    newCache[c.id] = { duration: c.duration != null ? c.duration : null, live: !!c.live, checkedAt: new Date(now).toISOString().slice(0, 10) };
  });

  // 5. фильтры и оценка
  const items = [];
  for (const c of candidates) {
    const topic = c.ch.topic || 'edu';
    const cats = (Array.isArray(c.ch.cats) && c.ch.cats.length ? c.ch.cats : c.ch.cat ? [c.ch.cat] : [DEFAULT_CAT[topic] || 'science']).filter(Boolean);
    const minDur = config.minDurationSec?.[topic] ?? config.minDurationSec?.default ?? 180;
    if (c.live) continue;
    if (c.duration != null && c.duration < minDur) continue; // Shorts и мелочь
    const item = {
      id: c.id,
      title: c.title,
      channel: c.ch.name || '',
      channelId: c.channelId || c.channelId,
      lang: c.ch.lang || 'en',
      topic,
      cats,
      duration: c.duration != null ? c.duration : null,
      published: c.published,
      views: c.views,
      likes: c.likes,
      thumb: thumbUrl(c.id),
      url: `https://www.youtube.com/watch?v=${c.id}`,
      desc: shortText(c.desc),
    };
    item.score = scoreVideo(item, now);
    items.push(item);
  }
  items.sort((a, b) => b.score - a.score);

  await writeFile(CHAN_CACHE_PATH, JSON.stringify(chanCache, null, 2) + '\n', 'utf8');
  await writeFile(VIDEO_CACHE_PATH, JSON.stringify(newCache, null, 2) + '\n', 'utf8');
  log(`Проверено кандидатов: ${candidates.length}, новых запросов длительности: ${fetched}, в ленте: ${items.length}`);

  return { generatedAt: new Date(now).toISOString(), demo: false, source: 'rss', channels: channels.length, issues, items };
}

async function writeFeeds(feed) {
  const json = (o) => JSON.stringify(o, null, 2) + '\n';
  await writeFile(path.join(OUT_DIR, 'feed.json'), json(feed), 'utf8');
  for (const lang of ['ru', 'en']) {
    const items = feed.items.filter((it) => it.lang === lang);
    await writeFile(path.join(OUT_DIR, `feed.${lang}.json`), json({ ...feed, lang, count: items.length, items }), 'utf8');
  }
}

async function main() {
  const config = await readJson(CONFIG_PATH, null);
  if (!config) throw new Error(`Не найден ${CONFIG_PATH}`);
  log(`Каналов в конфиге: ${config.channels.length}`);
  const feed = await buildRssFeed(config);

  if (feed.issues.length) {
    log(`Предупреждения (${feed.issues.length}):`);
    for (const i of feed.issues) log('  •', i);
  }
  await writeFeeds(feed);

  const byLang = {};
  const byTopic = {};
  for (const it of feed.items) {
    byLang[it.lang] = (byLang[it.lang] || 0) + 1;
    byTopic[it.topic] = (byTopic[it.topic] || 0) + 1;
  }
  log(`Готово: ${feed.items.length} роликов (${Object.entries(byLang).map(([k, v]) => `${k}: ${v}`).join(', ') || 'пусто'}; ${Object.entries(byTopic).map(([k, v]) => `${k}: ${v}`).join(', ') || 'пусто'})`);
  if (!feed.items.length) {
    console.error('[feed-rss] Лента пустая — проверь доступность youtube.com и предупреждения выше.');
    process.exit(2);
  }
}

main().catch((e) => {
  console.error('[feed-rss] Ошибка:', e.message);
  process.exit(1);
});
