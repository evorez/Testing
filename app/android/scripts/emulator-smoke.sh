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

EVIDENCE=app/build/outputs/androidTest-results/device
mkdir -p "$EVIDENCE"
ADB="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}/platform-tools/adb"
"$ADB" logcat -d > "$EVIDENCE/logcat.txt" 2>&1 || true

# Keep the original Gradle status, but make device-side failures visible in
# the Actions step log as well as in the uploaded evidence artifact.
if [ -d app/build/outputs/androidTest-results/connected ]; then
  cp -R app/build/outputs/androidTest-results/connected/. "$EVIDENCE/" 2>/dev/null || true
fi
echo "--- Instrumentation XML ---"
find app/build/outputs/androidTest-results -type f -name 'TEST-*.xml' -print | sort | while read -r result; do
  echo "--- $result ---"
  cat "$result"
done
echo "--- Device logcat diagnostics ---"
grep -nE 'in\.evorez\.ai|EvorezDeviceSmokeTest|TestRunner|UiAutomation|ScanningTestLoader|AndroidRuntime|FATAL EXCEPTION|AssertionError|Instrumentation|EvorezSecureStorage|RNLlama|rnllama|UnsatisfiedLinkError|NoClassDefFoundError|Signal|SIGSEGV|Crash|crash|pm clear|force-stop' "$EVIDENCE/logcat.txt" | tail -300 || true
echo "--- Device logcat tail ---"
tail -60 "$EVIDENCE/logcat.txt" || true

"$ADB" pull \
  /sdcard/Android/data/in.evorez.ai/files/Pictures/evorez-smoke \
  "$EVIDENCE/screenshots" 2>&1 || true

exit "$status"
