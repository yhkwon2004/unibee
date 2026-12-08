#!/usr/bin/env bash
# 카카오톡·MessengerBot R 설치와 로그인을 마친 뒤 내 컴퓨터에서 한 번 실행(adb가 127.0.0.1:5555에 연결된 상태).
# 절전·백그라운드 제한 때문에 봇이 멈추지 않게 한다.
set -euo pipefail
DEVICE="${DEVICE:-127.0.0.1:5555}"
for pkg in com.kakao.talk com.xfl.msgbot; do
  adb -s "$DEVICE" shell dumpsys deviceidle whitelist "+$pkg" || true
  adb -s "$DEVICE" shell cmd appops set "$pkg" RUN_ANY_IN_BACKGROUND allow || true
done
adb -s "$DEVICE" shell settings put global stay_on_while_plugged_in 7
adb -s "$DEVICE" shell svc power stayon true || true
# 봇 스크립트를 MessengerBot R 폴더에 넣는다(앱에서 같은 이름으로 봇을 만든 뒤 컴파일).
adb -s "$DEVICE" shell mkdir -p /sdcard/msgbot/Bots/unibee
adb -s "$DEVICE" push "$(dirname "$0")/../../bot/unibee-bot.js" /sdcard/msgbot/Bots/unibee/unibee.js
echo "완료. MessengerBot R에서 'unibee' 봇을 켜고 컴파일해 주세요."
