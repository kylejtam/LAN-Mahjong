#!/usr/bin/env bash
# Makes the Cantonese announcement clips that ship with the game (client/public/voice/*.mp3).
# Needs espeak-ng (Cantonese voice "yue") and ffmpeg. Run again after changing a word below.
set -euo pipefail
out="$(dirname "$0")/../client/public/voice"
mkdir -p "$out"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# Jyutping (with tone numbers) for the numbers 1-9, so 筒 can be spoken in tone 6 (tung6).
jp=(jat1 ji6 saam1 sei3 ng5 luk6 cat1 baat3 gau2)

say_jp() { # key, Jyutping text (tone numbers as digits)
  espeak-ng -v yue-Latn-jyutping -p 70 -s 140 "$2" --stdout > "$tmp/$1.wav"
  ffmpeg -v error -y -i "$tmp/$1.wav" -ac 1 -ar 22050 \
    -af "silenceremove=start_periods=1:start_threshold=-60dB,areverse,silenceremove=start_periods=1:start_threshold=-60dB,areverse,afade=t=in:d=0.01,apad=pad_dur=0.03,loudnorm=I=-16:TP=-2" \
    -b:a 48k "$out/$1.mp3"
}

say() { # key, Cantonese text
  # Female voice variant (+f2), a little higher (-p 70) and slightly slower (-s 140) than the default.
  espeak-ng -v yue+f2 -p 70 -s 140 "$2" --stdout > "$tmp/$1.wav"
  # Trim silence at the start and end (quiet threshold, so word endings are kept), add a
  # short silent tail so the last sound isn't cut as the next clip starts, and even out the volume.
  ffmpeg -v error -y -i "$tmp/$1.wav" -ac 1 -ar 22050 \
    -af "silenceremove=start_periods=1:start_threshold=-60dB,areverse,silenceremove=start_periods=1:start_threshold=-60dB,areverse,afade=t=in:d=0.01,apad=pad_dur=0.03,loudnorm=I=-16:TP=-2" \
    -b:a 48k "$out/$1.mp3"
}

nums=(一 二 三 四 五 六 七 八 九)
for i in 1 2 3 4 5 6 7 8 9; do
  say "m$i" "${nums[$((i-1))]}萬"
  say_jp "p$i" "${jp[$((i-1))]} tung6"
  say "s$i" "${nums[$((i-1))]}索"
done
say wE "東"; say wS "南"; say wW "西"; say wN "北"
say dR "紅中"; say dG "發財"; say dW "白板"
say f1 "梅"; say f2 "蘭"; say f3 "菊"; say f4 "竹"
say n1 "春"; say n2 "夏"; say n3 "秋"; say n4 "冬"
say chow "上"; say pong "碰"; say gong "槓"
say win "食糊"; say selfpick "自摸"; say tie "和"
for i in 1 2 3 4 5 6 7 8 9; do say "fan$i" "${nums[$((i-1))]}番"; done
say fan10 "十番"
echo "Made $(ls "$out" | wc -l) clips in $out"
