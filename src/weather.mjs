// Turns a Locationforecast "compact" response into what the Glance page shows.
export const TZ = 'Europe/Oslo';

export const CITIES = [
  { id: 'oslo', name: 'Oslo', lat: 59.9139, lon: 10.7522 },
  { id: 'drammen', name: 'Drammen', lat: 59.7439, lon: 10.2045 },
  { id: 'bergen', name: 'Bergen', lat: 60.3913, lon: 5.3221 },
  { id: 'tromso', name: 'Tromsø', lat: 69.6492, lon: 18.9553 },
];

const TEXT = {
  clearsky: 'Clear sky',
  fair: 'Fair',
  partlycloudy: 'Partly cloudy',
  cloudy: 'Cloudy',
  fog: 'Fog',
  lightrain: 'Light rain',
  rain: 'Rain',
  heavyrain: 'Heavy rain',
  lightrainshowers: 'Light rain showers',
  rainshowers: 'Rain showers',
  heavyrainshowers: 'Heavy rain showers',
  lightsleet: 'Light sleet',
  sleet: 'Sleet',
  heavysleet: 'Heavy sleet',
  lightsleetshowers: 'Light sleet showers',
  sleetshowers: 'Sleet showers',
  heavysleetshowers: 'Heavy sleet showers',
  lightsnow: 'Light snow',
  snow: 'Snow',
  heavysnow: 'Heavy snow',
  lightsnowshowers: 'Light snow showers',
  snowshowers: 'Snow showers',
  heavysnowshowers: 'Heavy snow showers',
};

// "lightrainshowers_night" -> { base: 'lightrainshowers', night: true, thunder: false }
export function parseSymbol(code = 'cloudy') {
  const [raw, variant] = code.split('_');
  const thunder = raw.endsWith('andthunder');
  const base = thunder ? raw.slice(0, -'andthunder'.length) : raw;
  return { base, night: variant === 'night' || variant === 'polartwilight', thunder };
}

const hasPrecipWord = (base) => /rain|sleet|snow/.test(base);

// If MET says e.g. "cloudy" but rain is actually forecast for the hour,
// show it as light rain (or light snow when it is freezing).
export function effectiveSymbol(code, mm, temp) {
  const s = parseSymbol(code);
  if (!hasPrecipWord(s.base) && mm >= 0.1) {
    s.base = temp <= 0 ? 'lightsnow' : 'lightrain';
  }
  return s;
}

export function conditionText(s) {
  const t = TEXT[s.base] || s.base;
  return s.thunder ? `${t} and thunder` : t;
}

// Icon name used by icons.mjs.
export function iconName(s) {
  if (s.thunder) return 'thunder';
  const b = s.base;
  if (b.includes('sleet')) return 'sleet';
  if (b.includes('snow')) return b.startsWith('heavy') ? 'heavysnow' : 'snow';
  if (b.includes('rain')) return b.startsWith('light') ? 'lightrain' : b.startsWith('heavy') ? 'heavyrain' : 'rain';
  if (b === 'fog') return 'fog';
  if (b === 'cloudy') return 'cloudy';
  if (b === 'clearsky') return s.night ? 'moon' : 'sun';
  return s.night ? 'partlynight' : 'partlyday'; // fair, partlycloudy
}

// Wind chill (Environment Canada / JAG-TI formula), which is what "feels like" means in Norway.
export function feelsLike(t, windMs) {
  const v = windMs * 3.6;
  if (t > 10 || v < 4.8) return t;
  const p = Math.pow(v, 0.16);
  return 13.12 + 0.6215 * t - 11.37 * p + 0.3965 * t * p;
}

export function compass(deg) {
  if (deg == null) return '';
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

// Local date parts in Oslo time.
export function local(date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      weekday: 'long',
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return { ...parts, key: `${parts.year}-${parts.month}-${parts.day}`, hm: `${parts.hour}:${parts.minute}` };
}

// Sun never rises today? Uses the noon elevation (refraction -0.833°).
export function sunState(lat, date) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const n = Math.floor((date - start) / 86400000);
  const decl = 23.44 * Math.sin(((2 * Math.PI) / 365) * (284 + n));
  const noon = 90 - lat + decl;
  const midnight = lat + decl - 90;
  if (noon < -0.833) return 'polarnight';
  if (midnight > -0.833) return 'midnightsun';
  return 'normal';
}

