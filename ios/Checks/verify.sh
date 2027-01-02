#!/bin/sh
# Run from a Mac with Xcode selected. No Apple account, device or signing required.
set -eu
cd "$(dirname "$0")/.."
if [ ! -f Climb/Web/index.html ]; then
  echo "Missing Climb/Web. Run npm run ios:prepare from the repository root." >&2
  exit 1
fi
plutil -lint Climb/Info.plist Climb/Climb.entitlements Climb.xcodeproj/project.pbxproj
work="$(mktemp -d)"
echo "Checking Climb in $work"
xcrun --sdk macosx swiftc Climb/DepthGrid.swift Checks/DepthGridTests.swift -o "$work/grid"
"$work/grid"
for flag in '' CLIMB_HEALTHKIT; do
  xcodebuild -project Climb.xcodeproj -scheme Climb -configuration Debug \
    -destination 'generic/platform=iOS' -derivedDataPath "$work/DerivedData" \
    CODE_SIGNING_ALLOWED=NO "SWIFT_ACTIVE_COMPILATION_CONDITIONS=DEBUG $flag" \
    -quiet build
done
test -s "$work/DerivedData/Build/Products/Debug-iphoneos/Climb.app/Web/index.html"
echo "Depth tests and both unsigned iOS builds passed."
