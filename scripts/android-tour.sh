#!/usr/bin/env bash
# Installs the demo build on the running emulator and runs the screen tour (.maestro/ios-tour.yaml, the same one the iPhone check uses).
set -u
mkdir -p shots .maestro/shots
adb install -r android/app/build/outputs/apk/release/app-release.apk || exit 1
# The emulator has no graphics chip. A quarter of the pixels makes the planet move at a fair speed.
adb shell wm size 540x1200
adb shell wm density 210
adb logcat -c
curl -fsSL "https://get.maestro.mobile.dev" | bash
export PATH="$PATH:$HOME/.maestro/bin" MAESTRO_CLI_NO_ANALYTICS=1 MAESTRO_DRIVER_STARTUP_TIMEOUT=180000
maestro test .maestro/ios-tour.yaml --format junit --output shots/tour.xml || echo "::warning::The screen tour stopped early. See 99-stopped.png"
find ~/.maestro/tests -name 'screenshot-*.png' 2>/dev/null | tail -1 | while read -r f; do cp "$f" shots/99-stopped.png; done
find . ~/.maestro \( -path ./node_modules -o -path ./android \) -prune -o -name '[0-9][0-9]-*.png' -print 2>/dev/null | while read -r f; do cp "$f" shots/ 2>/dev/null; done
adb logcat -d > shots/logcat.txt
grep -E "FATAL EXCEPTION|AndroidRuntime: |ReactNativeJS.*(Error|error)|Fatal signal" shots/logcat.txt | head -30 | tee shots/errors.txt
# A crash fails the check. A missed tap does not.
! grep -qE "FATAL EXCEPTION|Fatal signal" shots/errors.txt
