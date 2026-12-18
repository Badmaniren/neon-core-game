#!/usr/bin/env bash
# A disposable Android 15 device for a manual GitHub Actions build.
set -euo pipefail
python3 tests/test_android_panel.py
: "${ANDROID_HOME:?Android SDK required}"
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH"
export ANDROID_SERIAL=emulator-5554
export ANDROID_USER_HOME="$RUNNER_TEMP/ashen-android"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
mkdir -p "$ANDROID_AVD_HOME"
image='system-images;android-35;google_apis;x86_64'
if [[ ! -w /dev/kvm ]]; then
  sudo setfacl -m "u:$(id -un):rw" /dev/kvm
fi
sdkmanager --install 'emulator' 'platform-tools' "$image" >/dev/null
echo no | avdmanager create avd --name ashen --device pixel_5 --package "$image" \
  --path "$ANDROID_AVD_HOME/ashen.avd" >/dev/null
test -s "$ANDROID_AVD_HOME/ashen.avd/config.ini"
if [[ ! -s "$ANDROID_AVD_HOME/ashen.ini" ]]; then
  printf 'avd.ini.encoding=UTF-8\npath=%s/ashen.avd\ntarget=android-35\n' "$ANDROID_AVD_HOME" > "$ANDROID_AVD_HOME/ashen.ini"
fi
emulator -list-avds
adb start-server
emulator -avd ashen -port 5554 -no-window -no-audio -no-boot-anim -no-snapshot \
  -gpu software -cores 2 -memory 2304 -no-metrics -camera-back none -camera-front none > "$RUNNER_TEMP/avd.log" 2>&1 &
emulator_pid=$!
trap 'kill "$emulator_pid" 2>/dev/null || true' EXIT
for i in {1..120}; do
  if ! kill -0 "$emulator_pid"; then tail -40 "$RUNNER_TEMP/avd.log"; exit 1; fi
  if [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == 1 ]]; then break; fi
  sleep 2
done
if [[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" != 1 ]]; then
  tail -40 "$RUNNER_TEMP/avd.log"
  exit 1
fi
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb shell settings put system screen_off_timeout 180000
adb shell settings put global window_animation_scale 0
adb shell settings put global transition_animation_scale 0
adb shell settings put global animator_duration_scale 0
# The first immersive app on a new AVD gets Android's "Viewing full
# screen" tutorial over the WebView. Acknowledge it on this AVD only.
adb shell settings put secure immersive_mode_confirmations confirmed
adb shell wm size 480x1000
adb shell wm density 210
adb shell getprop ro.build.version.release
adb shell dumpsys webviewupdate | grep 'Current WebView' || true
adb install -t "$1"
if ! python3 scripts/android-smoke.py; then
  tail -24 "$RUNNER_TEMP/avd.log"
  timeout 12 adb logcat -d 'AndroidRuntime:E' 'chromium:W' 'Capacitor/Console:I' 'Capacitor:E' '*:S' | tail -40 || true
  exit 1
fi
