#!/bin/sh
# kindle-weather dashboard for a jailbroken Kindle Paperwhite 10th gen (5.16.2.1).
# Usage: weather.sh start | stop | status
# Lives in /mnt/us/weather/ (the "weather" folder on the Kindle's USB drive).
#
# What it does while running:
#   - stops the normal Kindle interface and keeps the screensaver away
#   - every 30 minutes: Wi-Fi on, download all four city images, Wi-Fi off,
#     show the current city with a full refresh
#   - stays awake 60 s for taps after each refresh (or after you press the
#     power button), then sleeps until the next refresh
#   - taps: city name (top left) = next city; − / + (bottom right) = frontlight;
#           top right corner twice within 5 s = exit back to the Kindle
#   - on exit: restores screensaver, Wi-Fi and the normal Kindle interface

D=/mnt/us/weather
BASE=https://yevhenua-no.github.io/kindle-weather
CITIES="oslo drammen bergen tromso"
REFRESH=1800
AWAKE=60
OFFSET=720   # wake at :12 and :42, a few minutes after GitHub builds the images (:07 / :37)
# Test mode: create an empty file /mnt/us/weather/debug for short cycles.
DEBUG=; [ -f /mnt/us/weather/debug ] && DEBUG=1 && REFRESH=180 && AWAKE=30

next_refresh() { # epoch of the next refresh
  now=$(date +%s)
  if [ -n "$DEBUG" ]; then echo $((LAST + REFRESH)); return; fi
  n=$(( (now - OFFSET) / REFRESH * REFRESH + REFRESH + OFFSET ))
  [ $((n - now)) -lt 120 ] && n=$((n + REFRESH))   # just refreshed: skip to the slot after
  echo "$n"
}
FBINK=/mnt/us/libkh/bin/fbink
TOUCH=/dev/input/event2
RTC=/sys/class/rtc/rtc1/wakealarm
PIDF=$D/weather.pid
LOG=$D/weather.log
TAPS=$D/taps

# Raw input event "type|code<<16" values (little-endian 32-bit view of the event).
EV_X=3473411      # EV_ABS ABS_MT_POSITION_X
EV_Y=3538947      # EV_ABS ABS_MT_POSITION_Y
EV_ID=3735555     # EV_ABS ABS_MT_TRACKING_ID (-1 = finger lifted)

log() { echo "$(date '+%F %T') $*" >> "$LOG"; }
running() { [ -f "$PIDF" ] && kill -0 "$(cat "$PIDF")" 2>/dev/null; }

# ---------- screen ----------
gui_running() { initctl status lab126_gui 2>/dev/null | grep -q running; }
job_running() { initctl status "$1" 2>/dev/null | grep -q running; }
gui_off() { # like kindle-dash: stop the interface, the framework and webreader
  for j in lab126_gui framework webreader; do
    if job_running "$j"; then log "stopping $j"; stop "$j" >/dev/null 2>&1; fi
  done
}
state() { # one-line snapshot for the log
  echo "powerd=$(lipc-get-prop com.lab126.powerd state 2>/dev/null) gui=$(initctl status lab126_gui 2>/dev/null | cut -d' ' -f2) fw=$(initctl status framework 2>/dev/null | cut -d' ' -f2) wifi=$(lipc-get-prop com.lab126.wifid cmState 2>/dev/null)"
}
events() { # log every power-manager event (one lipc-wait-event per event so nothing is buffered)
  while :; do
    e=$(lipc-wait-event com.lab126.powerd '*' 2>&1) || sleep 2
    log "powerd event: $e"
  done
}
msg() { # small text line; $1 = text, $2 = pixel y
  $FBINK -q -S 2 -X 56 -Y "${2:-1180}" "$1" >/dev/null 2>&1
}

# Test mode only: a status line under the header so every refresh is visible.
COUNT=0; REFRESHED=-
tline() {
  [ -n "$DEBUG" ] || return 0
  $FBINK -q -S 2 -X 56 -Y 140 "TEST #$COUNT - refreshed $REFRESHED - $1                    " >/dev/null 2>&1
}

city_index() { i=$(cat "$D/city" 2>/dev/null); case "$i" in [0-3]) echo "$i";; *) echo 0;; esac; }
city_id() { set -- $CITIES; shift "$(city_index)"; echo "$1"; }

show() {
  f="$D/img/$(city_id).png"
  if [ -f "$f" ]; then
    eips -f -g "$f" >/dev/null 2>&1
    log "shown $(city_id) (eips $?)"
  else
    eips -c >/dev/null 2>&1; eips -c >/dev/null 2>&1
    msg "No weather image yet for $(city_id). Waiting for Wi-Fi..." 700
  fi
  draw_level
  tline "shown"
}

