#!/usr/bin/env bash
# Run the real Android instrumentation suite in host-controlled phases.
# Data clearing is restricted to the disposable x86_64 CI emulator.
# Every consequential command below records its status explicitly. Do not
# let an inherited errexit skip XML/logcat collection after a failed phase.
set +e
set -uo pipefail

if ! cd "$(dirname "$0")/.."; then
  echo "::error::Could not enter the Android project directory"
  exit 1
fi

# Match the emulator workflow's single generic native variant. The ARM64
# delivery job intentionally builds a different variant list.
export ORG_GRADLE_PROJECT_rnllamaVariants=rnllama

PACKAGE=in.evorez.ai
EVIDENCE=app/build/outputs/androidTest-results/device
RESULTS=app/build/outputs/androidTest-results/connected
ADB_BIN="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}/platform-tools/adb"

if [ ! -x "$ADB_BIN" ]; then
  echo "::error::Android adb was not found at $ADB_BIN"
  exit 1
fi
if ! rm -rf "$EVIDENCE"; then
  echo "::error::Could not reset the device evidence directory"
  exit 1
fi
if ! mkdir -p "$EVIDENCE"; then
  echo "::error::Could not create the device evidence directory"
  exit 1
fi

DEVICE_ROWS=$("$ADB_BIN" devices)
devices_status=$?
if ! printf '%s\n' "$DEVICE_ROWS" > "$EVIDENCE/adb-devices.txt"; then
  echo "::error::Could not record adb device state"
  exit 1
fi
cat "$EVIDENCE/adb-devices.txt"
if [ "$devices_status" -ne 0 ]; then
  echo "::error::adb devices failed"
  exit "$devices_status"
fi
DEVICE_COUNT=$(printf '%s\n' "$DEVICE_ROWS" | awk 'NR > 1 && NF {count++} END {print count+0}')
if [ "$DEVICE_COUNT" -ne 1 ]; then
  echo "::error::Expected exactly one attached device, found $DEVICE_COUNT"
  exit 1
fi
DEVICE_ROW=$(printf '%s\n' "$DEVICE_ROWS" | awk 'NR > 1 && NF {print; exit}')
DEVICE=$(printf '%s\n' "$DEVICE_ROW" | awk '{print $1}')
DEVICE_STATE=$(printf '%s\n' "$DEVICE_ROW" | awk '{print $2}')
if [ "$DEVICE_STATE" != device ]; then
  echo "::error::Attached device $DEVICE is $DEVICE_STATE, not ready"
  exit 1
fi
ADB=("$ADB_BIN" -s "$DEVICE")

