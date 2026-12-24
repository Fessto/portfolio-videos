#!/usr/bin/env node
/**
 * Диагностика №2 (запускается в GitHub Actions):
 *  - структура страницы канала /videos: можно ли из неё взять длительность и отсечь Shorts;
 *  - embed-страница как альтернативный источник длительности.
 */

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const H = { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9', cookie: 'SOCS=CAI; CONSENT=YES+1' };

async function get(url) {
  const res = await fetch(url, { headers: H, redirect: 'follow' });
  const text = await res.text();
  return { status: res.status, text, url: res.url };
}

function parseRss(xml) {
  const entries = [];
  const re = /<entry>([\s\S]*?)<\/entry>/g;
  let m;
  while ((m = re.exec(xml))) {
    const e = m[1];
    const id = (e.match(/<yt:videoId>([^<]+)<\/yt:videoId>/) || [])[1];
    const title = (e.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
    if (id) entries.push({ id, title });
  }
  return entries;
}

for (const handle of ['@3blue1brown', '@zachstar', '@postnauka']) {
  console.log('\n===== ' + handle + ' /videos =====');
  try {
    const r = await get(`https://www.youtube.com/${handle}/videos?hl=en&gl=US`);
    const t = r.text;
    console.log('http', r.status, 'len', t.length, 'finalUrl', r.url.slice(0, 80));
    for (const key of ['"videoRenderer"', '"richItemRenderer"', '"lockupViewModel"', '"lengthText"', '"shortsLockupViewModel"', '"reelItemRenderer"', 'ytInitialData']) {
      const n = t.split(key).length - 1;
      console.log('  count', key.padEnd(24), n);
    }
    const probeId = { '@3blue1brown': 'aircAruvnKk', '@zachstar': null, '@postnauka': null }[handle];
    if (probeId) {
      const i = t.indexOf(probeId);
      console.log('  probe id', probeId, 'at', i);
      if (i > 0) console.log('  context:', t.slice(Math.max(0, i - 350), i + 500).replace(/\s+/g, ' '));
    }
    const m = t.match(/"lengthText":\{[^}]{0,120}\}/);
    console.log('  sample lengthText:', m ? m[0].slice(0, 160) : null);
  } catch (e) { console.log('ERROR', e.name, e.message, e.cause && e.cause.code); }
}

console.log('\n===== Zach Star: RSS vs /videos vs /shorts =====');
try {
  const html = (await get('https://www.youtube.com/@zachstar')).text;
  const cid = (html.match(/"externalId":"(UC[\w-]{22})"/) || [])[1];
  console.log('channelId', cid);
  const rss = parseRss((await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${cid}`)).text);
  const vids = (await get(`https://www.youtube.com/@zachstar/videos?hl=en&gl=US`)).text;
  const shorts = (await get(`https://www.youtube.com/@zachstar/shorts?hl=en&gl=US`)).text;
  for (const e of rss.slice(0, 10)) {
    console.log(`  ${e.id}  inVideos=${vids.includes(e.id)}  inShorts=${shorts.includes(e.id)}  ${e.title.slice(0, 60)}`);
  }
} catch (e) { console.log('ERROR', e.name, e.message, e.cause && e.cause.code); }

console.log('\n===== embed page =====');
try {
  const r = await get('https://www.youtube.com/embed/aircAruvnKk?hl=en');
  const t = r.text;
  console.log('http', r.status, 'len', t.length, 'lengthSeconds:', (t.match(/"lengthSeconds":"(\d+)"/) || [])[1] || null, 'approxDurationMs:', (t.match(/"approxDurationMs":"(\d+)"/) || [])[1] || null);
} catch (e) { console.log('ERROR', e.name, e.message); }
