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
# A freshly started emulator sometimes takes 20 seconds to pass a notification on.
within 25 "Omar sent you a pick"; ok "shows while the app is open" $?
shot 2-open

# 2. App in the background and its process gone. Android has to start it again by itself.
# Android only lets go of an app it no longer needs, so give it other things to do.
adb shell input keyevent HOME; sleep 3
adb shell am start -a android.settings.SETTINGS >/dev/null
for _ in $(seq 1 30); do adb shell am kill $PKG; sleep 2; [ -z "$(adb shell pidof $PKG)" ] && break; done
[ -z "$(adb shell pidof $PKG)" ]; ok "the app process is gone" $?
# Same tag as the first, so it takes its place. Two cards would be bundled, and a tap on the bundle only opens the app.
notice '{"title":"Aisha sent you a pick","body":"Dune: Part Two","url":"/activity","tag":"pick-live"}'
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
tap() {
  adb shell cmd statusbar expand-notifications; sleep 3
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml shots/ui.xml >/dev/null
  XY=$(grep -oE "text=\"$1\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" shots/ui.xml | head -1 | grep -oE '[0-9]+' | tail -4 | tr '\n' ' ')
  [ -n "$XY" ] || return 1
  set -- $XY; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2))
}
sees() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml shots/ui2.xml >/dev/null; grep -q "$1" shots/ui2.xml; }
tap "Aisha sent you a pick"; sleep 20; shot 4-tapped
sees 'All caught up'; ok "a tap opens Activity from a closed app" $?

# 5. The same with the app alive in the background.
adb shell am start -a android.intent.action.VIEW -d 'vibecheck://lists' $PKG >/dev/null; sleep 6; shot 5-lists
adb shell input keyevent HOME; sleep 2
notice '{"title":"Sara sent you a pick","body":"Severance","url":"/activity","tag":"pick-live"}'
within 8 "Sara sent you a pick"; ok "shows with the app in the background" $?
tap "Sara sent you a pick"; sleep 10; shot 6-tapped
sees 'All caught up'; ok "a tap opens Activity from the background" $?

# 6. Chat, live. The app fetches a new message the moment the server says so, with nobody touching the screen.
CHAT=/chats/00000000-0000-0000-0000-0000000000c1
say() { curl -fsS -X POST "$S/test/message" -H 'Content-Type: application/json' -d "{\"body\":\"$1\"}" >/dev/null; }
now() { date +%s%3N; }
# How long after $1 the app asked for messages, in ms.
asked() { curl -fsS $S/test/calls | jq --argjson t "$1" '[.[] | select(.path == "/rest/v1/messages" and .at >= $t) | .at - $t][0] // 99999'; }
say "hello there"
adb shell am start -a android.intent.action.VIEW -d "vibecheck:/$CHAT" $PKG >/dev/null; sleep 12; shot 7-chat
sees 'hello there'; ok "a chat opens with its messages" $?
for i in 1 2 3; do
  T=$(now); say "live number $i"; sleep 6; MS=$(asked "$T"); echo "message $i fetched after $MS ms"
  # The text itself comes over the websocket. The fetch after it only double-checks.
  sees "live number $i"; ok "message $i lands by itself" $?
done
adb shell input keyevent HOME; sleep 20
curl -fsS -X POST "$S/test/live" -H 'Content-Type: application/json' -d '{"mode":"on","drop":true}' >/dev/null
say "sent while away"; sleep 2
adb shell am start -n $PKG/.MainActivity >/dev/null; sleep 6; shot 8-back
sees 'sent while away'; ok "coming back shows what was sent meanwhile" $?
T=$(now); say "after coming back"; sleep 6; MS=$(asked "$T"); echo "after coming back: fetched after $MS ms"
sees 'after coming back'; ok "live again after coming back" $?
shot 9-live

# 7. The phone slept and its connections went dead without a word. A chat opened then still shows the new message at once.
adb shell am start -a android.intent.action.VIEW -d 'vibecheck://lists' $PKG >/dev/null; sleep 6
adb shell input keyevent HOME; sleep 15
curl -fsS -X POST "$S/test/freeze"; echo
say "sent while asleep"
T=$(now)
adb shell am start -a android.intent.action.VIEW -d "vibecheck:/$CHAT" $PKG >/dev/null
for _ in $(seq 1 20); do sees 'sent while asleep' && break; sleep 1; done
sees 'sent while asleep'; R=$?; W=$((($(now) - T) / 1000)); echo "after sleep: on screen within $W s, asked after $(asked "$T") ms"; shot 10-asleep
[ $R = 0 ] && [ $W -lt 13 ]; ok "after sleep the chat shows the new message" $?

