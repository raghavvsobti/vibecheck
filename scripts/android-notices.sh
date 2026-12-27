#!/usr/bin/env bash
# Checks notifications on the running emulator against scripts/fake-supabase.mjs.
set -u
PKG=com.raghavvsobti.vibecheck
S=http://localhost:54399
FAILS=0
mkdir -p shots
ok() { if [ "$2" = 0 ]; then echo "ok   $1"; else echo "FAIL $1"; FAILS=1; fi | tee -a shots/result.txt; [ "$2" = 0 ] || FAILS=1; }
shot() { adb exec-out screencap -p > "shots/$1.png"; }
notice() { curl -fsS -X POST "$S/test/notice" -H 'Content-Type: application/json' -d "$1" >/dev/null; }
showing() { adb shell dumpsys notification --noredact | grep -A60 "pkg=$PKG" | grep -q "$1"; }
within() { for _ in $(seq 1 "$1"); do showing "$2" && return 0; sleep 2; done; return 1; }

node scripts/fake-supabase.mjs > shots/server.log 2>&1 &
sleep 2
adb reverse tcp:54399 tcp:54399
adb install -r android/app/build/outputs/apk/release/app-release.apk || exit 1
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
adb logcat -c
T=$(curl -fsS $S/test/token | jq -r .token)
adb shell "am start -W -a android.intent.action.VIEW -d 'vibecheck://auth-callback#access_token=$T&refresh_token=r' $PKG"
sleep 30; shot 1-signed-in
curl -fsS $S/test/calls | jq -r '.[].path' | sort | uniq -c > shots/calls-1.txt
grep -q latest_notice shots/calls-1.txt; ok "the app signed in and started counting" $?

# 1. App open.
notice '{"title":"Omar sent you a pick","body":"Live one","url":"/activity","tag":"pick-live"}'
within 8 "Omar sent you a pick"; ok "shows while the app is open" $?
shot 2-open

# 2. App in the background and its process gone. Android has to start it again by itself.
# Clear the first one, so Android does not bundle the two into one card.
adb shell service call notification 1 >/dev/null
# Android only lets go of an app it no longer needs, so give it other things to do.
adb shell input keyevent HOME; sleep 3
adb shell am start -a android.settings.SETTINGS >/dev/null
for _ in $(seq 1 30); do adb shell am kill $PKG; sleep 2; [ -z "$(adb shell pidof $PKG)" ] && break; done
[ -z "$(adb shell pidof $PKG)" ]; ok "the app process is gone" $?
notice '{"title":"Aisha sent you a pick","body":"Dune: Part Two","url":"/activity","tag":"pick-closed"}'
adb shell dumpsys jobscheduler > shots/jobs.txt
# Android 14 lists it as "JOB androidx.work.systemjobscheduler:u0a192/0: ... com.raghavvsobti.vibecheck/androidx.work..."
NS=androidx.work.systemjobscheduler
job() { grep -E "^ *JOB .*$PKG/androidx\.work" "$1" | head -1 | sed -E 's#^ *JOB [^/]*/([0-9]+):.*#\1#'; }
JOB=$(job shots/jobs.txt)
echo "job: $JOB"
[ -n "$JOB" ]; ok "a background check is scheduled" $?
# Run it now, not in 15 minutes. The first run starts the app without a screen. The scheduler takes our kill for a "force stop"
# and puts the check back in the queue, so run that one too.
for _ in 1 2 3 4; do
  adb shell dumpsys jobscheduler > shots/jobs.txt
  adb shell cmd jobscheduler run -f -n $NS $PKG "$(job shots/jobs.txt)"
  within 8 "Aisha sent you a pick" && break
done
showing "Aisha sent you a pick"; ok "shows with the app closed" $?
! adb shell dumpsys activity activities | grep -i "ResumedActivity" | grep -q $PKG; ok "no screen of the app was open" $?
adb shell cmd statusbar expand-notifications; sleep 3; shot 3-closed
adb shell cmd statusbar collapse; sleep 1

# 3. The next check is lined up, and the same pick does not ring twice.
sleep 5
adb shell dumpsys jobscheduler > shots/jobs-2.txt; [ -n "$(job shots/jobs-2.txt)" ]; ok "the next check is scheduled" $?
curl -fsS $S/test/calls | jq -c '.[] | select(.path | test("new_notices")) | .body' > shots/checks.txt

# 4. Tapping it opens the app on Activity.
adb shell cmd statusbar expand-notifications; sleep 2
adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml shots/ui.xml >/dev/null
XY=$(grep -oE 'text="Aisha sent you a pick"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' shots/ui.xml | head -1 | grep -oE '[0-9]+' | tail -4 | tr '\n' ' ')
if [ -n "$XY" ]; then set -- $XY; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); fi
sleep 20; shot 4-tapped
adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml shots/ui2.xml >/dev/null
grep -q 'All caught up' shots/ui2.xml; ok "a tap opens Activity" $?

adb logcat -d > shots/logcat.txt
! grep -qE "FATAL EXCEPTION|Fatal signal" shots/logcat.txt; ok "no crash" $?
cat shots/result.txt
exit $FAILS
