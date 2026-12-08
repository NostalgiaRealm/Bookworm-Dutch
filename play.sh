#!/usr/bin/env sh
set -eu
bookworm_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
bookworm_binary="$bookworm_dir/release/linux-unpacked/bookworm-dutch"
if [ -x "$bookworm_binary" ]; then
  exec "$bookworm_binary" "$@"
fi
bookworm_latest=''
for bookworm_image in "$bookworm_dir"/release/Bookworm-Dutch-*-linux-*.AppImage; do
  if [ -f "$bookworm_image" ] && { [ -z "$bookworm_latest" ] || [ "$bookworm_image" -nt "$bookworm_latest" ]; }; then
    bookworm_latest=$bookworm_image
  fi
done
if [ -n "$bookworm_latest" ]; then
  chmod +x "$bookworm_latest"
  exec "$bookworm_latest" "$@"
fi
printf '%s\n' 'No Linux build found in release/. Build it with: npm ci && npm run dist:linux' >&2
exit 1