# 8. The rest of the chat, by hand: slide to reply, hold for the menu, a voice message.
where() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb pull /sdcard/ui.xml shots/ui8.xml >/dev/null; grep -oE "(content-desc|text)=\"[^\"]*($1)[^\"]*\"[^>]*bounds=\"\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]\"" shots/ui8.xml | tail -1 | grep -oE '\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]' | tr '][,' '   '; }
press() { set -- $(where "$1"); [ $# = 4 ] && adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); }
adb shell pm grant $PKG android.permission.RECORD_AUDIO
set -- $(where 'sent while asleep, ')
Y=$((($2 + $4) / 2)); adb shell input swipe $(($1 + 60)) $Y $(($1 + 620)) $Y 350; sleep 2; shot 11-slide
sees 'Do not reply'; ok "sliding a message to the right quotes it" $?
adb shell input text 'my%sanswer'; sleep 2; press 'Send'; sleep 4; shot 12-reply
curl -fsS $S/test/calls | jq -e '[.[] | select(.path == "/rest/v1/messages" and .body.reply_to != null and .body.body == "my answer")] | length == 1' >/dev/null; ok "the reply goes out with its quote" $?
adb shell input keyevent BACK; sleep 1
set -- $(where 'sent while asleep, '); [ $# = 4 ] && adb shell input swipe $((($1 + $3) / 2)) $((($2 + $4) / 2)) $((($1 + $3) / 2)) $((($2 + $4) / 2)) 700; sleep 2; shot 13-menu
sees 'Forward'; ok "holding a message opens its menu" $?
adb shell input keyevent BACK; sleep 2
# The clock keeps ticking, so the screen never holds still long enough to be read. The send button is where the microphone was.
set -- $(where 'Record a voice message'); MIC="$((($1 + $3) / 2)) $((($2 + $4) / 2))"
adb shell input tap $MIC; sleep 4; shot 14-recording; adb shell input tap $MIC; sleep 6; shot 15-voice
curl -fsS $S/test/calls | jq -e '[.[] | select(.path | test("object/chat/.*m4a"))][0].bytes > 1000' >/dev/null; ok "a voice message records and uploads" $?
sees 'Play voice message'; ok "and shows in the chat" $?
# A shared title: the card asks whether you watched it, and one tap logs it.
curl -fsS -X POST "$S/test/message" -H 'Content-Type: application/json' -d '{"body":"","item_id":"00000000-0000-0000-0000-0000000000a1"}' >/dev/null; sleep 6; shot 16-card
sees 'Watched it?'; ok "a shared title asks if you watched it" $?
press 'Log Adhure Hum Adhure Tum: Loved it'; sleep 4; shot 17-logged
sees 'You: Loved it'; ok "one tap logs it" $?
press 'Message'; sleep 2; adb shell dumpsys input_method | grep -i contentMimeTypes | head -3
adb shell dumpsys input_method | grep -iq 'contentMimeTypes=.*image/'; ok "the keyboard is told that pictures are welcome" $?
adb shell input keyevent BACK; sleep 1
# 8b. In the middle of a chat every connection goes dead without a word, as on 5G. The next message still goes out in a few seconds.
for n in 1 2; do
  press 'Message'; sleep 2; adb shell input text "dead%sline%s$n"; sleep 2
  curl -fsS -X POST "$S/test/freeze"; echo; press 'Send'; T=$(now); sleep 10
  MS=$(curl -fsS $S/test/calls | jq --arg b "dead line $n" --argjson t "$T" '[.[] | select(.path == "/rest/v1/messages" and .body.body == $b) | .at - $t][0] // 99999')
  echo "dead connection $n: message out after $MS ms"; shot 24-dead-$n
  [ "$MS" -lt 3500 ]; ok "a message goes out over dead connections, $n" $?
  adb shell input keyevent BACK; sleep 1
done
# 9. A photo from the gallery.
python3 -c "import struct,zlib;w,h=2400,1600;r=b''.join(b'\\0'+bytes((x*255//w,y*255//h,120))*1 if False else b'\\0'+b''.join(bytes((x*255//w,y*255//h,120)) for x in range(w)) for y in range(h));c=lambda t,d:struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d));open('shots/test.png','wb').write(b'\\x89PNG\\r\\n\\x1a\\n'+c(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+c(b'IDAT',zlib.compress(r))+c(b'IEND',b''))"
adb push shots/test.png /sdcard/Pictures/test.png >/dev/null
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Pictures/test.png >/dev/null; adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1; sleep 5
press 'Attach a photo or a pick'; sleep 2; shot 18-attach; press 'Photo'; sleep 6; shot 19-picker
press 'Photo taken|Media taken'; sleep 2; press 'Add|Done|Select'; sleep 8; shot 20-photo
curl -fsS $S/test/calls | jq -e '[.[] | select(.path | test("object/chat/.*jpg"))][0].bytes > 3000' >/dev/null; ok "a photo from the gallery goes out, made smaller" $?

# 9b. A message while you are elsewhere in the app slides in from the top.
adb shell am start -a android.intent.action.VIEW -d 'vibecheck://lists' $PKG >/dev/null; sleep 5
say "from another chat"; sleep 1; sees 'from another chat. Open the chat'; R=$?; say "and one more"; sleep 1; shot 25-banner; [ $R = 0 ]; ok "a message slides in over another screen" $?
adb shell am start -a android.intent.action.VIEW -d "vibecheck:/$CHAT" $PKG >/dev/null; sleep 5
press 'Message'; sleep 2; shot 26-field
set -- $(where 'Message'); W=$(($3 - $1)); echo "the message field is $W wide"; [ "$W" -gt 500 ]; ok "the message field keeps its width" $?
adb shell input keyevent BACK; sleep 1
# 9c. You are on a title. The phone asks how it was when the time is up, with the app closed, and a button on it logs the answer.
curl -fsS -X POST "$S/test/doing" -H 'Content-Type: application/json' -d '{"seconds":100}'; echo
adb shell am force-stop $PKG; sleep 1
adb shell am start -a android.intent.action.VIEW -d 'vibecheck:///' $PKG >/dev/null; sleep 25; shot 27-now
sees 'You are watching Adhure'; ok "Home shows what you are on" $?
adb shell input keyevent HOME; sleep 3
adb shell am start -a android.settings.SETTINGS >/dev/null
for _ in $(seq 1 30); do adb shell am kill $PKG; sleep 2; [ -z "$(adb shell pidof $PKG)" ] && break; done
[ -z "$(adb shell pidof $PKG)" ]; ok "the app is closed again" $?
within 150 "How was Adhure"; ok "the phone asks how it was" $?
adb shell cmd statusbar expand-notifications; sleep 3; shot 28-asked
press 'Loved it|LOVED IT'; sleep 15; shot 29-answered
curl -fsS $S/test/calls | jq -c '[.[] | select(.path | endswith("answer_doing")) | .body]'
curl -fsS $S/test/calls | jq -e '[.[] | select((.path | endswith("answer_doing")) and .body.v == "loved")] | length == 1' >/dev/null; ok "one tap on the notification logs it, once" $?
! showing "How was Adhure"; ok "and the question goes away" $?
adb shell cmd statusbar collapse; sleep 1
adb shell am start -a android.intent.action.VIEW -d "vibecheck:/$CHAT" $PKG >/dev/null; sleep 15; shot 30-link
sees 'sent while asleep'; ok "a link opens its chat right after an answer from the notification" $?
# 10. No signal: the message waits. Close the app, get the signal back, open it: it goes by itself, and the chat was there all along.
# Without the cut, a line already open keeps working and the message goes out.
adb reverse --remove tcp:54399; curl -s -X POST "$S/test/cut"; sleep 2
press 'Message'; sleep 2; adb shell input text 'written%soffline'; sleep 2; press 'Send'; sleep 14; shot 21-waiting
sees 'Sends when you have a signal'; ok "with no signal the message waits" $?
adb shell input keyevent BACK; sleep 2; adb shell am force-stop $PKG; sleep 2
adb shell am start -a android.intent.action.VIEW -d "vibecheck:/$CHAT" $PKG >/dev/null; sleep 12; shot 22-offline-open
sees 'sent while asleep'; ok "a chat opens with no signal, after a restart" $?
sees 'written offline'; ok "and the unsent message is still there" $?
adb reverse tcp:54399 tcp:54399; sleep 25; shot 23-sent
curl -fsS $S/test/calls | jq -e '[.[] | select(.path == "/rest/v1/messages" and .body.body == "written offline")] | length == 1' >/dev/null; ok "it goes out by itself, once" $?
grep -q 'mark_read' <(curl -fsS $S/test/calls); ok "the friend is told you read it" $?

adb logcat -d > shots/logcat.txt
! grep -qE "FATAL EXCEPTION|Fatal signal" shots/logcat.txt; ok "no crash" $?
cat shots/result.txt
exit $FAILS
