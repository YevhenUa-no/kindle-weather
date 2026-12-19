# kindle-weather

Weather images for a jailbroken Kindle Paperwhite (1072×1448, 8-bit greyscale PNG).

A GitHub Action runs every 30 minutes, fetches the forecast from the
[MET Norway Locationforecast API](https://api.met.no/weatherapi/locationforecast/2.0/documentation)
(the data behind Yr), renders one image per city and publishes them with GitHub Pages:

- `oslo.png`, `drammen.png`, `bergen.png`, `tromso.png`
- `index.json`: city list and the touch areas used by the Kindle script

`data/history.json` keeps the last 48 hours of temperatures for the
"(2° colder than yesterday)" comparison. `data/cache/` (kept in the Actions cache, not in git) holds MET responses so the
API is only asked again after its `Expires` time, as the
[MET terms of service](https://api.met.no/doc/TermsOfService) require.

Forecast from Yr, delivered by the Norwegian Meteorological Institute and NRK.

## Kindle

The Kindle side (Start/Stop Weather scriptlets and the dashboard script) is in
[`kindle/`](kindle/README.md), with install, use, stop and uninstall instructions.

## Run locally

```
npm ci
npx playwright install chromium-headless-shell
npm run preview   # no history; fake "yesterday" text to check the layout
npm run build     # real run: reads and updates data/history.json
```