# The frontlight is off while the dashboard sleeps and during the automatic
# 30-minute refreshes; it comes back at "your" level (saved in $D/light) only
# when you wake the Kindle with the power button, and when you exit.
light() { lipc-get-prop com.lab126.powerd flIntensity 2>/dev/null; }
my_light() { v=$(cat "$D/light" 2>/dev/null); case "$v" in ''|*[!0-9]*) light;; *) echo "$v";; esac; }
light_on() { lipc-set-prop com.lab126.powerd flIntensity "$(my_light)"; }
light_off() { lipc-set-prop com.lab126.powerd flIntensity 0; }
draw_level() { # in the blank slot between − and + (x 764..894, y 1326..1422)
  $FBINK -q -S 4 -X 797 -Y 1358 "$(printf '%2d' "$(my_light)")" >/dev/null 2>&1
}
set_light() {
  v=$(( $(my_light) + $1 )); v=$(( v / 2 * 2 ))
  [ "$v" -lt 0 ] && v=0; [ "$v" -gt 24 ] && v=24
  echo "$v" > "$D/light"
  lipc-set-prop com.lab126.powerd flIntensity "$v"
  log "frontlight -> $v"
  draw_level
}

# ---------- network ----------
wifi_on() {
  lipc-set-prop com.lab126.cmd wirelessEnable 1
  n=0
  while [ $n -lt 40 ]; do
    [ "$(lipc-get-prop com.lab126.wifid cmState 2>/dev/null)" = CONNECTED ] && return 0
    sleep 1; n=$((n + 1))
  done
  log "Wi-Fi did not connect in 40 s"
  return 1
}
wifi_off() { lipc-set-prop com.lab126.cmd wirelessEnable 0; }

download_all() {
  wifi_on
  ok=0
  for c in $CITIES; do
    if curl -fsS -m 30 -o "$D/img/$c.tmp" "$BASE/$c.png" 2>>"$LOG"; then
      mv "$D/img/$c.tmp" "$D/img/$c.png"; ok=$((ok + 1))
    else
      rm -f "$D/img/$c.tmp"
    fi
  done
  COUNT=$((COUNT + 1)); REFRESHED=$(date +%H:%M:%S)
  log "downloaded $ok/4 images (#$COUNT)"
  wifi_off
}

# ---------- touch ----------
reader() { # appends "x y" to $TAPS each time a finger is lifted
  X=; Y=
  while :; do
    set -- $(dd if="$TOUCH" bs=16 count=1 2>/dev/null | od -An -v -t d4)
    [ $# -ge 4 ] || { sleep 1; continue; }
    case "$3" in
      $EV_X) X=$4 ;;
      $EV_Y) Y=$4 ;;
      $EV_ID) if [ "$4" = -1 ] && [ -n "$X" ] && [ -n "$Y" ]; then echo "$X $Y" >> "$TAPS"; X=; Y=; fi ;;
    esac
  done
}

EXIT_AT=0
handle_tap() { # $1 x, $2 y. Returns 1 when the user asked to exit.
  x=$1; y=$2; now=$(date +%s)
  log "tap $x $y"
  # test mode: mark where the Kindle thinks the finger was
  [ -f "$D/debug" ] && $FBINK -q -S 3 -X $((x - 12)) -Y $((y - 12)) "+" >/dev/null 2>&1
  if [ "$y" -lt 200 ] && [ "$x" -lt 640 ]; then
    i=$(( ($(city_index) + 1) % 4 )); echo "$i" > "$D/city"
    log "tap city -> $(city_id)"
    show
  elif [ "$y" -lt 200 ] && [ "$x" -ge 700 ]; then
    if [ $((now - EXIT_AT)) -le 5 ]; then log "tap exit"; return 1; fi
    EXIT_AT=$now
    $FBINK -q -S 2 -X 700 -Y 165 "Tap again to exit" >/dev/null 2>&1
  elif [ "$y" -ge 1300 ] && [ "$x" -ge 620 ] && [ "$x" -lt 770 ]; then
    set_light -2
  elif [ "$y" -ge 1300 ] && [ "$x" -ge 890 ]; then
    set_light 2
  fi
  return 0
}

awake_window() { # listen for taps; returns 1 on exit request
  log "awake ${AWAKE}s for taps"
  : > "$TAPS"; done_n=0
  deadline=$(( $(date +%s) + AWAKE ))
  while [ "$(date +%s)" -lt "$deadline" ]; do
    n=$(wc -l < "$TAPS" | tr -d " ")
    while [ "$done_n" -lt "$n" ]; do
      done_n=$((done_n + 1))
      handle_tap $(sed -n "${done_n}p" "$TAPS") || return 1
      deadline=$(( $(date +%s) + AWAKE ))
    done
    left=$(( deadline - $(date +%s) ))
    [ $((left % 5)) -eq 0 ] && tline "sleep in ${left}s"
    if [ "$EXIT_AT" -gt 0 ] && [ $(( $(date +%s) - EXIT_AT )) -gt 5 ]; then
      EXIT_AT=0
      $FBINK -q -S 2 -X 700 -Y 165 "                 " >/dev/null 2>&1
    fi
    sleep 1
  done
  return 0
}

