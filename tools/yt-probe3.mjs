#!/usr/bin/env node
/** Диагностика №3: точная структура lockupViewModel на странице канала /videos. */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const H = { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9', cookie: 'SOCS=CAI; CONSENT=YES+1' };
const get = async (u) => { const r = await fetch(u, { headers: H, redirect: 'follow' }); return { status: r.status, text: await r.text(), url: r.url }; };

const ch = await get('https://www.youtube.com/@3blue1brown');
const cid = (ch.text.match(/"externalId":"(UC[\w-]{22})"/) || ch.text.match(/channel\/(UC[\w-]{22})/) || [])[1];
console.log('channelId', cid);

for (const u of [
  'https://www.youtube.com/@3blue1brown/videos?hl=en&gl=US',
  `https://www.youtube.com/channel/${cid}/videos?hl=en&gl=US`,
  'https://www.youtube.com/@zachstar/videos?hl=en&gl=US',
]) {
  console.log('\n===== ' + u);
  try {
    const r = await get(u);
    const t = r.text;
    console.log('status', r.status, 'len', t.length, 'final', r.url.slice(0, 80));
    for (const k of ['"lockupViewModel"', '"contentId"', '"videoId"', '"richItemRenderer"', '"ytInitialData"']) console.log('  ', k, t.split(k).length - 1);
    const i = t.indexOf('"lockupViewModel"');
    if (i >= 0) console.log('  FIRST LOCKUP:', t.slice(i, i + 1800).replace(/\s+/g, ' '));
  } catch (e) { console.log('ERR', e.name, e.message); }
}
