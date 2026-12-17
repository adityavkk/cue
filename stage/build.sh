#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
APP="$DIR/DeckStage.app"
BIN="$APP/Contents/MacOS/DeckStage"

mkdir -p "$APP/Contents/MacOS"

cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleExecutable</key>
  <string>DeckStage</string>
  <key>CFBundleIdentifier</key>
  <string>dev.fleacircus.deckstage</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>DeckStage</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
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

echo "Compiling DeckStage (arm64 macOS, Swift + AppKit + WebKit + Carbon + IOKit + QuartzCore)..."
swiftc \
  -O \
  -framework AppKit \
  -framework WebKit \
  -framework Carbon \
  -framework IOKit \
  -framework QuartzCore \
  "$DIR/main.swift" \
  -o "$BIN"

codesign --force --deep --sign - "$APP" 2>/dev/null || true

cat > "$DIR/deckstage" <<'SH'
#!/usr/bin/env bash
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
exec "$DIR/DeckStage.app/Contents/MacOS/DeckStage" "$@"
SH
chmod +x "$DIR/deckstage"

echo "Built: $APP"
echo "CLI:   $DIR/deckstage"
ls -lh "$BIN"
