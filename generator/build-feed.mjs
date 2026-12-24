#!/usr/bin/env node
/**
 * build-feed.mjs — собирает site/feed.json для ленты «Полезные видео» на portfoliorf.ru.
 *
 * Требования: Node.js 20+ (проверено на 24), без внешних зависимостей.
 *
 * Запуск:
 *   YOUTUBE_API_KEY=... node generator/build-feed.mjs      (Windows: $env:YOUTUBE_API_KEY="..."; node ...)
 *   node generator/build-feed.mjs --demo                   (оффлайн-демо без API)
 *
 * Ключ можно положить в config/local.json: { "apiKey": "AIza..." } (файл в .gitignore).
 *
 * Квота YouTube Data API v3: 10 000 юнитов/день бесплатно.
 * Один канал = 1 (channels.list) + 1 (playlistItems.list) + ~0.3 (videos.list) ≈ 2.3 юнита.
 * 30–40 каналов ≈ 80–90 юнитов за сборку, т.е. обновлять можно хоть каждый час.
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'config', 'channels.json');
const LOCAL_CONFIG_PATH = path.join(ROOT, 'config', 'local.json');
const CACHE_PATH = path.join(ROOT, 'config', 'channel-cache.json');
const OUT_PATH = path.join(ROOT, 'site', 'feed.json');
const OUT_DEMO_DATA_PATH = path.join(ROOT, 'site', 'demo-data.js');

const API = 'https://www.googleapis.com/youtube/v3';
/** Категория по умолчанию, если у канала не указаны cats. */
const DEFAULT_CAT = { edu: 'science', tech: 'programming', doc: 'doc-science' };
const DEMO = process.argv.includes('--demo');
const VERBOSE = process.argv.includes('--verbose');

const log = (...a) => console.log('[feed]', ...a);

/* ------------------------------------------------------------------ utils */

function parseDuration(iso) {
  // PT1H2M3S / PT59S / PT2M / P1DT2H
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso || '');
  if (!m) return 0;
  const [, d, h, mi, s] = m;
  return (+d || 0) * 86400 + (+h || 0) * 3600 + (+mi || 0) * 60 + (+s || 0);
}

