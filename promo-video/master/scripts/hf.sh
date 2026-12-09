#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export PATH="$PWD/../tools/root/usr/bin:$PATH"
CLI=/home/mathis/.npm/_npx/110f701c48e68d66/node_modules/hyperframes/bin/hyperframes.mjs
VERSION=$(node -p "require('/home/mathis/.npm/_npx/110f701c48e68d66/node_modules/hyperframes/package.json').version")
[ "$VERSION" = 0.9.33 ] || { echo "Pinned CLI changed: $VERSION" >&2; exit 1; }
node "$CLI" "$@"
