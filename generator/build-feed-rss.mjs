#!/usr/bin/env node
/**
 * build-feed-rss.mjs — сборка лент БЕЗ API-ключа (для GitHub Actions / любой машины,
 * где доступен youtube.com).
 *
 * Источники по каждому каналу:
 *   1. Страница канала /videos (вкладка «Видео», без Shorts и эфиров): до 30 последних
 *      длинных роликов — id, название, длительность (бейдж превью), просмотры и дата
 *      (относительная подпись «2 дня назад» → пересчёт в ISO).
 *   2. RSS-лента канала (последние 15 загрузок): точные дата/просмотры/лайки/описание.
 *      Совпавшие по id ролики обогащаются точными данными из RSS.
 *   3. Если страница /videos недоступна — запасной вариант: только RSS (без длительностей).
 *
 * Фильтры и оценка — те же, что в build-feed.mjs (белый список, Shorts, стоп-слова).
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
const HDRS = { 'user-agent': UA, 'accept-language': 'ru-RU,ru;q=0.9,en;q=0.8', cookie: 'SOCS=CAI; CONSENT=YES+1' };
const DEFAULT_CAT = { edu: 'science', tech: 'programming', doc: 'doc-science' };
const POOL_URL = 'https://portfoliorf.ru/wp-json/prf-videos/v1/pool';
const POOL_MAX = 60; // максимум каналов из пользовательских подписок за одну сборку
const MINUTE = 60000, HOUR = 3600000, DAY = 86400000;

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

function jsonUnescape(s) {
  try { return JSON.parse('"' + s + '"'); } catch { return String(s || ''); }
}

/** "19:24" → 1164, "1:02:03" → 3723 */
function parseDurationText(s) {
  const t = String(s || '').trim();
  if (!/^\d{1,2}(:\d{1,2}){1,2}$/.test(t)) return null;
  const p = t.split(':').map(Number);
  if (p.length === 2) return p[0] * 60 + p[1];
  return p[0] * 3600 + p[1] * 60 + p[2];
}

/** «1,2 млн просмотров» / «220 тыс. просмотров» / «12 345 просмотров» / «1.2M views» → число (или null). */
function parseViewsText(text) {
  let s = String(text || '').toLowerCase().replace(/\u00a0/g, ' ').replace(/\u202f/g, ' ').trim();
  if (!s) return null;
  if (/нет просмотров|no views/.test(s)) return 0;
  const m = s.match(/(\d[\d\s.,]*)\s*(тыс|млн|млрд|k|m|b|thousand|million|billion)?/);
  if (!m) return null;
  const numRaw = m[1].trim();
  const unit = m[2] || '';
  const mult = { тыс: 1e3, k: 1e3, thousand: 1e3, млн: 1e6, m: 1e6, million: 1e6, млрд: 1e9, b: 1e9, billion: 1e9 }[unit] || 1;
  let num;
  if (mult > 1) {
    num = parseFloat(numRaw.replace(/\s+/g, '').replace(',', '.'));
  } else {
    num = parseFloat(numRaw.replace(/[\s.,]+/g, ''));
  }
  return Number.isFinite(num) ? Math.round(num * mult) : null;
}