WAKE=user
sleep_until() { # deep sleep until epoch $1; sets WAKE=timer, or WAKE=user if the power button woke it early
  WAKE=timer
  secs=$(( $1 - $(date +%s) ))
  if [ "$secs" -lt 30 ]; then [ "$secs" -gt 0 ] && sleep "$secs"; return; fi
  echo 0 > "$RTC" 2>/dev/null
  echo "+$secs" > "$RTC" 2>/dev/null || rtcwake -d /dev/rtc1 -m no -s "$secs" >/dev/null 2>&1
  log "sleeping ${secs}s"
  sync
  t0=$(date +%s)
  echo mem > /sys/power/state
  [ "$(date +%s)" -lt $(( $1 - 15 )) ] && WAKE=user
  log "woke after $(( $(date +%s) - t0 ))s ($WAKE): $(state)"
  sleep 3   # let the system settle (it may restart the Kindle interface)
  log "3s later: $(state)"
}

# ---------- main loop ----------
CLEANED=
cleanup() {
  [ -n "$CLEANED" ] && return; CLEANED=1
  log "exiting, restoring the Kindle"
  [ -n "$RPID" ] && kill "$RPID" 2>/dev/null
  [ -n "$EPID" ] && kill "$EPID" 2>/dev/null
  echo 0 > "$RTC" 2>/dev/null
  lipc-set-prop com.lab126.powerd preventScreenSaver 0
  light_on
  [ -n "$WIFI_ORIG" ] && lipc-set-prop com.lab126.cmd wirelessEnable "$WIFI_ORIG"
  rm -f "$PIDF" "$TAPS"
  eips -c >/dev/null 2>&1
  job_running webreader || start webreader >/dev/null 2>&1
  job_running framework || start framework >/dev/null 2>&1
  gui_running || start lab126_gui >/dev/null 2>&1
  log "restored: $(state)"
}

run() {
  mkdir -p "$D/img"
  [ -f "$LOG" ] && tail -n 500 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
  echo $$ > "$PIDF"
  WIFI_ORIG=$(lipc-get-prop com.lab126.cmd wirelessEnable 2>/dev/null)
  # remember your current level (not 0, in case a previous run stopped while dark)
  cur=$(light); [ "${cur:-0}" -gt 0 ] && echo "$cur" > "$D/light"
  trap 'cleanup; exit 0' TERM INT HUP
  log "started (city $(city_id), light $(light), refresh ${REFRESH}s, awake ${AWAKE}s): $(state)"

  lipc-set-prop com.lab126.powerd preventScreenSaver 1
  gui_off
  eips -c >/dev/null 2>&1
  msg "Weather: connecting to Wi-Fi..." 700
  reader & RPID=$!
  events & EPID=$!

  LAST=0
  while :; do
    gui_off
    log "loop: $(state)"
    if [ "$LAST" -eq 0 ] || [ "$WAKE" = timer ]; then   # first run, or the refresh timer woke us
      download_all; LAST=$(date +%s)
    fi
    show
    if [ "$WAKE" = user ]; then   # started, or woken by the power button: light on, wait for taps
      light_on
      awake_window || break
    fi
    light_off
    lipc-set-prop com.lab126.powerd preventScreenSaver 1
    target=$(next_refresh)
    tline "asleep, next refresh in $((target - $(date +%s)))s"
    sleep_until "$target"
  done
  cleanup
}

case "$1" in
  start)
    if running; then echo "already running"; exit 0; fi
    if command -v setsid >/dev/null 2>&1; then
      setsid sh "$0" run </dev/null >/dev/null 2>&1 &
    else
      nohup sh "$0" run </dev/null >/dev/null 2>&1 &
    fi
    ;;
  run) run ;;
  stop)
    if running; then
      kill "$(cat "$PIDF")"
      n=0; while running && [ $n -lt 15 ]; do sleep 1; n=$((n + 1)); done
    fi
    # make sure the normal Kindle is back even if the dashboard had crashed
    lipc-set-prop com.lab126.powerd preventScreenSaver 0
    [ -f "$D/light" ] && lipc-set-prop com.lab126.powerd flIntensity "$(cat "$D/light")"
    rm -f "$PIDF"
    job_running webreader || start webreader >/dev/null 2>&1
    job_running framework || start framework >/dev/null 2>&1
    gui_running || start lab126_gui >/dev/null 2>&1
    ;;
  status) if running; then echo "running (pid $(cat "$PIDF"))"; else echo "stopped"; fi ;;
  *) echo "usage: $0 start|stop|status"; exit 1 ;;
esac
