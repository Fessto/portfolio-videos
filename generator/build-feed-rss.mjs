#!/usr/bin/env node
/**
 * build-feed-rss.mjs — сборка лент БЕЗ API-ключа (для GitHub Actions / любой машины,
 * где доступен youtube.com).
 *
 * Как работает:
 *   1. @handle канала → channelId (RSS-автообнаружение на странице канала).
 *   2. RSS-лента канала (youtube.com/feeds/videos.xml?channel_id=...) → последние 15 роликов:
 *      название, дата, просмотры, лайки (starRating), описание. Квоты нет.
 *   3. Страница канала /videos → карта {videoId: длительность} по длинным роликам
 *      (вкладка «Видео» не содержит Shorts). Если ролика из RSS нет в этой карте —
 *      это Shorts / эфир / премьера, он отбрасывается. Длительность берётся из бейджа
 *      превью, поэтому не нужны запросы к плееру (которые GitHub-раннеры блокируют).
 *   4. Фильтры и оценка — те же, что в build-feed.mjs (белый список, Shorts, стоп-слова).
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
const OUT_DIR = path.join(ROOT, 'site');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const HDRS = { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9', cookie: 'SOCS=CAI; CONSENT=YES+1' };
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

/** "19:24" → 1164, "1:02:03" → 3723 */
function parseDurationText(s) {
  const t = String(s || '').trim();
  if (!/^\d{1,2}(:\d{1,2}){1,2}$/.test(t)) return null;
  const p = t.split(':').map(Number);
  if (p.length === 2) return p[0] * 60 + p[1];
  return p[0] * 3600 + p[1] * 60 + p[2];
}

/** Оценка 0..100: свежесть + вовлечённость (лайки/просмотры) + охват. */
function scoreVideo(v, now) {
  const ageDays = Math.max(0, (Date.parse(v.published) ? (now - Date.parse(v.published)) / 86400000 : 365));
  const recency = Math.pow(0.5, ageDays / 45);
  const likeRate = v.views > 0 ? v.likes / v.views : 0;
  const engagement = clamp(likeRate / 0.06, 0, 1);
  const reach = clamp(Math.log10(Math.max(v.views, 1)) / 6, 0, 1);
  return Math.round(100 * (0.5 * recency + 0.3 * engagement + 0.2 * reach));
}

async function readJson(p, fallback) {
  try { return JSON.parse(await readFile(p, 'utf8')); } catch { return fallback; }
}

