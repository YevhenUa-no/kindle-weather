# Kindle weather dashboard

For a jailbroken Kindle Paperwhite 10th gen (firmware 5.16.2.1, WinterBreak).
Shows the images from https://yevhenua-no.github.io/kindle-weather/ full screen.

## Install

Plug the Kindle into the computer and copy:

| From this folder | To the Kindle drive |
|---|---|
| `weather/weather.sh` | `weather/weather.sh` |
| `weather-start.sh` | `documents/weather-start.sh` |
| `weather-stop.sh` | `documents/weather-stop.sh` |

Eject the Kindle. "Start Weather" and "Stop Weather" now appear in the Library.

## Start

Make sure Wi-Fi is on, then tap **Start Weather** in the Library.

- The weather of the last chosen city appears. Your frontlight level is shown between − and +.
- After 60 seconds the light switches off and the Kindle sleeps. The image stays on screen.
- It wakes by itself at **:12 and :42** every hour (a few minutes after GitHub makes new images),
  downloads all four cities, redraws, and sleeps again, with the light off.

## Use

- **Press the power button** to wake it: the light comes on and you have 60 seconds to tap.
- **City name** (top left, ⇄): next city (Oslo → Drammen → Bergen → Tromsø).
- **− / +** (bottom right): frontlight down / up by 2 (0–24). The level is remembered.

## Stop

- **Tap the top-right corner twice** (within 5 seconds; "Tap again to exit" appears after the first tap).
  The normal Kindle comes back with your screensaver, Wi-Fi and light level.
- If the normal Kindle is back but the dashboard might still be running (for example after a crash),
  tap **Stop Weather** in the Library.
- If the screen is ever stuck: hold the power button for about 40 seconds until the Kindle restarts.
  The dashboard does not start again by itself.

## Uninstall

1. Stop the dashboard (see above).
2. Plug the Kindle into the computer and delete:
   - the `weather` folder,
   - `documents/weather-start.sh` and `documents/weather-stop.sh`,
   - `documents/weather-start.sdr` and `documents/weather-stop.sdr`, if they exist.

Nothing else on the Kindle is changed. The jailbreak and the update block stay as they are.

## Test mode and logs

- Create an empty file `weather/debug` on the Kindle for short cycles (30 s awake, 3 min asleep)
  and a status line with a refresh counter. Delete it to go back to normal.
- `weather/weather.log` records every start, refresh, tap, sleep and wake-up (last 500 lines).