const round = (x) => Math.round(x);
const precip1 = (e) => e.data.next_1_hours?.details?.precipitation_amount;

export function buildModel(city, forecast, now = new Date()) {
  const ts = forecast.properties.timeseries;
  // Current = the latest step that has started (MET's first step is the current hour).
  let i = ts.findIndex((e) => Date.parse(e.time) > now.getTime()) - 1;
  if (i < 0) i = 0;
  const cur = ts[i];
  const d = cur.data.instant.details;
  const mmNow = precip1(cur) ?? 0;
  const sym = effectiveSymbol(cur.data.next_1_hours?.summary?.symbol_code ?? cur.data.next_6_hours?.summary?.symbol_code, mmNow, d.air_temperature);

  const hours = ts.slice(i + 1, i + 7).map((e) => {
    const t = e.data.instant.details.air_temperature;
    const mm = precip1(e) ?? 0;
    const s = effectiveSymbol(e.data.next_1_hours?.summary?.symbol_code, mm, t);
    return { time: local(new Date(e.time)).hm, icon: iconName(s), temp: round(t), mm };
  });

  // Daily high/low/precip for the next 4 days (tomorrow onwards), Oslo time.
  const todayKey = local(now).key;
  const byDay = new Map();
  for (let k = 0; k < ts.length - 1; k++) {
    const e = ts[k];
    const when = new Date(e.time);
    const L = local(when);
    if (L.key <= todayKey) continue;
    const day = byDay.get(L.key) || { key: L.key, weekday: L.weekday, temps: [], mm: 0, symbol: null, symbolDist: 99, wind: 0, windDir: null };
    const det = e.data.instant.details;
    day.temps.push(det.air_temperature);
    if (det.wind_speed >= day.wind) {
      day.wind = det.wind_speed;
      day.windDir = det.wind_from_direction;
    }
    const step = (Date.parse(ts[k + 1].time) - when.getTime()) / 3600000;
    if (step <= 1 && precip1(e) != null) day.mm += precip1(e);
    else if (e.data.next_6_hours?.details?.precipitation_amount != null) day.mm += e.data.next_6_hours.details.precipitation_amount * Math.min(step, 6) / 6;
    // Symbol for the day: the 6-hour forecast starting closest to 12:00 local.
    const code6 = e.data.next_6_hours?.summary?.symbol_code;
    const dist = Math.abs(Number(L.hour) - 12);
    if (code6 && dist < day.symbolDist) {
      day.symbol = code6;
      day.symbolDist = dist;
    }
    byDay.set(L.key, day);
  }
  const days = [...byDay.values()]
    .filter((x) => x.temps.length >= 3)
    .slice(0, 6)
    .map((x) => ({
      weekday: x.weekday,
      // A dry-looking symbol on a day with ≥1 mm still gets a rain/snow icon.
      icon: iconName(x.mm >= 1 ? effectiveSymbol(x.symbol || 'cloudy', x.mm, (Math.max(...x.temps) + Math.min(...x.temps)) / 2) : parseSymbol(x.symbol || 'cloudy')),
      high: round(Math.max(...x.temps)),
      low: round(Math.min(...x.temps)),
      mm: Math.round(x.mm * 10) / 10,
      wind: Math.round(x.wind),
      windDir: compass(x.windDir),
    }));

  const nowL = local(now);
  return {
    city,
    date: `${nowL.weekday} ${Number(nowL.day)} ${new Intl.DateTimeFormat('en-GB', { timeZone: TZ, month: 'long' }).format(now)}`,
    updated: nowL.hm,
    sun: sunState(city.lat, now),
    temp: d.air_temperature,
    tempRounded: round(d.air_temperature),
    icon: iconName(sym),
    condition: conditionText(sym),
    feels: round(feelsLike(d.air_temperature, d.wind_speed)),
    wind: Math.round(d.wind_speed),
    windDir: compass(d.wind_from_direction),
    mmNextHour: mmNow,
    hours,
    days,
  };
}