/** Относительная подпись («2 дня назад», «позавчера», «Streamed 3 weeks ago») → ISO-дата. */
function parseRelativeDate(text, now) {
  let s = String(text || '').toLowerCase().replace(/\u00a0/g, ' ').trim();
  if (!s) return null;
  if (/премьер|premiere|premieres|ожидается|scheduled/.test(s)) return null; // премьера/будущее — пропустим
  if (/только что|just now|moments? ago|сейчас/.test(s)) return new Date(now - MINUTE).toISOString();
  if (/позавчера/.test(s)) return new Date(now - 2 * DAY).toISOString();
  if (/вчера|yesterday/.test(s)) return new Date(now - DAY).toISOString();
  if (/сегодня|today/.test(s)) return new Date(now - 2 * HOUR).toISOString();
  const m = s.match(/(\d+)\s*(секунд|second|минут|minute|час|hour|дн|день|дня|дней|day|недел|week|месяц|month|год|лет|года|year)/);
  if (m) {
    const n = Number(m[1]);
    const w = m[2];
    let ms = DAY;
    if (/секунд|second/.test(w)) ms = 1000;
    else if (/минут|minute/.test(w)) ms = MINUTE;
    else if (/час|hour/.test(w)) ms = HOUR;
    else if (/дн|день|дня|дней|day/.test(w)) ms = DAY;
    else if (/недел|week/.test(w)) ms = 7 * DAY;
    else if (/месяц|month/.test(w)) ms = 30 * DAY;
    else if (/год|лет|года|year/.test(w)) ms = 365 * DAY;
    return new Date(now - n * ms).toISOString();
  }
  if (/неделю назад|a week ago|last week/.test(s)) return new Date(now - 7 * DAY).toISOString();
  if (/месяц назад|a month ago|last month/.test(s)) return new Date(now - 30 * DAY).toISOString();
  if (/год назад|a year ago|last year/.test(s)) return new Date(now - 365 * DAY).toISOString();
  if (/час назад|an? hour ago/.test(s)) return new Date(now - HOUR).toISOString();
  if (/минуту назад|a minute ago/.test(s)) return new Date(now - MINUTE).toISOString();
  return null;
}

/** Оценка 0..100: свежесть + вовлечённость (лайки/просмотры) + охват. */
function scoreVideo(v, now) {
  const ts = Date.parse(v.published);
  const ageDays = ts ? Math.max(0, (now - ts) / DAY) : 365;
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
      author: decodeXml(g(/<author>[\s\S]*?<name>([\s\S]*?)<\/name>/)),
    });
  }
  return entries;
}

/** Название канала из HTML вкладки /videos (channelMetadataRenderer.title). */
function extractChannelTitle(html) {
  const m = html.match(/"channelMetadataRenderer":\{"title":"((?:[^"\\]|\\.)*)"/)
    || html.match(/"channelMetadataRenderer":\{[^{}]{0,400}?"title":"((?:[^"\\]|\\.)*)"/);
  return m ? jsonUnescape(m[1]) : '';
}

/** Пул каналов из подписок пользователей сайта (импорт subscriptions.csv), публичный REST-эндпоинт WP. */
async function fetchPoolChannels() {
  const j = JSON.parse(await fetchText(POOL_URL + '?t=' + Date.now(), { timeoutMs: 15000 }));
  if (!j || !Array.isArray(j.channels)) return [];
  return j.channels.filter((id) => typeof id === 'string' && /^UC[\w-]{22}$/.test(id));
}

/**
 * Страница канала /videos → массив роликов (в порядке страницы, новые сверху):
 * { id, title, duration (сек|null), views (число|null), published (ISO|null) }
 * Поддерживает актуальный формат lockupViewModel и старый videoRenderer.
 * Shorts и эфиры на вкладке /videos отсутствуют.
 */
