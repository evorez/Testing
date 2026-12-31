#!/usr/bin/env bash
# Run the real Android instrumentation suite and retain device evidence.
set -uo pipefail

cd "$(dirname "$0")/.."
status=0

# Target only the app; unqualified tasks also build library test APKs.
./gradlew :app:connectedDebugAndroidTest \
  -PreactNativeArchitectures=x86_64 \
  -PEVOREZ_EMULATOR_ABI=x86_64 \
  --no-daemon --stacktrace || status=$?

mkdir -p app/build/outputs/androidTest-results/device
ADB="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}/platform-tools/adb"
"$ADB" logcat -d > app/build/outputs/androidTest-results/device/logcat.txt 2>&1 || true
"$ADB" pull \
  /sdcard/Android/data/in.evorez.ai/files/Pictures/evorez-smoke \
  app/build/outputs/androidTest-results/device/screenshots 2>&1 || true

exit "$status"
