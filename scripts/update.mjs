// Keeps the videos on the site current. GitHub runs this every six hours
// (.github/workflows/update-videos.yml). Run it by hand with: node scripts/update.mjs
//
// 1. Reads the newest uploads from the public YouTube feed (no key needed).
// 2. Saves them in data/videos.json. Edit a title or "kind" there and it is kept.
// 3. Rewrites the two marked blocks in index.html.
// The most-watched video always takes the big "hit" spot.
import fs from 'node:fs';

const CHANNEL = 'UCNh_4pTu_a2otUVDNs6rNzw';
const KEEP = 40;
const file = 'data/videos.json';
const data = JSON.parse(fs.readFileSync(file, 'utf8'));
const offline = process.argv.includes('--offline');
const get = async url => {
  const r = await fetch(url, { headers: { 'accept-language': 'en' }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r;
};
const plain = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(x[\da-f]+|\d+);/gi, (all, n) => { try { return String.fromCodePoint(/^x/i.test(n) ? parseInt(n.slice(1), 16) : +n); } catch { return all; } })
  .replace(/&amp;/g, '&').trim();
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const kindOf = title => {
  if (/\b(mic|microphone|tripod|gimbal|light|lens|ulanzi|hollyland|dji|rode|charger|earbuds|headphones|accessor\w*)\b/i.test(title)) return 'gear';
  if (/worth|review|hands.?on|\bbest\b|\bbuy|\bvs\b|unbox|tried/i.test(title)) return 'reviews';
  return 'opinions';
};
const thumbOf = async (id, wide) => {
  for (const q of wide ? ['maxresdefault', 'hqdefault'] : ['oardefault', 'maxresdefault', 'hqdefault']) {
    // The WebP copy is about a third of the size
    for (const url of [`https://i.ytimg.com/vi_webp/${id}/${q}.webp`, `https://i.ytimg.com/vi/${id}/${q}.jpg`]) {
      try { await get(url); return url; } catch { /* try the next one */ }
    }
  }
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
};

if (!offline) {
  const feed = await (await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL}`)).text();
  const entries = feed.split('<entry>').slice(1);
  if (!entries.length) throw new Error('The YouTube feed came back empty, so nothing was changed.');
  for (const e of entries) {
    const pick = re => e.match(re)?.[1];
    const id = pick(/<yt:videoId>([\w-]{11})</);
    const date = pick(/<published>(\d{4}-\d\d-\d\d)/);
    if (!id || !date) continue;
    const views = Number(pick(/views="(\d+)"/) || 0);
    const known = data.videos.find(v => v.id === id);
    if (known) { known.views = Math.max(views, known.views || 0); continue; }
    const title = plain(pick(/<media:title>([^<]*)</) || 'New video');
    const wide = !e.includes('/shorts/');
    data.videos.push({
      id, title, kind: kindOf(title), date, views, platform: 'YouTube',
      url: wide ? `https://www.youtube.com/watch?v=${id}` : `https://www.youtube.com/shorts/${id}`,
      thumb: await thumbOf(id, wide), ...(wide && { wide }),
    });
    console.log('New:', title);
  }
}

// Drop YouTube videos that were deleted or made private. Only a clear answer from YouTube counts,
// and if it says so about several at once something else is wrong, so nothing is dropped.
if (!offline) {
  const gone = [];
  await Promise.all(data.videos.filter(v => v.platform === 'YouTube').map(async v => {
    try {
      const r = await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${v.id}`, { signal: AbortSignal.timeout(20000) });
      if (r.status === 404 || r.status === 403) gone.push(v);
    } catch { /* offline or slow: keep it */ }
  }));
  if (gone.length > 3) console.warn(`${gone.length} videos looked missing at once, so none were removed.`);
  else for (const v of gone) { console.log('Removed:', v.title); data.videos.splice(data.videos.indexOf(v), 1); }
}

data.videos.sort((a, b) => b.date.localeCompare(a.date));
const hit = data.videos.reduce((a, b) => ((b.views || 0) > (a.views || 0) ? b : a));

// The feed only covers recent uploads, so the hit's count is read from its own page.
if (!offline) {
  try {
    const page = await (await get(`https://www.youtube.com/watch?v=${hit.id}`)).text();
    hit.views = Math.max(hit.views, Number(page.match(/"viewCount":"(\d+)"/)?.[1] || 0));
  } catch (e) { console.warn('Kept the old view count:', e.message); }
}
const locals = data.videos.filter(v => v !== hit).slice(0, KEEP - 1);
data.videos = data.videos.filter(v => v === hit || locals.includes(v));

const short = n => n >= 1e6 ? `${Math.floor(n / 1e5) / 10}M` : n >= 1e3 ? `${Math.floor(n / 1e3)}K` : `${n}`;
const link = v => `href="${esc(v.url)}" target="_blank" rel="noopener" data-video="${esc(v.id)}" data-title="${esc(v.title)}"${v.platform === 'TikTok' ? ' data-tiktok' : ''}${v.wide ? ' data-wide' : ''}`;
const image = v => `<img src="${esc(v.thumb)}" width="540" height="960" alt="" loading="lazy" draggable="false">`;

const hitHtml = `
          <div class="glass hit-count" data-in="left"><strong>${short(hit.views)}</strong><span>views on this one video</span></div>
          <a class="frame hit-frame" data-in ${link(hit)} aria-label="Play: ${esc(hit.title)}">${image(hit)}</a>
          <div class="glass hit-title" data-in="right"><h2>${esc(hit.title)}</h2><a class="button" ${link(hit)}>Play the video</a></div>
          `;
const railHtml = data.videos.filter(v => v !== hit).map((v, i) => `
            <li data-kind="${esc(v.kind)}"${i < 10 ? ' data-latest' : ''}><a ${link(v)}><span class="frame">${image(v)}</span><span class="name">${esc(v.title)}</span><small>${esc(v.platform)}</small></a></li>`).join('') + '\n          ';

let html = fs.readFileSync('index.html', 'utf8');
for (const [name, block] of [['hit', hitHtml], ['videos', railHtml]]) {
  const re = new RegExp(`(<!-- ${name}:start[^>]*-->)[\\s\\S]*?(<!-- ${name}:end -->)`);
  if (!re.test(html)) throw new Error(`index.html has lost its ${name} markers`);
  html = html.replace(re, (_, a, b) => a + block + b);
}
fs.writeFileSync('index.html', html);
fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n');
console.log(`${data.videos.length} videos, hit: ${hit.title} (${hit.views} views)`);