function parseVideosPage(html, now) {
  const out = [];
  const seen = new Set();

  // актуальный формат
  const lockups = html.split('"lockupViewModel":{').slice(1);
  for (const full of lockups) {
    const head = full.slice(0, 2500);
    const mId = head.match(/i\.ytimg\.com\/vi\/([\w-]{11})\//) || full.match(/"contentId":"([\w-]{11})"/);
    const id = mId && mId[1];
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const durM = head.match(/"thumbnailBadgeViewModel":\{"text":"((?:\d{1,2}:)?\d{1,2}:\d{2})"/)
      || full.match(/"thumbnailBadgeViewModel":\{"text":"((?:\d{1,2}:)?\d{1,2}:\d{2})"/);
    const duration = durM ? parseDurationText(durM[1]) : null;

    // метаданные (название, просмотры, дата) — в lockupMetadataViewModel
    const mi = full.indexOf('"lockupMetadataViewModel"');
    const meta = mi >= 0 ? full.slice(mi, mi + 4500) : full.slice(0, 8000);
    const tM = meta.match(/"title":\{"content":"((?:[^"\\]|\\.)*)"/);
    const title = tM ? jsonUnescape(tM[1]) : '';
    const texts = [];
    const reT = /"text":\{"content":"((?:[^"\\]|\\.)*)"/g;
    let tm;
    while ((tm = reT.exec(meta)) && texts.length < 12) texts.push(jsonUnescape(tm[1]));

    let views = null, dateText = '';
    for (const t of texts) {
      const low = t.toLowerCase();
      const isDate = /ago|назад|вчера|позавчера|сегодня|today|yesterday|премьер|premiere|трансляц|stream|эфир/.test(low);
      if (isDate) { if (!dateText) dateText = t; continue; }
      if (views == null && /\d/.test(t) && /просмотр|view|зрител|watch/.test(low)) views = parseViewsText(t);
    }
    const published = parseRelativeDate(dateText, now);
    out.push({ id, title, duration, views, published, dateText });
  }

  // старый формат
  const renderers = html.split('"videoRenderer":{').slice(1);
  for (const full of renderers) {
    const chunk = full.slice(0, 8000);
    const id = (chunk.match(/"videoId":"([\w-]{11})"/) || [])[1];
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const tM = chunk.match(/"title":\{"runs":\[\{"text":"((?:[^"\\]|\\.)*)"/);
    const title = tM ? jsonUnescape(tM[1]) : '';
    const dM = chunk.match(/"lengthText":\{[^}]*"simpleText":"((?:\d{1,2}:)?\d{1,2}:\d{2})"/);
    const vM = chunk.match(/"viewCountText":\{"simpleText":"([^"]+)"/);
    const pM = chunk.match(/"publishedTimeText":\{"simpleText":"([^"]+)"/);
    out.push({
      id,
      title,
      duration: dM ? parseDurationText(dM[1]) : null,
      views: vM ? parseViewsText(vM[1]) : null,
      published: pM ? parseRelativeDate(pM[1], now) : null,
    });
  }

  return out;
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

  // 1b. пользовательские подписки с сайта (topic 'my'): каналы, которых нет в белом списке
  let poolIds = [];
  if (config.usePool !== false) {
    try {
      const have = new Set(channels.map((c) => c.id));
      poolIds = (await fetchPoolChannels()).filter((id) => !have.has(id)).slice(0, POOL_MAX);
      for (const id of poolIds) {
        channels.push({ ch: { name: '', id, lang: '', topic: 'my', cats: [], subs: [], pool: true }, id });
      }
      log(`Каналов из подписок пользователей (пул): ${poolIds.length}`);
    } catch (e) {
      issues.push(`Пул подписок: ${e.message}`);
    }
  }

  // 2. /videos + RSS каждого канала
  const perChannel = config.perChannel || 30;
  const feeds = await pool(channels, 4, async ({ ch, id }) => {
    let rss = [];
    let videos = [];
    let rssOk = false;
    let chanTitle = '';
    try {
      const xml = await fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${id}`);
      rss = parseRss(xml);
      rssOk = true;
    } catch (e) {
      issues.push(`${ch.name || id}: RSS — ${e.message}`);
    }
    try {
      const html = await fetchText(`https://www.youtube.com/channel/${id}/videos?hl=ru&gl=RU`);
      chanTitle = extractChannelTitle(html);
      videos = parseVideosPage(html, now);
      if (!videos.length) issues.push(`${ch.name || id}: /videos — ролики не распознаны`);
    } catch (e) {
      issues.push(`${ch.name || id}: /videos — ${e.message}`);
    }
    return { ch, id, rss, videos, rssOk, chanTitle };
  });

  // 3. объединение источников + фильтры
  const items = [];
  let skippedShorts = 0, approxCount = 0;
  for (const f of feeds) {
    const topic = f.ch.topic || 'edu';
    const cats = topic === 'my' ? [] : (Array.isArray(f.ch.cats) && f.ch.cats.length ? f.ch.cats : f.ch.cat ? [f.ch.cat] : [DEFAULT_CAT[topic] || 'science']).filter(Boolean);
    const subs = (Array.isArray(f.ch.subs) ? f.ch.subs : []).filter(Boolean);
    const chanName = f.ch.name || f.chanTitle || (f.rss[0] && f.rss[0].author) || '';
    let lang = f.ch.lang || '';
    if (!lang) {
      const sample = chanName + ' ' + f.rss.slice(0, 3).map((r) => r.title).join(' ') + ' ' + f.videos.slice(0, 3).map((v) => v.title).join(' ');
      lang = /[А-Яа-яЁё]/.test(sample) ? 'ru' : 'en';
    }
    const minDur = config.minDurationSec?.[topic] ?? config.minDurationSec?.default ?? 180;
    const rssMap = new Map(f.rss.map((r) => [r.id, r]));

    const cands = [];
    if (f.videos.length) {
      // основной путь: вкладка «Видео» (Shorts/эфиры туда не попадают), RSS уточняет данные
      for (const v of f.videos) {
        const r = rssMap.get(v.id);
        const title = (r && r.title) || v.title;
        if (!title) continue;
        const published = (r && r.published) || v.published;
        if (!published) continue;
        cands.push({
          id: v.id,
          title,
          published,
          views: r ? r.views : (v.views != null ? v.views : 0),
          likes: r ? r.likes : 0,
          desc: r ? r.desc : '',
          duration: v.duration,
          approx: !r,
        });
      }
      // добираем свежие RSS-ролики, которых нет на /videos (например, пагинация/лимит страницы):
      // если ролика нет на вкладке «Видео» и у него нет длительности — это Shorts/эфир, пропускаем
      const known = new Set(f.videos.map((v) => v.id));
      for (const r of f.rss) {
        if (known.has(r.id)) continue;
        skippedShorts++;
      }
    } else if (f.rss.length) {
      // запасной путь: только RSS, без длительностей
      for (const r of f.rss) {
        if (!r.title || !r.published) continue;
        cands.push({ ...r, duration: null, approx: false });
      }
    }

    let kept = 0, shortDur = 0, blocked = 0, lowViews = 0;
    for (const c of cands.slice(0, perChannel)) {
      if (hasBlocked(c.title)) { blocked++; continue; }
      if (c.views > 0 && c.views < (config.minViews || 0)) { lowViews++; continue; }
      if (c.duration != null && c.duration < minDur) { shortDur++; continue; }
      if (c.approx) approxCount++;
      const item = {
        id: c.id,
        title: c.title,
        channel: chanName,
        channelId: f.id,
        lang,
        topic,
        cats,
        subs,
        duration: c.duration,
        published: c.published,
        views: c.views,
        likes: c.likes,
        thumb: thumbUrl(c.id),
        url: `https://www.youtube.com/watch?v=${c.id}`,
        desc: shortText(c.desc),
      };
      item.score = scoreVideo(item, now);
      items.push(item);
      kept++;
    }
    skippedShorts += shortDur;
    diag.push(`${(chanName || f.ch.name || f.id).padEnd(30)} videos=${String(f.videos.length).padStart(2)} rss=${String(f.rss.length).padStart(2)} kept=${String(kept).padStart(2)} short=${shortDur} blocked=${blocked} lowViews=${lowViews}${f.videos.length ? '' : ' [videos FAIL: RSS only]'}`);
  }

  items.sort((a, b) => b.score - a.score);

  await writeFile(CHAN_CACHE_PATH, JSON.stringify(chanCache, null, 2) + '\n', 'utf8');
  log('Диагностика по каналам:');
  for (const d of diag) log('  ' + d);
  log(`В ленте: ${items.length}, отсеяно коротких: ${skippedShorts}, дата/просмотры приблизительно (не из RSS): ${approxCount}`);

  return { generatedAt: new Date(now).toISOString(), demo: false, source: 'rss', channels: channels.length, issues, items };
}

async function writeFeeds(feed) {
  const json = (o) => JSON.stringify(o) + '\n'; // компактно: лента стала больше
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

  const byLang = {}, byTopic = {};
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
