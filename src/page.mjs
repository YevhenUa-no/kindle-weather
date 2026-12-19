// Design A "Glance" for a 1072x1448 Kindle Paperwhite screen.
// Touch zones (also written to public/zones.json for the Kindle script):
//   city   : top left     -> cycle cities
//   minus  : bottom right -> frontlight down
//   plus   : bottom right -> frontlight up
//   level  : between − and +, left blank; the Kindle draws the level there.
import fs from 'node:fs';
import path from 'node:path';
import { icon, swapIcon } from './icons.mjs';

export const W = 1072;
export const H = 1448;
export const ZONES = {
  city: { x: 0, y: 0, w: 620, h: 170 },
  minus: { x: 642, y: 1326, w: 110, h: 96 },
  level: { x: 764, y: 1326, w: 130, h: 96 },
  plus: { x: 906, y: 1326, w: 110, h: 96 },
};

// Fonts are inlined as data: URLs (Chromium will not load file:// fonts into setContent pages).
const fontCache = new Map();
const font = (root, pkg, file) => {
  const p = path.join(root, 'node_modules', '@fontsource', pkg, 'files', file);
  if (!fontCache.has(p)) fontCache.set(p, `data:font/woff2;base64,${fs.readFileSync(p).toString('base64')}`);
  return fontCache.get(p);
};
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const deg = (n) => `${n < 0 ? '−' : ''}${Math.abs(n)}°`;
const mm = (x) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10).toString();

export function renderHtml(m, root) {
  const f = (pkg, w) => font(root, pkg, `${pkg}-latin-${w}-normal.woff2`);
  const z = ZONES;
  const yesterday = m.yesterday ? `<span class="yday">(${esc(m.yesterday)})</span>` : '';
  const sunTag = m.sun === 'polarnight' ? 'Polar night' : m.sun === 'midnightsun' ? 'Midnight sun' : '';

  return `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Inter;font-weight:400;src:url(${f('inter', 400)})}
@font-face{font-family:Inter;font-weight:600;src:url(${f('inter', 600)})}
@font-face{font-family:Inter;font-weight:700;src:url(${f('inter', 700)})}
@font-face{font-family:SG;font-weight:500;src:url(${f('space-grotesk', 500)})}
@font-face{font-family:SG;font-weight:700;src:url(${f('space-grotesk', 700)})}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${W}px;height:${H}px;background:#fff;color:#000;overflow:hidden}
body{font-family:Inter;position:relative;-webkit-font-smoothing:antialiased}
.num{font-family:SG;font-variant-numeric:tabular-nums}
.abs{position:absolute}
header{left:56px;right:56px;top:48px;height:110px;display:flex;justify-content:space-between;align-items:flex-start}
.city{display:flex;align-items:center;gap:22px;font-size:68px;font-weight:700;letter-spacing:-1.5px;line-height:1}
.meta{text-align:right;font-size:30px;line-height:1.35}
.meta .date{font-weight:600}
.meta .upd{color:#333}
.hero{left:56px;right:56px;top:190px;height:380px;display:flex;align-items:center;justify-content:space-between}
.temp{font-family:SG;font-weight:500;font-size:330px;line-height:1;letter-spacing:-14px;margin-left:-12px}
.cond{left:56px;right:56px;top:600px;font-size:50px;line-height:1.2}
.cond b{font-weight:700}
.yday{font-weight:400;font-size:38px;margin-left:14px}
.details{left:56px;right:56px;top:680px;font-size:34px;color:#111}
.details .dot{margin:0 16px;color:#555}
.rule{left:56px;right:56px;height:3px;background:#000}
.label{left:56px;font-size:24px;font-weight:600;letter-spacing:3px;text-transform:uppercase;color:#333}
.hours{left:40px;right:40px;top:818px;display:grid;grid-template-columns:repeat(6,1fr);text-align:center}
.hours .t{font-size:30px;font-weight:600}
.hours .ic{height:86px;display:flex;justify-content:center;align-items:center}
.hours .tp{font-size:42px;font-weight:700;line-height:1.1}
.hours .mm{font-size:26px;color:#333;margin-top:2px}
.days{left:56px;right:56px;top:1108px}
.day{display:grid;grid-template-columns:250px 90px 1fr 170px;align-items:center;height:47px}
.day .n{font-size:34px;font-weight:600}
.day .hl{font-size:38px}
.day .hl .lo{color:#444}
.day .mm{font-size:30px;text-align:right}
footer .credit{left:56px;top:1342px;width:560px;font-size:22px;line-height:1.35;color:#222}
.btn{border:3px solid #000;border-radius:18px;display:flex;align-items:center;justify-content:center;font-family:SG;font-size:64px;font-weight:500;line-height:1}
.btn svg{display:block}
</style></head><body>
<header class="abs">
  <div class="city">${esc(m.city.name)}${swapIcon(56, 5)}</div>
  <div class="meta"><div class="date">${esc(m.date)}</div><div class="upd">Updated ${esc(m.updated)}${sunTag ? ` · ${sunTag}` : ''}</div></div>
</header>

<div class="abs hero">
  <div class="temp">${deg(m.tempRounded)}</div>
  ${icon(m.icon, 330, 11)}
</div>

<div class="abs cond"><b>${esc(m.condition)}</b>${yesterday}</div>
<div class="abs details">Feels like <span class="num">${deg(m.feels)}</span><span class="dot">·</span>Wind <span class="num">${m.wind}</span> m/s ${esc(m.windDir)}<span class="dot">·</span><span class="num">${mm(m.mmNextHour)}</span> mm next hour</div>

<div class="abs rule" style="top:752px"></div>
<div class="abs label" style="top:774px">Next 6 hours</div>
<div class="abs hours">
${m.hours
  .map(
    (h) => `<div><div class="t num">${h.time}</div><div class="ic">${icon(h.icon, 80, 4)}</div><div class="tp num">${deg(h.temp)}</div><div class="mm"><span class="num">${mm(h.mm)}</span> mm</div></div>`,
  )
  .join('')}
</div>

<div class="abs rule" style="top:1050px"></div>
<div class="abs label" style="top:1070px">Next 4 days</div>
<div class="abs days">
${m.days
  .map(
    (d) => `<div class="day"><div class="n">${esc(d.weekday)}</div><div>${icon(d.icon, 52, 3.5)}</div><div class="hl num">${deg(d.high)} <span class="lo">/ ${deg(d.low)}</span></div><div class="mm"><span class="num">${mm(d.mm)}</span> mm</div></div>`,
  )
  .join('')}
</div>

<div class="abs rule" style="top:1316px"></div>
<footer>
  <div class="abs credit">Forecast from Yr, delivered by the Norwegian Meteorological Institute and NRK</div>
  <div class="abs btn" style="left:${z.minus.x}px;top:${z.minus.y}px;width:${z.minus.w}px;height:${z.minus.h}px">−</div>
  <div class="abs btn" style="left:${z.plus.x}px;top:${z.plus.y}px;width:${z.plus.w}px;height:${z.plus.h}px">+</div>
</footer>
</body></html>`;
}
