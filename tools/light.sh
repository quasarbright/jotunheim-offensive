# Works out the town's light again. Run it whenever a building, a lamp or a tree has moved, or the game falls back to live light.
# Needs the game served from the repo root on PORT (8124), g++, and python3 with numpy and Pillow. About 12 minutes for each hour of day on 4 cores.
set -e; cd "$(dirname "$0")/.."; PORT=${PORT:-8124} node tools/light-dump.cjs; tall=$(node -p "require('/tmp/bake/info.json').H")
g++ -O3 -march=native -ffast-math -pthread -o /tmp/bake/bake tools/light-bake.cpp
for hour in ${@:-late dusk}; do /tmp/bake/bake /tmp/bake $hour -212 212 -212 212 144 2048 212 0.46 1.7 $tall > /tmp/bake/$hour.json; python3 tools/light-pack.py $hour $tall; done