function thumbUrl(id) {
  // mqdefault.jpg — 320x180, 16:9, есть практически всегда (в отличие от maxresdefault).
  return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function shortText(s, n = 240) {
  const t = (s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
}

/** Оценка 0..100: свежесть + вовлечённость (лайки/просмотры) + охват. */
function scoreVideo(v, now) {
  const ageDays = Math.max(0, (now - Date.parse(v.published)) / 86400000);
  const recency = Math.pow(0.5, ageDays / 45); // полураспад 45 дней
  const likeRate = v.views > 0 ? v.likes / v.views : 0;
  const engagement = clamp(likeRate / 0.06, 0, 1); // 6% лайков — отлично
  const reach = clamp(Math.log10(Math.max(v.views, 1)) / 6, 0, 1); // 1e6 просмотров = 1
  return Math.round(100 * (0.5 * recency + 0.3 * engagement + 0.2 * reach));
}

/* --------------------------------------------------------------- demo feed */

async function buildDemoFeed() {
  const now = Date.now();
  const daysAgo = (d) => new Date(now - d * 86400000).toISOString();
  // [id, title, channel, lang, topic, cats, duration, ageDays, views, likes]
  const raw = [
    // реальные ролики (превью грузятся с i.ytimg.com)
    ['aircAruvnKk', 'But what is a neural network? | Deep learning chapter 1', '3Blue1Brown', 'en', 'edu', ['ai'], 1164, 11, 21_500_000, 1_010_000],
    ['094y1Z2wpJg', 'The Simplest Math Problem No One Can Solve — Collatz Conjecture', 'Veritasium', 'en', 'edu', ['math'], 1330, 4, 38_400_000, 1_500_000],
    ['wjZofJX0v4M', 'But what is a GPT? Visual intro to transformers | Chapter 5', '3Blue1Brown', 'en', 'edu', ['ai'], 1660, 9, 6_900_000, 310_000],
    ['eMlx5fFNoYc', 'Attention in transformers, visually explained | Chapter 6', '3Blue1Brown', 'en', 'edu', ['ai'], 1560, 6, 4_800_000, 240_000],
    ['h6fcK_fRYaI', 'The Egg — A Short Story', 'Kurzgesagt – In a Nutshell', 'en', 'edu', ['science'], 480, 14, 41_000_000, 1_450_000],
    ['s86-Z-CbaHA', 'The Banach–Tarski Paradox', 'Vsauce', 'en', 'edu', ['math'], 1500, 18, 27_000_000, 1_180_000],
    ['sNhhvQGsMEc', 'The Fermi Paradox — Where Are All The Aliens?', 'Kurzgesagt – In a Nutshell', 'en', 'edu', ['science'], 400, 16, 30_000_000, 1_100_000],
    ['i93Z7zljQ7I', 'The Most Dangerous Stuff in the Universe — Strange Stars Explained', 'Kurzgesagt – In a Nutshell', 'en', 'edu', ['science'], 520, 22, 21_000_000, 800_000],
    // синтетические карточки — чтобы показать все категории (без реальных превью)
    ['demo_ru_01', 'Демо: лекция по физике — от Ньютона к квантовой механике', 'Демо-канал · Обучение', 'ru', 'edu', ['physics'], 3120, 2, 184_000, 9_100],
    ['demo_ru_02', 'Демо: как устроен современный веб-стек', 'Демо-канал · Технологии', 'ru', 'tech', ['programming'], 1980, 5, 96_000, 5_400],
    ['demo_ru_03', 'Демо: документальный фильм об инженерии мостов', 'Демо-канал · Док', 'ru', 'doc', ['doc-science'], 2940, 8, 420_000, 12_300],
    ['demo_ru_04', 'Демо: BIM в промышленном строительстве', 'Демо-канал · Технологии', 'ru', 'tech', ['bim'], 2280, 12, 31_000, 2_100],
    ['demo_ru_08', 'Демо: инженерное дело — расчёт балок и ферм', 'Демо-канал · Обучение', 'ru', 'edu', ['engineering'], 2460, 3, 67_000, 3_800],
    ['demo_en_09', 'Demo: Engineering mechanics — statics and strength of materials', 'Demo Channel · Learning', 'en', 'edu', ['engineering'], 1920, 5, 154_000, 7_400],
    ['demo_ru_05', 'Демо: курс по высшей математике — пределы и производные', 'Демо-канал · Обучение', 'ru', 'edu', ['math', 'courses'], 2700, 3, 142_000, 7_800],
    ['demo_ru_06', 'Демо: история инженерного дела', 'Демо-канал · Обучение', 'ru', 'edu', ['history'], 1800, 7, 77_000, 4_200],
    ['demo_ru_07', 'Демо: биология клетки — основы', 'Демо-канал · Обучение', 'ru', 'edu', ['biology'], 1380, 4, 58_000, 3_600],
    ['demo_en_01', 'Demo: The Industrial Revolution — a documentary', 'Demo Channel · Docs', 'en', 'doc', ['doc-history'], 3300, 10, 510_000, 14_900],
    ['demo_en_02', 'Demo: Life in the deep ocean — nature documentary', 'Demo Channel · Docs', 'en', 'doc', ['doc-nature'], 2820, 6, 388_000, 11_200],
    ['demo_en_03', 'Demo: Organic chemistry basics — reaction mechanisms', 'Demo Channel · Learning', 'en', 'edu', ['chemistry'], 1500, 4, 126_000, 6_300],
    ['demo_en_04', 'Demo: How the immune system works', 'Demo Channel · Learning', 'en', 'edu', ['biology'], 1260, 9, 204_000, 8_700],
    ['demo_en_05', 'Demo: Economics explained — inflation and interest rates', 'Demo Channel · Learning', 'en', 'edu', ['economics'], 1020, 5, 98_000, 4_100],
    ['demo_en_06', 'Demo: Introduction to philosophy — ethics', 'Demo Channel · Learning', 'en', 'edu', ['humanities'], 1400, 13, 63_000, 3_900],
    ['demo_en_07', 'Demo: Electronics basics — how transistors work', 'Demo Channel · Tech', 'en', 'tech', ['electronics'], 1140, 15, 240_000, 9_800],
    ['demo_en_08', 'Demo: Crash course on world history', 'Demo Channel · Learning', 'en', 'edu', ['history', 'courses'], 3600, 2, 175_000, 8_200],
  ];
  const items = raw.map(([id, title, channel, lang, topic, cats, duration, ageDays, views, likes]) => ({
    id,
    title,
    channel,
    channelId: '',
    lang,
    topic,
    cats,
    duration,
    published: daysAgo(ageDays),
    views,
    likes,
    thumb: id.startsWith('demo_') ? '' : thumbUrl(id),
    url: id.startsWith('demo_') ? '#' : `https://www.youtube.com/watch?v=${id}`,
    desc: '',
    demo: id.startsWith('demo_') ? true : undefined,
  }));
  for (const it of items) it.score = scoreVideo(it, now);
  items.sort((a, b) => b.score - a.score);
  // по языкам: у синтетических карточек язык ru/en уже задан; у реальных — язык канала
  return { generatedAt: new Date(now).toISOString(), demo: true, items };
}

/** Пишет feed.json (все) + отдельные feed.ru.json / feed.en.json для RU- и EN-страниц сайта. */
async function writeFeeds(feed, outDir, { withDemoData = false } = {}) {
  const json = (o) => JSON.stringify(o, null, 2) + '\n';
  await writeFile(path.join(outDir, 'feed.json'), json(feed), 'utf8');
  if (withDemoData) {
    await writeFile(OUT_DEMO_DATA_PATH, 'window.PRF_FEED = ' + JSON.stringify(feed) + ';\n', 'utf8');
  }
  for (const lang of ['ru', 'en']) {
    const items = feed.items.filter((it) => it.lang === lang);
    const sub = { ...feed, lang, count: items.length, items };
    await writeFile(path.join(outDir, `feed.${lang}.json`), json(sub), 'utf8');
  }
}

/* ------------------------------------------------------------ data api v3 */

function makeApi(key) {
  async function call(endpoint, params, attempt = 1) {
    const url = new URL(`${API}/${endpoint}`);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    url.searchParams.set('key', key);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    try {
      const res = await fetch(url, { signal: ctrl.signal });
      const text = await res.text();
      let json;
      try { json = JSON.parse(text); } catch { json = null; }
      if (!res.ok) {
        const reason = json?.error?.errors?.[0]?.reason || res.status;
        const msg = json?.error?.message || text.slice(0, 200);
        const retriable = res.status === 429 || res.status >= 500 || reason === 'rateLimitExceeded' || reason === 'userRateLimitExceeded';
        if (retriable && attempt < 4) {
          await sleep(800 * attempt * attempt);
          return call(endpoint, params, attempt + 1);
        }
        const err = new Error(`${endpoint}: ${res.status} ${reason} — ${msg}`);
        err.reason = reason;
        err.status = res.status;
        throw err;
      }
      return json;
    } catch (e) {
      if (e.name === 'AbortError' && attempt < 4) {
        await sleep(800 * attempt);
        return call(endpoint, params, attempt + 1);
      }
      throw e;
    } finally {
      clearTimeout(timer);
    }
  }
  return call;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Пул параллельных задач с ограничением. */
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

async function loadCache() {
  try { return JSON.parse(await readFile(CACHE_PATH, 'utf8')); } catch { return {}; }
}

async function resolveChannel(call, ch, cache) {
  const raw = String(ch.id || '').trim();
  if (/^UC[\w-]{22}$/.test(raw)) return raw;
  const handle = '@' + raw.replace(/^@/, '').replace(/^.*youtube\.com\//, '').replace(/[?#/].*$/, '');
  if (cache[handle]) return cache[handle];
  const params = { part: 'id', forHandle: handle };
  const j = await call('channels', params);
  const id = j.items?.[0]?.id;
  if (!id) throw new Error(`канал ${handle} не найден (проверь handle в config/channels.json)`);
  cache[handle] = id;
  return id;
}

async function buildLiveFeed(config, key) {
  const call = makeApi(key);
  const cache = await loadCache();
  const now = Date.now();
  const blocklist = (config.blocklist || []).map((w) => w.toLowerCase()).filter(Boolean);
  const hasBlocked = (text) => {
    const low = text.toLowerCase();
    return blocklist.some((w) => low.includes(w));
  };
  const issues = [];

  // 1. Идентификаторы каналов
  const resolved = await pool(config.channels, 4, async (ch) => {
    try {
      const id = await resolveChannel(call, ch, cache);
      return { ch, id };
    } catch (e) {
      issues.push(`${ch.name || ch.id}: ${e.message}`);
      return null;
    }
  });
  const channels = resolved.filter(Boolean);

  // 2. Данные каналов (название, подписчики, uploads-playlist) — 1 юнит на канал
  const chanMeta = await pool(channels, 4, async ({ ch, id }) => {
    try {
      const j = await call('channels', { part: 'snippet,contentDetails,statistics', id });
      const it = j.items?.[0];
      if (!it) throw new Error('пустой ответ channels.list');
      return {
        ch,
        id,
        title: ch.name || it.snippet.title,
        uploads: it.contentDetails?.relatedPlaylists?.uploads,
        subs: Number(it.statistics?.subscriberCount || 0),
      };
    } catch (e) {
      issues.push(`${ch.name || ch.id}: ${e.message}`);
      return null;
    }
  });
  const metas = chanMeta.filter((m) => m && m.uploads);

  // 3. Последние ролики из uploads-playlist — 1 юнит на канал
  const perChannel = config.perChannel || 12;
  const withIds = await pool(metas, 4, async (m) => {
    try {
      const j = await call('playlistItems', {
        part: 'snippet,contentDetails',
        playlistId: m.uploads,
        maxResults: String(Math.min(50, perChannel)),
      });
      const ids = (j.items || []).map((it) => it.contentDetails?.videoId).filter(Boolean);
      return { ...m, ids };
    } catch (e) {
      issues.push(`${m.title}: ${e.message}`);
      return { ...m, ids: [] };
    }
  });

  // 4. Детали видео — 1 юнит на 50 роликов
  const owner = new Map(); // videoId -> channel meta
  for (const m of withIds) for (const id of m.ids) if (!owner.has(id)) owner.set(id, m);
  const allIds = [...owner.keys()];
  const batches = [];
  for (let i = 0; i < allIds.length; i += 50) batches.push(allIds.slice(i, i + 50));
  const videoLists = await pool(batches, 2, async (ids) => {
    try {
      const j = await call('videos', { part: 'snippet,contentDetails,statistics', id: ids.join(',') });
      return j.items || [];
    } catch (e) {
      issues.push(`videos.list: ${e.message}`);
      return [];
    }
  });

  const items = [];
  for (const v of videoLists.flat()) {
    const m = owner.get(v.id);
    if (!m) continue;
    const sn = v.snippet || {};
    const st = v.statistics || {};
    const duration = parseDuration(v.contentDetails?.duration);
    const minDur = config.minDurationSec?.[m.ch.topic] ?? config.minDurationSec?.default ?? 180;
    const views = Number(st.viewCount || 0);
    const likes = Number(st.likeCount || 0);
    const title = sn.title || '';
    const desc = sn.description || '';

    if (sn.liveBroadcastContent && sn.liveBroadcastContent !== 'none') continue; // эфиры и премьеры
    if (duration < minDur) continue; // Shorts и мелочь
    if (views < (config.minViews || 0)) continue;
    if (hasBlocked(title)) continue;

    const topic = m.ch.topic || 'edu';
    const cats = (Array.isArray(m.ch.cats) && m.ch.cats.length ? m.ch.cats : m.ch.cat ? [m.ch.cat] : [DEFAULT_CAT[topic] || 'science'])
      .filter(Boolean);
    const item = {
      id: v.id,
      title,
      channel: m.title,
      channelId: m.id,
      lang: m.ch.lang || 'en',
      topic,
      cats,
      duration,
      published: sn.publishedAt,
      views,
      likes,
      thumb: thumbUrl(v.id),
      url: `https://www.youtube.com/watch?v=${v.id}`,
      desc: shortText(desc),
    };
    item.score = scoreVideo(item, now);
    items.push(item);
  }

  items.sort((a, b) => b.score - a.score);
  await writeFile(CACHE_PATH, JSON.stringify(cache, null, 2) + '\n', 'utf8');

  if (issues.length) {
    log(`Предупреждения (${issues.length}):`);
    for (const i of issues) log('  •', i);
  }
  return { generatedAt: new Date(now).toISOString(), demo: false, channels: metas.length, issues, items };
}

/* -------------------------------------------------------------------- main */

async function readJson(p, fallback) {
  try { return JSON.parse(await readFile(p, 'utf8')); } catch { return fallback; }
}

async function main() {
  await mkdir(path.dirname(OUT_PATH), { recursive: true });

  if (DEMO) {
    const feed = await buildDemoFeed();
    await writeFeeds(feed, path.dirname(OUT_PATH), { withDemoData: true });
    const cnt = (l) => feed.items.filter((i) => i.lang === l).length;
    log(`Демо-лента: ${feed.items.length} карточек (ru: ${cnt('ru')}, en: ${cnt('en')}) → ${path.relative(ROOT, path.dirname(OUT_PATH))}/feed.json, feed.ru.json, feed.en.json`);
    return;
  }

  const config = await readJson(CONFIG_PATH, null);
  if (!config) throw new Error(`Не найден ${CONFIG_PATH}`);
  const local = await readJson(LOCAL_CONFIG_PATH, {});
  const key = process.env.YOUTUBE_API_KEY || local.apiKey || config.apiKey;
  if (!key) {
    console.error(
      '\nНет ключа YouTube Data API.\n' +
      '  1) Получи бесплатный ключ: https://console.cloud.google.com/ → APIs & Services → Library → "YouTube Data API v3" → Enable → Credentials → Create API key\n' +
      '  2) Задай его:  $env:YOUTUBE_API_KEY="AIza..."   (PowerShell)  или положи в config/local.json: { "apiKey": "AIza..." }\n' +
      '  3) Либо посмотри демо без ключа:  node generator/build-feed.mjs --demo\n'
    );
    process.exit(1);
  }

  log(`Каналов в конфиге: ${config.channels.length}`);
  const feed = await buildLiveFeed(config, key);
  await writeFeeds(feed, path.dirname(OUT_PATH));

  const byTopic = {};
  for (const it of feed.items) byTopic[it.topic] = (byTopic[it.topic] || 0) + 1;
  const byLang = {};
  for (const it of feed.items) byLang[it.lang] = (byLang[it.lang] || 0) + 1;
  log(`Готово: ${feed.items.length} роликов из ${feed.channels} каналов (${Object.entries(byTopic).map(([k, v]) => `${k}: ${v}`).join(', ') || 'пусто'}; ${Object.entries(byLang).map(([k, v]) => `${k}: ${v}`).join(', ')}) → site/feed.json, feed.ru.json, feed.en.json`);
  if (VERBOSE) console.log(feed.items.slice(0, 20).map((i) => `${i.score}\t${i.topic}\t${i.channel}\t${i.title}`).join('\n'));
}

main().catch((e) => {
  console.error('[feed] Ошибка:', e.message);
  process.exit(1);
});
