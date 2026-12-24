#!/usr/bin/env node
/**
 * Диагностика для сборки ленты (запускается в GitHub Actions, где доступен youtube.com):
 *  1) ищет channelId по названию канала (страница результатов YouTube, фильтр «каналы»);
 *  2) проверяет способы получения длительности ролика (watch-страница, youtubei с разными клиентами).
 * Запуск: node tools/yt-probe.mjs
 */

const UA_CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const UA_ANDROID = 'com.google.android.youtube/19.44.38 (Linux; U; Android 14) gzip';
const UA_IOS = 'com.google.ios.youtube/19.45.4 (iPhone16,2; U; CPU iOS 18_1_0 like Mac OS X;)';
const KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';

const CHANNELS = [
  'Arzamas', 'Vert Dider', 'Lesics', 'The Engineering Mindset',
  'HTML Academy', 'Настоящее Время Док', 'GetAClass Физика', 'Редакция',
];

function decodeJsonEsc(s) {
  try { return JSON.parse('"' + s + '"'); } catch { return s; }
}

async function searchChannels(query) {
  const url = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(query) + '&sp=EgIQAg%3D%3D&hl=ru';
  const res = await fetch(url, { headers: { 'user-agent': UA_CHROME, 'accept-language': 'ru-RU,ru;q=0.9,en;q=0.8', cookie: 'SOCS=CAI; CONSENT=YES+1' } });
  const html = await res.text();
  const out = [];
  const re = /"channelRenderer":\{/g;
  let m;
  while ((m = re.exec(html)) && out.length < 4) {
    const chunk = html.slice(m.index, m.index + 900);
    const id = (chunk.match(/"channelId":"(UC[\w-]{22})"/) || [])[1];
    const title = (chunk.match(/"title":\{"simpleText":"((?:[^"\\]|\\.)*)"/) || [])[1];
    const handle = (chunk.match(/"canonicalBaseUrl":"((?:[^"\\]|\\.)*)"/) || [])[1];
    if (id) out.push({ id, title: title ? decodeJsonEsc(title) : '', handle: handle ? decodeJsonEsc(handle) : '' });
  }
  return { status: res.status, len: html.length, out };
}

async function innertube(client, ua, videoId) {
  try {
    const res = await fetch(`https://www.youtube.com/youtubei/v1/player?key=${KEY}&prettyPrint=false`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'user-agent': ua, 'accept-language': 'en-US,en;q=0.9' },
      body: JSON.stringify({ context: { client }, videoId, contentCheckOk: true, racyCheckOk: true }),
    });
    const text = await res.text();
    let j = null; try { j = JSON.parse(text); } catch {}
    return {
      http: res.status,
      status: j && j.playabilityStatus && j.playabilityStatus.status,
      reason: j && j.playabilityStatus && (j.playabilityStatus.reason || (j.playabilityStatus.errorScreen && j.playabilityStatus.errorScreen.subreason)),
      length: j && j.videoDetails && j.videoDetails.lengthSeconds,
      len: text.length,
    };
  } catch (e) { return { error: e.name + ': ' + (e.cause ? e.cause.code : e.message) }; }
}

async function watchPage(videoId) {
  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${videoId}&hl=en&bpctr=9999999999`, {
      headers: { 'user-agent': UA_CHROME, 'accept-language': 'en-US,en;q=0.9', cookie: 'SOCS=CAI; CONSENT=YES+1' },
    });
    const html = await res.text();
    const ls = html.match(/"lengthSeconds":"(\d+)"/);
    const ad = html.match(/"approxDurationMs":"(\d+)"/);
    const title = html.match(/<title>([^<]*)<\/title>/);
    return { http: res.status, len: html.length, lengthSeconds: ls ? ls[1] : null, approxDurationMs: ad ? ad[1] : null, title: title ? title[1].slice(0, 50) : null, hasConsent: /consent/i.test(html.slice(0, 3000)) };
  } catch (e) { return { error: e.name + ': ' + (e.cause ? e.cause.code : e.message) }; }
}

const VIDEO = 'aircAruvnKk'; // 3Blue1Brown, ~19:24 = 1164 c

console.log('=== channel search ===');
for (const q of CHANNELS) {
  try {
    const r = await searchChannels(q);
    console.log(`\n## ${q} (http ${r.status}, ${r.len} bytes)`);
    for (const c of r.out) console.log(`   ${c.id}  ${c.handle}  ${c.title}`);
    if (!r.out.length) console.log('   (ничего не найдено)');
  } catch (e) { console.log(`\n## ${q} ERROR ${e.message}`); }
  await new Promise((r) => setTimeout(r, 400));
}

console.log('\n=== duration probes for ' + VIDEO + ' ===');
console.log('watch page:', JSON.stringify(await watchPage(VIDEO)));

const clients = [
  ['ANDROID', { clientName: 'ANDROID', clientVersion: '19.44.38', androidSdkVersion: 30, hl: 'en', gl: 'US' }, UA_ANDROID],
  ['IOS', { clientName: 'IOS', clientVersion: '19.45.4', deviceMake: 'Apple', deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.1.0.22B83', hl: 'en', gl: 'US' }, UA_IOS],
  ['WEB', { clientName: 'WEB', clientVersion: '2.20250701.01.00', hl: 'en', gl: 'US' }, UA_CHROME],
  ['TVHTML5_SIMPLY_EMBEDDED_PLAYER', { clientName: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER', clientVersion: '2.0', hl: 'en', gl: 'US' }, UA_CHROME],
];
for (const [name, client, ua] of clients) {
  console.log(name + ':', JSON.stringify(await innertube(client, ua, VIDEO)));
  await new Promise((r) => setTimeout(r, 300));
}
