#!/bin/sh
# One-command rebuild of The Market Feeling. Needs the lemo-opuscar library (core tools, deps + voice tier) and ffmpeg 7+.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
LIB=${LIB:-$(cd "$HERE/../.." && pwd)}
export LIB
[ -f "$LIB/core/render/video.mjs" ] || { echo "set LIB to the library folder"; exit 1; }
cd "$LIB"
sh "$HERE/tools/fonts.sh"
node -e "import('$HERE/story.js').then(m=>require('fs').writeFileSync('$HERE/lines.json',JSON.stringify(m.VO.map(v=>({id:v.id,text:v.text,voice:'af_heart',speed:.9})),null,1)))"
"$LIB/.venv/bin/python" core/tts/tts.py "$HERE/lines.json" "$HERE/voices"
node core/render/events.mjs "$HERE" --size 1080x1920
"$LIB/.venv/bin/python" "$HERE/music/score.py"
"$LIB/.venv/bin/python" "$HERE/mix.py"
node core/render/video.mjs "$HERE" --size 1080x1920 --q ssaa=1.5 --fps 24 --workers 3 --out "$HERE/out/video.mp4"
sh core/render/mux.sh "$HERE/out/video.mp4" "$HERE/out/mix.wav" "$HERE/the-market-feeling.mp4" 24 0
