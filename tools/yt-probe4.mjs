#!/usr/bin/env node
/** Диагностика №4: реальная структура lockupViewModel + поиск русских инженерных/BIM-каналов. */
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const H = { 'user-agent': UA, 'accept-language': 'ru-RU,ru;q=0.9,en;q=0.8', cookie: 'SOCS=CAI; CONSENT=YES+1' };
const get = async (u) => { const r = await fetch(u, { headers: H, redirect: 'follow' }); return { status: r.status, text: await r.text() }; };

console.log('=== lockupViewModel sample ===');
{
  const t = (await get('https://www.youtube.com/@3blue1brown/videos?hl=en&gl=US')).text;
  const marker = '"lockupViewModel":{';
  const i = t.indexOf(marker);
  console.log('index of', marker, '=', i, '| count =', t.split(marker).length - 1);
  if (i > 0) console.log(t.slice(i, i + 2400).replace(/\s+/g, ' '));
  const j = t.indexOf('"contentId":"');
  console.log('\nfirst contentId ctx:', t.slice(Math.max(0, j - 200), j + 2600).replace(/\s+/g, ' '));
}

console.log('\n=== channel search (RU engineering / BIM) ===');
const decode = (s) => { try { return JSON.parse('"' + s + '"'); } catch { return s; } };
for (const q of ['инженерное дело', 'инженерия', 'сопромат', 'BIM Revit', 'Revit обучение', 'BIM проектирование', 'как это сделано', 'инженерные конструкции']) {
  const r = await get('https://www.youtube.com/results?search_query=' + encodeURIComponent(q) + '&sp=EgIQAg%3D%3D&hl=ru');
  const html = r.text;
  const out = [];
  const re = /"channelRenderer":\{/g; let m;
  while ((m = re.exec(html)) && out.length < 4) {
    const chunk = html.slice(m.index, m.index + 900);
    const id = (chunk.match(/"channelId":"(UC[\w-]{22})"/) || [])[1];
    const title = (chunk.match(/"title":\{"simpleText":"((?:[^"\\]|\\.)*)"/) || [])[1];
    const handle = (chunk.match(/"canonicalBaseUrl":"((?:[^"\\]|\\.)*)"/) || [])[1];
    if (id) out.push(`${id}  ${handle ? decode(handle) : ''}  ${title ? decode(title) : ''}`);
  }
  console.log(`\n## ${q} (http ${r.status})`);
  for (const o of out) console.log('   ' + o);
  if (!out.length) console.log('   (nothing)');
  await new Promise((r) => setTimeout(r, 400));
}
