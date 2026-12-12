#!/usr/bin/env bash
# Launch BlueDuckHornPredictor with -SCREENSHOT_DEMO and save PNG screenshots.
# The app keeps sample animals in memory for this argument only. A normal
# launch does not receive it and starts from an empty herd.
set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo "usage: capture_app_store_screenshots.sh <BlueDuckHornPredictor.app> <output-dir>" >&2
  exit 2
fi

APP=$1
OUTPUT=$2
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
SELECT="$ROOT/.github/scripts/select_simulator.py"
BUNDLE_ID=""

if [[ ! -d "$APP" || ! -f "$APP/Info.plist" ]]; then
  echo "Not a built app bundle: $APP" >&2
  exit 1
fi

BUNDLE_ID=$(/usr/libexec/PlistBuddy -c 'Print:CFBundleIdentifier' "$APP/Info.plist")
if [[ -z "$BUNDLE_ID" || "$BUNDLE_ID" == *'$'* ]]; then
  echo "Built app is missing a resolved bundle identifier." >&2
  exit 1
fi

mkdir -p "$OUTPUT"
xattr -cr "$APP" || true
codesign --force --sign - "$APP"

capture_device() {
  local udid=$1
  local name=$2
  local slug=$3
  local out="$OUTPUT/$slug"
  mkdir -p "$out"

  echo "Booting $name ($udid)"
  xcrun simctl boot "$udid" || true
  xcrun simctl bootstatus "$udid" -b
  xcrun simctl uninstall "$udid" "$BUNDLE_ID" || true
  xcrun simctl install "$udid" "$APP"
  xcrun simctl ui "$udid" appearance light || true
  xcrun simctl status_bar "$udid" override \
    --time "9:41" \
    --dataNetwork wifi \
    --wifiMode active \
    --wifiBars 3 \
    --cellularMode active \
    --cellularBars 4 \
    --batteryState charged \
    --batteryLevel 100 || true

  local screen
  for screen in predict herd methodology; do
    capture_screen "$udid" "$name" "$out" "$screen"
  done

  xcrun simctl terminate "$udid" "$BUNDLE_ID" || true

  if [[ "$name" == "iPhone 16 Pro Max" ]]; then
    local png width height
    for png in "$out"/*.png; do
      width=$(sips -g pixelWidth "$png" | awk '/pixelWidth/ { print $2 }')
      height=$(sips -g pixelHeight "$png" | awk '/pixelHeight/ { print $2 }')
      echo "$png is ${width}x${height}"
      if [[ "$width" != "1320" || "$height" != "2868" ]]; then
        echo "Expected iPhone 16 Pro Max screenshots to be 1320x2868." >&2
        exit 1
      fi
    done
  else
    local png
    for png in "$out"/*.png; do
      sips -g pixelWidth -g pixelHeight "$png" || true
    done
  fi
}

capture_screen() {
  local udid=$1
  local name=$2
  local out=$3
  local screen=$4
  local token ready container deadline contents png attempt

  token=$(uuidgen)
  png="$out/${screen}.png"
  xcrun simctl terminate "$udid" "$BUNDLE_ID" || true
  xcrun simctl launch "$udid" "$BUNDLE_ID" \
    -SCREENSHOT_DEMO \
    -SCREENSHOT_SCREEN "$screen" \
    -SCREENSHOT_TOKEN "$token" >/dev/null

  container=""
  for attempt in 1 2 3 4 5 6 7 8 9 10; do
    container=$(xcrun simctl get_app_container "$udid" "$BUNDLE_ID" data 2>/dev/null || true)
    if [[ -n "$container" ]]; then
      break
    fi
    sleep 0.5
  done
  if [[ -z "$container" ]]; then
    echo "The app data container was not created for $name." >&2
    exit 1
  fi
  ready="$container/Documents/screenshot-ready"
  deadline=$((SECONDS + 45))
  while (( SECONDS < deadline )); do
    if [[ -f "$ready" ]]; then
      contents=$(tr -d '[:space:]' < "$ready")
      if [[ "$contents" == "$token" ]]; then
        sleep 0.5
        xcrun simctl io "$udid" screenshot "$png"
        echo "Saved $png"
        return 0
      fi
    fi
    sleep 0.25
  done

  echo "Timed out waiting for $name $screen to become ready." >&2
  echo "Looked for token $token in $ready" >&2
  ls -la "$container/Documents" >&2 || true
  exit 1
}

eval "$(python3 "$SELECT" iphone)"
capture_device "$SIM_UDID" "$SIM_NAME" "$SIM_SLUG"

set +e
ipad_shell=$(python3 "$SELECT" ipad)
ipad_status=$?
set -e
if [[ "$ipad_status" -eq 0 ]]; then
  eval "$ipad_shell"
  capture_device "$SIM_UDID" "$SIM_NAME" "$SIM_SLUG"
elif [[ "$ipad_status" -eq 2 ]]; then
  echo "Skipping iPad screenshots; no 13-inch iPad Pro simulator is installed."
else
  exit "$ipad_status"
fi

echo "Screenshots written to $OUTPUT"