async function fetchText(url, { timeoutMs = 25000, attempt = 1 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: HDRS, signal: ctrl.signal, redirect: 'follow' });
    const text = await res.text();
    if (!res.ok) {
      if ((res.status === 429 || res.status >= 500) && attempt < 2) {
        await sleep(800 * attempt);
        return fetchText(url, { timeoutMs, attempt: attempt + 1 });
      }
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return text;
  } catch (e) {
    if (attempt < 2 && (e.name === 'AbortError' || e.name === 'TypeError')) {
      await sleep(800);
      return fetchText(url, { timeoutMs, attempt: attempt + 1 });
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

/**
 * Разбор страницы канала /videos → Map(videoId → длительность в секундах | null).
 * Поддерживает новый формат (lockupViewModel + thumbnailBadgeViewModel) и старый (videoRenderer + lengthText).
 * Shorts и эфиры на вкладке /videos отсутствуют → их id в карту не попадут.
 */
function parseVideosPage(html) {
  const map = new Map();

  // новый формат
  const lockups = html.split('"lockupViewModel":{').slice(1);
  for (const full of lockups) {
    const chunk = full.slice(0, 6000);
    const id = (chunk.match(/"contentId":"([\w-]{11})"/) || [])[1];
    if (!id || map.has(id)) continue;
    const m = chunk.match(/"thumbnailBadgeViewModel":\{"text":"((?:\d{1,2}:)?\d{1,2}:\d{2})"/)
      || chunk.match(/"text":"((?:\d{1,2}:)?\d{1,2}:\d{2})"/);
    map.set(id, m ? parseDurationText(m[1]) : null);
  }

  // старый формат
  const renderers = html.split('"videoRenderer":{').slice(1);
  for (const full of renderers) {
    const chunk = full.slice(0, 6000);
    const id = (chunk.match(/"videoId":"([\w-]{11})"/) || [])[1];
    if (!id || map.has(id)) continue;
    const m = chunk.match(/"lengthText":\{[^}]*"simpleText":"((?:\d{1,2}:)?\d{1,2}:\d{2})"/);
    map.set(id, m ? parseDurationText(m[1]) : null);
  }

  return map;
}

/* --------------------------------------------------------------- builder */

async function buildRssFeed(config) {
  const now = Date.now();
  const chanCache = await readJson(CHAN_CACHE_PATH, {});
  const issues = [];
  const diag = [];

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

  // 2. RSS + страница /videos каждого канала
  const perChannel = config.perChannel || 12;
  const feeds = await pool(channels, 4, async ({ ch, id }) => {
    let entries = [];
    let videoMap = new Map();
    let rssOk = false;
    let videosOk = false;
    try {
      const xml = await fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`);
      entries = parseRss(xml).slice(0, perChannel);
      rssOk = true;
      if (!entries.length) issues.push(`${ch.name || ch.id}: RSS пуст`);
    } catch (e) {
      issues.push(`${ch.name || ch.id}: RSS — ${e.message}`);
    }
    try {
      const html = await fetchText(`https://www.youtube.com/channel/${id}/videos?hl=en&gl=US`);
      videoMap = parseVideosPage(html);
      videosOk = videoMap.size > 0;
      if (!videosOk) issues.push(`${ch.name || ch.id}: на странице /videos не найдено роликов`);
    } catch (e) {
      issues.push(`${ch.name || ch.id}: /videos — ${e.message}`);
    }
    return { ch, id, entries, videoMap, rssOk, videosOk };
  });

  // 3. кандидаты (стоп-слова и минимум просмотров — сразу)
  const items = [];
  let skippedShorts = 0;
  for (const f of feeds) {
    const topic = f.ch.topic || 'edu';
    const cats = (Array.isArray(f.ch.cats) && f.ch.cats.length ? f.ch.cats : f.ch.cat ? [f.ch.cat] : [DEFAULT_CAT[topic] || 'science']).filter(Boolean);
    const subs = (Array.isArray(f.ch.subs) ? f.ch.subs : []).filter(Boolean);
    const minDur = config.minDurationSec?.[topic] ?? config.minDurationSec?.default ?? 180;
    let kept = 0, shorts = 0, shortDur = 0;

    for (const e of f.entries) {
      if (!e.title || !e.published) continue;
      if (e.views < (config.minViews || 0)) continue;
      if (hasBlocked(e.title)) continue;

      let duration = null;
      if (f.videosOk) {
        if (!f.videoMap.has(e.id)) { shorts++; continue; } // Shorts / эфир / премьера — нет на вкладке «Видео»
        duration = f.videoMap.get(e.id);
        if (duration != null && duration < minDur) { shortDur++; continue; }
      }

      const item = {
        id: e.id,
        title: e.title,
        channel: f.ch.name || '',
        channelId: f.id,
        lang: f.ch.lang || 'en',
        topic,
        cats,
        subs,
        duration,
        published: e.published,
        views: e.views,
        likes: e.likes,
        thumb: thumbUrl(e.id),
        url: `https://www.youtube.com/watch?v=${e.id}`,
        desc: shortText(e.desc),
      };
      item.score = scoreVideo(item, now);
      items.push(item);
      kept++;
    }
    skippedShorts += shorts + shortDur;
    diag.push(`${(f.ch.name || f.ch.id).padEnd(28)} rss=${String(f.entries.length).padStart(2)} videos=${String(f.videoMap.size).padStart(2)} kept=${String(kept).padStart(2)} shorts/x=${shorts + shortDur}${f.videosOk ? '' : ' [videos FAIL]'}`);
  }

  items.sort((a, b) => b.score - a.score);

  await writeFile(CHAN_CACHE_PATH, JSON.stringify(chanCache, null, 2) + '\n', 'utf8');
  log('Диагностика по каналам:');
  for (const d of diag) log('  ' + d);
  log(`Кандидатов в ленте: ${items.length}, отсеяно Shorts/коротких: ${skippedShorts}`);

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
  let noDur = 0;
  for (const it of feed.items) {
    byLang[it.lang] = (byLang[it.lang] || 0) + 1;
    byTopic[it.topic] = (byTopic[it.topic] || 0) + 1;
    if (it.duration == null) noDur++;
  }
  log(`Готово: ${feed.items.length} роликов (${Object.entries(byLang).map(([k, v]) => `${k}: ${v}`).join(', ') || 'пусто'}; ${Object.entries(byTopic).map(([k, v]) => `${k}: ${v}`).join(', ') || 'пусто'}; без длительности: ${noDur})`);
  if (!feed.items.length) {
    console.error('[feed-rss] Лента пустая — проверь доступность youtube.com и предупреждения выше.');
    process.exit(2);
  }
}

main().catch((e) => {
  console.error('[feed-rss] Ошибка:', e.message);
  process.exit(1);
});
