#!/usr/bin/env bash
# Bump every ?v=N and the SW cache version together, so phones never get a half-old game.
set -e
cd "$(dirname "$0")/.."
n=$(grep -o "deepward-v[0-9]*" sw.js | head -1 | grep -o "[0-9]*$")
n=$((n+1))
sed -i -E "s/\?v=[0-9]+/?v=$n/g" index.html sw.js js/*.js
sed -i -E "s/deepward-v[0-9]+/deepward-v$n/" sw.js
echo "bumped to v$n"
