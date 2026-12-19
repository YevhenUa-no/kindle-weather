// Simple black line icons on a 64x64 grid. `px` is the stroke width in real pixels,
// so small and large icons get the same visual weight.
const CLOUD = 'M20 48 H46 A10 10 0 0 0 46 28 A14 14 0 0 0 19 26 A11 11 0 0 0 20 48 Z';

const sun = (cx, cy, r, ray1, ray2) => {
  let s = `<circle cx="${cx}" cy="${cy}" r="${r}"/>`;
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    const c = Math.cos(a), n = Math.sin(a);
    s += `<line x1="${(cx + c * ray1).toFixed(1)}" y1="${(cy + n * ray1).toFixed(1)}" x2="${(cx + c * ray2).toFixed(1)}" y2="${(cy + n * ray2).toFixed(1)}"/>`;
  }
  return s;
};
const moon = (t = '') => `<path transform="${t}" d="M38 12 A21 21 0 1 0 52 44 A17 17 0 0 1 38 12 Z"/>`;
const cloud = (t = '') => `<path transform="${t}" fill="#fff" d="${CLOUD}"/>`;
const upCloud = cloud('translate(0 -9)');
const drops = (xs) => xs.map((x) => `<line x1="${x}" y1="45" x2="${x - 4}" y2="56"/>`).join('');
const flake = (x, y, r = 4) =>
  [0, 60, 120]
    .map((deg) => {
      const a = (deg * Math.PI) / 180, c = Math.cos(a) * r, n = Math.sin(a) * r;
      return `<line x1="${(x - c).toFixed(1)}" y1="${(y - n).toFixed(1)}" x2="${(x + c).toFixed(1)}" y2="${(y + n).toFixed(1)}"/>`;
    })
    .join('');

const SHAPES = {
  sun: sun(32, 32, 12, 18, 26),
  moon: moon(),
  partlyday: sun(23, 23, 8, 13, 18) + cloud('translate(10 9) scale(0.82)'),
  partlynight: moon('translate(-4 -6) scale(0.62)') + cloud('translate(10 9) scale(0.82)'),
  cloudy: cloud(),
  fog: '<line x1="10" y1="22" x2="54" y2="22"/><line x1="16" y1="32" x2="48" y2="32"/><line x1="10" y1="42" x2="54" y2="42"/><line x1="18" y1="52" x2="46" y2="52"/>',
  lightrain: upCloud + drops([28, 40]),
  rain: upCloud + drops([22, 33, 44]),
  heavyrain: upCloud + drops([18, 27, 36, 45]),
  sleet: upCloud + drops([24]) + flake(40, 51),
  snow: upCloud + flake(22, 50) + flake(42, 50) + flake(32, 58, 3.5),
  heavysnow: upCloud + flake(18, 49) + flake(32, 49) + flake(46, 49) + flake(25, 58, 3.5) + flake(39, 58, 3.5),
  thunder: upCloud + '<polyline points="35,40 28,51 36,51 30,62"/>',
};

export function icon(name, size, px = 3) {
  const sw = ((px * 64) / size).toFixed(2);
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" stroke="#000" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${SHAPES[name] || SHAPES.cloudy}</svg>`;
}

// "⇄" for the tappable city name (drawn, so it does not depend on font coverage).
export function swapIcon(size, px = 4) {
  const sw = ((px * 64) / size).toFixed(2);
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" fill="none" stroke="#000" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><line x1="10" y1="22" x2="52" y2="22"/><polyline points="42,12 52,22 42,32"/><line x1="54" y1="42" x2="12" y2="42"/><polyline points="22,32 12,42 22,52"/></svg>`;
}
