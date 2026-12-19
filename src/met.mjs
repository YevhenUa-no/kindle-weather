// Fetches MET Norway Locationforecast 2.0 (the data behind Yr), following
// https://api.met.no/doc/TermsOfService:
//  - identify with a User-Agent that has the app name and a contact (repo URL),
//  - cache each response and do not ask again before its Expires time,
//  - send If-Modified-Since so unchanged data comes back as 304,
//  - coordinates at most 4 decimals.
import fs from 'node:fs/promises';
import path from 'node:path';

export const USER_AGENT =
  process.env.MET_USER_AGENT ||
  'kindle-weather/1.0 https://github.com/YevhenUa-no/kindle-weather';

export async function fetchForecast(city, cacheDir) {
  const file = path.join(cacheDir, `${city.id}.json`);
  let cached = null;
  try {
    cached = JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {}

  if (cached?.expires && Date.parse(cached.expires) > Date.now()) {
    return { data: cached.data, source: 'cache' };
  }

  const url =
    'https://api.met.no/weatherapi/locationforecast/2.0/compact' +
    `?lat=${city.lat.toFixed(4)}&lon=${city.lon.toFixed(4)}`;
  const headers = { 'User-Agent': USER_AGENT };
  if (cached?.lastModified) headers['If-Modified-Since'] = cached.lastModified;

  let res;
  try {
    res = await fetch(url, { headers });
  } catch (err) {
    if (cached) return { data: cached.data, source: 'cache (network error)' };
    throw err;
  }

  if (res.status === 304 && cached) {
    cached.expires = res.headers.get('expires') || cached.expires;
    await fs.writeFile(file, JSON.stringify(cached));
    return { data: cached.data, source: 'not modified' };
  }
  if (res.status === 203) {
    console.warn(`[met] ${city.id}: API version is deprecated (203). Check api.met.no.`);
  }
  if (!res.ok) {
    if (cached) return { data: cached.data, source: `cache (HTTP ${res.status})` };
    throw new Error(`MET API ${res.status} for ${city.id}`);
  }

  const data = await res.json();
  await fs.writeFile(
    file,
    JSON.stringify({
      lastModified: res.headers.get('last-modified'),
      expires: res.headers.get('expires'),
      data,
    }),
  );
  return { data, source: 'fresh' };
}
