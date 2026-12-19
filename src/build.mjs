// Builds public/<city>.png (1072x1448, 8-bit greyscale) for every city.
// Flags:
//   --city <id>        only this city
//   --no-history       do not read or write data/history.json (for local previews)
//   --fake-yesterday   pretend there is a reading from 24 h ago (preview of the bracket text)
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { fetchForecast } from './met.mjs';
import { CITIES, buildModel } from './weather.mjs';
import { loadHistory, saveHistory, record, compare } from './history.mjs';
import { renderHtml, W, H, ZONES } from './page.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (f) => args.includes(f);
const onlyCity = args.includes('--city') ? args[args.indexOf('--city') + 1] : null;

const outDir = path.join(root, 'public');
const cacheDir = path.join(root, 'data', 'cache');
const historyFile = path.join(root, 'data', 'history.json');
await fs.mkdir(outDir, { recursive: true });
await fs.mkdir(cacheDir, { recursive: true });

const useHistory = !flag('--no-history');
const history = useHistory ? await loadHistory(historyFile) : {};
const now = new Date();

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
let failed = 0;

for (const city of CITIES.filter((c) => !onlyCity || c.id === onlyCity)) {
  try {
    const { data, source } = await fetchForecast(city, cacheDir);
    const m = buildModel(city, data, now);

    let cmp = null;
    if (flag('--fake-yesterday')) {
      cmp = compare({ [city.id]: [{ t: new Date(now - 24 * 3600e3).toISOString(), temp: m.temp + 2.3 }] }, city.id, m.temp, now);
    } else if (useHistory) {
      cmp = compare(history, city.id, m.temp, now);
      record(history, city.id, m.temp, now);
    }

    m.yesterday = cmp?.text ?? null;
    m.delta = cmp ? cmp.diff : null;

    await page.setContent(renderHtml(m, root), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const shot = await page.screenshot({ clip: { x: 0, y: 0, width: W, height: H } });
    await sharp(shot).greyscale().toColourspace('b-w').png({ compressionLevel: 9 }).toFile(path.join(outDir, `${city.id}.png`));

    console.log(`${city.id}: ${m.tempRounded}° ${m.condition}${m.yesterday ? ` (${m.yesterday})` : ''} [${source}]`);
  } catch (err) {
    failed++;
    console.error(`${city.id}: FAILED ${err.stack || err}`);
  }
}

await browser.close();
if (useHistory) await saveHistory(historyFile, history);

await fs.writeFile(
  path.join(outDir, 'index.json'),
  JSON.stringify({ updated: now.toISOString(), cities: CITIES.map((c) => ({ id: c.id, name: c.name, image: `${c.id}.png` })), size: { w: W, h: H }, zones: ZONES }, null, 1) + '\n',
);
process.exit(failed ? 1 : 0);