# Never clear a physical device or an unknown target. The emulator runner's
# x86_64 image identifies itself through ro.kernel.qemu and the CPU ABI.
KERNEL_QEMU=$("${ADB[@]}" shell getprop ro.kernel.qemu)
qemu_status=$?
ABI=$("${ADB[@]}" shell getprop ro.product.cpu.abi)
abi_status=$?
KERNEL_QEMU=${KERNEL_QEMU//$'\r'/}
ABI=${ABI//$'\r'/}
if ! printf 'device=%s ro.kernel.qemu=%s abi=%s\n' \
  "$DEVICE" "$KERNEL_QEMU" "$ABI" > "$EVIDENCE/emulator-safety.txt"; then
  echo "::error::Could not record emulator safety state"
  exit 1
fi
cat "$EVIDENCE/emulator-safety.txt"
if [ "$qemu_status" -ne 0 ] || [ "$abi_status" -ne 0 ] || \
    [ "$KERNEL_QEMU" != 1 ] || [ "$ABI" != x86_64 ]; then
  echo "::error::Refusing to clear data: target is not the disposable x86_64 emulator"
  exit 1
fi

# Install both APKs before clearing the target app's data. This also ensures
# the following connected-test invocations have the exact CI-built binaries.
echo '--- Install app and instrumentation APKs on the disposable emulator ---'
./gradlew :app:installDebug :app:installDebugAndroidTest \
  -PEVOREZ_STANDALONE_DEBUG=true \
  -PreactNativeArchitectures=x86_64 \
  -PEVOREZ_EMULATOR_ABI=x86_64 \
  --no-daemon --stacktrace 2>&1 | tee "$EVIDENCE/install.log"
install_status=${PIPESTATUS[0]}
if [ "$install_status" -ne 0 ]; then
  echo "::error title=Android test APK installation failed::see app/build/outputs/androidTest-results/device/install.log"
  exit "$install_status"
fi

# Select the app APK explicitly. The androidTest APK is a separate artifact
# and intentionally does not contain the application's JS bundle.
APP_APK=$(find app/build/outputs/apk/debug -maxdepth 1 -type f -name 'app-debug.apk' -print -quit)
if [ -z "$APP_APK" ]; then
  echo "::error::Could not locate app-debug.apk for bundle verification"
  exit 1
fi
if ! printf 'APK=%s\n' "$APP_APK" > "$EVIDENCE/apk-bundle-check.txt"; then
  echo "::error::Could not record the emulator APK path"
  exit 1
fi
if ! unzip -l "$APP_APK" > "$EVIDENCE/apk-contents.txt"; then
  echo "::error::Could not inspect the emulator app APK"
  exit 1
fi
if ! grep -q 'assets/index.android.bundle' "$EVIDENCE/apk-contents.txt"; then
  echo "::error::Emulator app APK is missing its embedded JavaScript bundle; Metro would be required"
  exit 1
fi
echo "OK  emulator app APK embeds its JavaScript bundle"

force_stop_app() {
  local label=$1
  local log="$EVIDENCE/force-stop-$label.log"
  local ps_log="$EVIDENCE/ps-$label.txt"
  local command_status
  local ps_status
  local attempt
  "${ADB[@]}" shell am force-stop "$PACKAGE" > "$log" 2>&1
  command_status=$?
  cat "$log"
  if [ "$command_status" -ne 0 ]; then
    return "$command_status"
  fi

  for attempt in {1..15}; do
    "${ADB[@]}" shell ps -A -o PID,NAME > "$ps_log" 2>&1
    ps_status=$?
    if [ "$ps_status" -ne 0 ]; then
      cat "$ps_log"
      return "$ps_status"
    fi
    if awk -v package="$PACKAGE" '$2 == package {found=1} END {exit found ? 0 : 1}' "$ps_log"; then
      sleep 1
    else
      return 0
    fi
  done
  echo "::error::App process $PACKAGE is still running after force-stop ($label)"
  return 1
}

# This is the only pm clear in the device test path. It runs after installation
# and before instrumentation, and only after the emulator safety check above.
force_stop_app initial
initial_stop_status=$?
if [ "$initial_stop_status" -ne 0 ]; then
  exit "$initial_stop_status"
fi
"${ADB[@]}" shell pm clear "$PACKAGE" > "$EVIDENCE/pm-clear.log" 2>&1
clear_status=$?
cat "$EVIDENCE/pm-clear.log"
if [ "$clear_status" -ne 0 ]; then
  echo "::error::Host pm clear failed on the disposable emulator"
  exit "$clear_status"
fi
if ! grep -q 'Success' "$EVIDENCE/pm-clear.log"; then
  echo "::error::Host pm clear did not confirm Success"
  exit 1
fi

run_phase() {
  local phase=$1
  local class_name=$2
  local phase_dir="$EVIDENCE/phase-$phase"
  local gradle_status
  local copy_status
  local logcat_status
  local screenshot_status
  if ! mkdir -p "$phase_dir"; then
    echo "::error::Could not create the evidence directory for $phase"
    return 1
  fi
  if ! rm -rf "$RESULTS"; then
    echo "::error::Could not reset Gradle test results for $phase"
    return 1
  fi

  echo "--- Instrumentation phase $phase: $class_name ---"
  # AGP otherwise uninstalls the app and its data after each invocation.
  # Retain them so the host-controlled restore and keystore phases test the
  # same installation and persisted state.
  ./gradlew :app:connectedDebugAndroidTest \
    -Pandroid.injected.androidTest.leaveApksInstalledAfterRun=true \
    -PEVOREZ_STANDALONE_DEBUG=true \
    -PreactNativeArchitectures=x86_64 \
    -PEVOREZ_EMULATOR_ABI=x86_64 \
    -Pandroid.testInstrumentationRunnerArguments.class="$class_name" \
    --no-daemon --stacktrace 2>&1 | tee "$phase_dir/gradle.log"
  gradle_status=${PIPESTATUS[0]}

  local validation_status=0
  if [ -d "$RESULTS" ]; then
    cp -R "$RESULTS/." "$phase_dir/"
    copy_status=$?
    if [ "$copy_status" -ne 0 ]; then
      echo "::error::Could not copy instrumentation XML for $phase"
      validation_status=1
    fi
  fi

  "${ADB[@]}" logcat -d > "$phase_dir/logcat.txt" 2>&1
  logcat_status=$?
  "${ADB[@]}" pull \
    "/sdcard/Android/data/$PACKAGE/files/Pictures/evorez-smoke" \
    "$phase_dir/screenshots" > "$phase_dir/screenshot-pull.log" 2>&1
  screenshot_status=$?
  if [ "$screenshot_status" -ne 0 ]; then
    cat "$phase_dir/screenshot-pull.log"
  fi

  if ! grep -R -q --include='TEST-*.xml' "classname=\"$class_name\"" "$phase_dir"; then
    echo "::error::No XML result for expected instrumentation class $class_name"
    validation_status=1
  fi
  local test_count
  test_count=$(grep -R -h --include='TEST-*.xml' '<testcase ' "$phase_dir" 2>/dev/null | wc -l)
  if [ "$test_count" -ne 1 ]; then
    echo "::error::Expected exactly one testcase in phase $phase, found $test_count"
    validation_status=1
  fi

  # Preserve the original Gradle failure code whenever one exists.
  if [ "$gradle_status" -ne 0 ]; then
    return "$gradle_status"
  fi
  if [ "$validation_status" -ne 0 ]; then
    return "$validation_status"
  fi
  if [ "$screenshot_status" -ne 0 ]; then
    return "$screenshot_status"
  fi
  if [ "$logcat_status" -ne 0 ]; then
    return "$logcat_status"
  fi
  return 0
}

status=0
run_phase setup in.evorez.ai.EvorezDeviceSmokeTest
phase_status=$?
if [ "$phase_status" -ne 0 ]; then
  status=$phase_status
fi

# The host, not instrumentation, kills the app between persistence phases.
if [ "$status" -eq 0 ]; then
  force_stop_app before-restore
  phase_status=$?
  if [ "$phase_status" -ne 0 ]; then
    status=$phase_status
  fi
fi
if [ "$status" -eq 0 ]; then
  run_phase restore in.evorez.ai.EvorezRestorePhaseTest
  phase_status=$?
  if [ "$phase_status" -ne 0 ]; then
    status=$phase_status
  fi
fi

if [ "$status" -eq 0 ]; then
  force_stop_app before-keystore
  phase_status=$?
  if [ "$phase_status" -ne 0 ]; then
    status=$phase_status
  fi
fi
if [ "$status" -eq 0 ]; then
  run_phase keystore in.evorez.ai.EvorezKeystorePhaseTest
  phase_status=$?
  if [ "$phase_status" -ne 0 ]; then
    status=$phase_status
  fi
fi

# Keep a convenient aggregate screenshot directory in addition to the
# per-phase copies, so a same-named final screenshot cannot erase evidence.
"${ADB[@]}" pull \
  "/sdcard/Android/data/$PACKAGE/files/Pictures/evorez-smoke" \
  "$EVIDENCE/screenshots" > "$EVIDENCE/screenshot-pull.log" 2>&1
aggregate_screenshot_status=$?
if [ "$aggregate_screenshot_status" -ne 0 ]; then
  cat "$EVIDENCE/screenshot-pull.log"
  if [ "$status" -eq 0 ]; then
    status=$aggregate_screenshot_status
  fi
fi

for phase_dir in "$EVIDENCE"/phase-*; do
  if [ -d "$phase_dir" ]; then
    echo "--- Instrumentation XML ($phase_dir) ---"
    find "$phase_dir" -type f -name 'TEST-*.xml' -print | sort | while read -r result; do
      echo "--- $result ---"
      cat "$result"
    done
    if [ -f "$phase_dir/logcat.txt" ]; then
      echo "--- Device logcat diagnostics ($phase_dir) ---"
      grep -nE 'in\.evorez\.ai|Evorez|TestRunner|UiAutomation|UiDevice|ScanningTestLoader|AndroidRuntime|FATAL EXCEPTION|AssertionError|Instrumentation|SecureStorage|RNLlama|rnllama|UnsatisfiedLinkError|NoClassDefFoundError|Signal|SIGSEGV|Crash|crash|pm clear|force-stop|Taking screenshot|Failed to take screenshot|Failed to save screenshot|FileNotFoundException|EACCES|Permission denied' \
        "$phase_dir/logcat.txt" > "$phase_dir/diagnostics.txt"
      diagnostics_status=$?
      if [ "$diagnostics_status" -gt 1 ]; then
        echo "::error::Could not filter device logcat for $phase_dir"
      fi
      tail -300 "$phase_dir/diagnostics.txt"
      echo "--- Device logcat tail ($phase_dir) ---"
      tail -60 "$phase_dir/logcat.txt"
    fi
  fi
done

exit "$status"
