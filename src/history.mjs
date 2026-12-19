// data/history.json: { "<cityId>": [ { "t": ISO time, "temp": °C }, ... ] }
// Keeps the last 48 hours. Compares "now" with the reading closest to 24 h ago.
import fs from 'node:fs/promises';

const H = 3600000;
const KEEP = 48 * H;
const TOLERANCE = 2 * H; // a reading within 22–26 h ago counts as "yesterday"

export async function loadHistory(file) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {
    return {};
  }
}

export async function saveHistory(file, history) {
  await fs.writeFile(file, JSON.stringify(history, null, 1) + '\n');
}

export function record(history, cityId, temp, now = new Date()) {
  const list = (history[cityId] || []).filter((r) => now - Date.parse(r.t) <= KEEP);
  list.push({ t: now.toISOString(), temp: Math.round(temp * 10) / 10 });
  history[cityId] = list;
}

// Returns { text: "2° colder than yesterday", diff: -2.3 }, or null when there is
// no reading from ~24 h ago.
export function compare(history, cityId, temp, now = new Date()) {
  const target = now.getTime() - 24 * H;
  let best = null;
  for (const r of history[cityId] || []) {
    const dist = Math.abs(Date.parse(r.t) - target);
    if (dist <= TOLERANCE && (!best || dist < best.dist)) best = { ...r, dist };
  }
  if (!best) return null;
  const diff = temp - best.temp;
  if (Math.abs(diff) < 1) return { text: 'same as yesterday', diff: 0 };
  const n = Math.round(Math.abs(diff));
  return { text: `${n}° ${diff < 0 ? 'colder' : 'warmer'} than yesterday`, diff: Math.sign(diff) * n };
}
