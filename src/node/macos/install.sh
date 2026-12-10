#!/bin/sh
set -eu

app=$1
staging=$2
source=$(dirname "$0")

# Keep the same signed app across plugin updates so macOS remembers its permission.
if [ -d "$app" ]; then exit 0; fi

bundle="$staging/OpenCode Voice Node.app"
mkdir -p "$bundle/Contents/MacOS"
cp "$source/Info.plist" "$bundle/Contents/Info.plist"
/usr/bin/xcrun swiftc "$source/VoiceNode.swift" -o "$bundle/Contents/MacOS/VoiceNode"
/usr/bin/codesign --sign - "$bundle"
/bin/mv "$bundle" "$app"
