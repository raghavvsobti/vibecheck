#!/usr/bin/env bash
# Sends a real notification through Firebase to the app on the running emulator, with the app closed.
set -u
PKG=com.raghavvsobti.vibecheck
S=http://localhost:54399
FAILS=0
mkdir -p shots
ok() { if [ "$2" = 0 ]; then echo "ok   $1"; else echo "FAIL $1"; fi | tee -a shots/result.txt; [ "$2" = 0 ] || FAILS=1; }
shot() { adb exec-out screencap -p > "shots/$1.png"; }
showing() { adb shell dumpsys notification --noredact | grep -A60 "pkg=$PKG" | grep -q "$1"; }
within() { for _ in $(seq 1 "$1"); do showing "$2" && return 0; sleep 1; done; return 1; }
address() { curl -fsS $S/test/calls | jq -r '[.[] | select(.path | endswith("register_device")) | .body.device_token] | last // empty'; }

node scripts/fake-supabase.mjs > shots/server.log 2>&1 &
sleep 2
adb reverse tcp:54399 tcp:54399
adb install -r android/app/build/outputs/apk/release/app-release.apk || exit 1
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
adb logcat -c
T=$(curl -fsS $S/test/token | jq -r .token)
adb shell "am start -W -a android.intent.action.VIEW -d 'vibecheck://auth-callback#access_token=$T&refresh_token=r' $PKG"
# Google Play services on a fresh emulator needs a while. Open the app again when it was too early.
for _ in 1 2 3 4; do
  for _ in $(seq 1 30); do [ -n "$(address)" ] && break 2; sleep 1; done
  adb shell am force-stop $PKG; adb shell monkey -p $PKG -c android.intent.category.LAUNCHER 1 >/dev/null
done
PHONE=$(address)
shot 1-signed-in
[ -n "$PHONE" ]; ok "Firebase gave this phone an address, and the app registered it" $?

adb shell input keyevent HOME; sleep 3
adb shell am start -a android.settings.SETTINGS >/dev/null
for _ in $(seq 1 30); do adb shell am kill $PKG; sleep 2; [ -z "$(adb shell pidof $PKG)" ] && break; done
[ -z "$(adb shell pidof $PKG)" ]; ok "the app is closed" $?
START=$(date +%s)
node scripts/check-firebase.mjs send "$PHONE"; ok "sent a pick through Firebase" $?
within 60 "Aisha sent you a pick"; R=$?
ok "it arrived with the app closed, after $(($(date +%s) - START)) seconds" $R
adb shell cmd statusbar expand-notifications; sleep 3; shot 2-arrived

adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml shots/ui.xml >/dev/null
XY=$(grep -oE 'text="Aisha sent you a pick"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' shots/ui.xml | head -1 | grep -oE '[0-9]+' | tail -4 | tr '\n' ' ')
[ -n "$XY" ] && { set -- $XY; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); }
sleep 20; shot 3-tapped
adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml shots/ui2.xml >/dev/null
grep -q 'All caught up' shots/ui2.xml; ok "a tap opens Activity" $?

# A chat message, tapped with the app closed, while the server never answers the request for messages.
# The notification holds the text, so the chat shows it anyway.
curl -fsS -X POST "$S/test/stall" -H 'Content-Type: application/json' -d '{"on":true}'; echo
adb shell input keyevent HOME; sleep 3
adb shell am start -a android.settings.SETTINGS >/dev/null
for _ in $(seq 1 30); do adb shell am kill $PKG; sleep 2; [ -z "$(adb shell pidof $PKG)" ] && break; done
SENT=$(date +%s%3N)
node scripts/check-firebase.mjs send "$PHONE" chat; ok "sent a chat message through Firebase" $?
within 60 "chat-test"; ok "the chat notification arrived with the app closed" $?
for _ in $(seq 1 20); do curl -fsS $S/test/calls | jq -e --argjson t "$SENT" '[.[] | select((.path | endswith("mark_delivered")) and .at > $t)] | length > 0' >/dev/null && break; sleep 1; done
curl -fsS $S/test/calls | jq -e --argjson t "$SENT" '[.[] | select((.path | endswith("mark_delivered")) and .at > $t)] | length > 0' >/dev/null; ok "the closed app told the server it got the message" $?
adb shell cmd statusbar expand-notifications; sleep 3; shot 4-chat-arrived
adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml shots/ui3.xml >/dev/null
XY=$(grep -oE 'text="Text from the push"[^>]*bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' shots/ui3.xml | head -1 | grep -oE '[0-9]+' | tail -4 | tr '\n' ' ')
[ -n "$XY" ] && { set -- $XY; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); }
sleep 15; shot 5-chat-opened
adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml shots/ui4.xml >/dev/null
grep -q 'Text from the push, ' shots/ui4.xml; ok "tapping it opens the chat with the text in it" $?

# Answer from the notification itself, with the app closed.
curl -fsS -X POST "$S/test/stall" -H 'Content-Type: application/json' -d '{"on":false}'; echo
adb shell input keyevent HOME; sleep 3
adb shell am start -a android.settings.SETTINGS >/dev/null
for _ in $(seq 1 30); do adb shell am kill $PKG; sleep 2; [ -z "$(adb shell pidof $PKG)" ] && break; done
where() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml shots/ui5.xml >/dev/null; grep -oE "(content-desc|text)=\"($1)\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" shots/ui5.xml | tail -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tr '][,' '   '; }
press() { set -- $(where "$1"); [ $# = 4 ] && adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); }
node scripts/check-firebase.mjs send "$PHONE" chat; within 60 "chat-test"
[ -z "$(adb shell dumpsys activity activities | grep -i ResumedActivity | grep $PKG)" ]; ok "no screen of the app is open" $?
adb shell cmd statusbar expand-notifications; sleep 3; press 'Reply|REPLY'; sleep 2; adb shell input text 'from%sthe%sshade'; sleep 1; shot 6-replying
press 'Send|SEND' || adb shell input keyevent ENTER; sleep 12; shot 7-replied
curl -fsS $S/test/calls | jq -c '[.[] | select(.path == "/rest/v1/messages" and .body.body != null) | .body]'
curl -fsS $S/test/calls | jq -e '[.[] | select(.path == "/rest/v1/messages" and .body.body == "from the shade")] | length == 1' >/dev/null; ok "a reply typed into the notification goes out, once" $?
! showing "chat-test"; ok "and the notification goes away" $?

adb logcat -d > shots/logcat.txt
! grep -qE "FATAL EXCEPTION|Fatal signal" shots/logcat.txt; ok "no crash" $?
cat shots/result.txt
exit $FAILS
