#!/usr/bin/env bash
# 우분투(22.04/24.04) 서버에서 한 번 실행: binder 커널 모듈을 켜고 가상 안드로이드를 띄운다.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v docker >/dev/null; then
  echo "Docker가 없습니다. https://docs.docker.com/engine/install/ubuntu/ 를 따라 먼저 설치해 주세요." >&2
  exit 1
fi

if ! grep -q binder /proc/filesystems && ! lsmod | grep -q binder_linux; then
  echo "binder 모듈을 켭니다…"
  sudo apt-get update -y
  sudo apt-get install -y "linux-modules-extra-$(uname -r)" || true
  sudo modprobe binder_linux devices="binder,hwbinder,vndbinder"
  # 재부팅 뒤에도 자동으로 켜지게 한다.
  echo "binder_linux" | sudo tee /etc/modules-load.d/redroid.conf >/dev/null
  echo 'options binder_linux devices="binder,hwbinder,vndbinder"' | sudo tee /etc/modprobe.d/redroid.conf >/dev/null
fi

sudo docker compose up -d
echo
echo "가상 안드로이드를 켰습니다. 부팅에 1~2분 걸립니다."
echo "내 컴퓨터에서:  ssh -N -L 5555:127.0.0.1:5555 <사용자>@<서버주소>"
echo "그다음:         adb connect 127.0.0.1:5555 && scrcpy -s 127.0.0.1:5555"
