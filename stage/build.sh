#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$DIR/.." && pwd)"
APP="$DIR/Cue.app"
BIN="$APP/Contents/MacOS/Cue"
RES="$APP/Contents/Resources"

rm -rf "$DIR/DeckStage.app" "$DIR/deckstage"
mkdir -p "$APP/Contents/MacOS" "$RES"

if [ -f "$DIR/AppIcon.icns" ]; then
  cp "$DIR/AppIcon.icns" "$RES/AppIcon.icns"
fi

ICON_ENTRY=""
if [ -f "$RES/AppIcon.icns" ]; then
  ICON_ENTRY="  <key>CFBundleIconFile</key>
  <string>AppIcon</string>"
fi

cat > "$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleDisplayName</key>
  <string>Cue</string>
  <key>CFBundleExecutable</key>
  <string>Cue</string>
  <key>CFBundleIdentifier</key>
  <string>dev.adityavkk.cue</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>Cue</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
${ICON_ENTRY}
  <key>LSMinimumSystemVersion</key>
  <string>14.0</string>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSAppTransportSecurity</key>
  <dict>
    <key>NSAllowsArbitraryLoads</key>
    <true/>
  </dict>
  <key>CFBundleDocumentTypes</key>
  <array>
    <dict>
      <key>CFBundleTypeName</key>
      <string>HTML Slide Deck</string>
      <key>CFBundleTypeRole</key>
      <string>Viewer</string>
      <key>LSItemContentTypes</key>
      <array>
        <string>public.html</string>
      </array>
    </dict>
  </array>
</dict>
</plist>
PLIST

echo "Compiling Cue (arm64 macOS, Swift + AppKit + WebKit + Carbon + IOKit + QuartzCore + Network + Security)..."
swiftc \
  -O \
  -framework AppKit \
  -framework WebKit \
  -framework Carbon \
  -framework IOKit \
  -framework QuartzCore \
  -framework Network \
  -framework Security \
  "$DIR/main.swift" \
  -o "$BIN"

codesign --force --deep --sign - "$APP" 2>/dev/null || true

cat > "$DIR/cue" <<'SH'
#!/usr/bin/env bash
set -euo pipefail
SOURCE="${BASH_SOURCE[0]}"
while [ -L "$SOURCE" ]; do
  TARGET="$(readlink "$SOURCE")"
  case "$TARGET" in
    /*) SOURCE="$TARGET" ;;
    *) SOURCE="$(dirname "$SOURCE")/$TARGET" ;;
  esac
done
DIR="$(cd "$(dirname "$SOURCE")" && pwd)"
if [ "${1:-}" = "check" ]; then
  shift
  exec node "$DIR/../mcp/bin/cue-check.mjs" "$@"
fi
if [ "${1:-}" = "mcp" ]; then
  shift
  exec node "$DIR/../mcp/bin/cue-mcp.mjs" "$@"
fi
if [ "${1:-}" = "new" ]; then
  shift
  exec node "$DIR/../astro/scripts/create-deck.mjs" "$@"
fi
exec "$DIR/Cue.app/Contents/MacOS/Cue" "$@"
SH
chmod +x "$DIR/cue"

echo "Built: $APP"
echo "CLI:   $DIR/cue"
ls -lh "$BIN"
