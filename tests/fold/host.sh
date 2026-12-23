#!/usr/bin/env bash
# Temporary test-only APK. Run "start" only with the owner's permission.
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
export PATH="$ANDROID_HOME/build-tools/36.0.0:$JAVA_HOME/bin:$PATH"
unset ANDROID_SERIAL
adb="$ANDROID_HOME/platform-tools/adb"
package=local.shero.fold
port=tcp:33217
build=
rollback=false
fail() { echo "$1" >&2; exit 1; }
usb="${2:-fold7}"
case "$usb" in
  fold7) model=SM-F966B; target='USB Fold7' ;;
  s22) [[ -z "${SHERO_FOLD_AVD-}" ]] || fail 'Select only one device.'
       model=SM-S908E; target='USB Galaxy S22 Ultra' ;;
  *) fail 'Unsupported USB target.' ;;
esac
case "${SHERO_FOLD_AVD-}" in
  '') state=.local/fold-host/active ;;
  1) state=.local/fold-host/avd; target='Shero emulator' ;;
  fold) state=.local/fold-host/fold; target='Shero foldable emulator' ;;
  *) fail 'Use SHERO_FOLD_AVD=1 or fold for the dedicated emulators, or unset it for USB.' ;;
esac
# shellcheck disable=SC2329 # Called by the EXIT trap below.
finish() {
  if [[ -n "$build" ]]; then rm -rf -- "$build"; fi
  if $rollback; then
    echo 'Start failed. Cleaning up the temporary host.' >&2
    bash tests/fold/host.sh stop "$usb" || echo "Reconnect the $target and retry host.sh stop $usb." >&2
  fi
}
trap 'finish' EXIT

compile() {
  local jar="$ANDROID_HOME/platforms/android-36/android.jar"
  build=$(mktemp -d .local/fold-host/build.XXXXXXXX)
  stamp="fold-$(openssl rand -hex 16)"
  mkdir "$build/classes"
  javac --release 11 -classpath "$jar" -d "$build/classes" tests/fold/Rehearsal.java
  d8 --min-api 36 --lib "$jar" --output "$build" "$build"/classes/local/shero/fold/*.class
  local manifest=tests/fold/AndroidManifest.xml
  if [[ "${SHERO_USB_MIC-}" == 1 ]]; then
    [[ "${SHERO_MICROPHONE-}" == 1 && "${SHERO_RUNTIME-}" == test && ( "$usb" == fold7 || "$usb" == s22 ) && -z "${SHERO_FOLD_AVD-}" ]] ||
      fail 'Microphone testing is limited to the opt-in local Fold7 or S22 Ultra session.'
    # This WebView cannot open its audio source with RECORD_AUDIO alone.
    # Keep both declarations in the opt-in APK. Android still asks the
    # speaker for recording permission. The host never sets volume or route.
    sed '/<application/i\
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />\
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
' "$manifest" > "$build/AndroidManifest.xml"
    manifest="$build/AndroidManifest.xml"
  fi
  aapt2 link -I "$jar" --manifest "$manifest" -o "$build/app.apk" \
    --version-name "$stamp" --version-code 1
  (cd "$build"; zip -q app.apk classes.dex)
  zipalign 4 "$build/app.apk" "$build/aligned.apk"
  keytool -genkeypair -keystore "$build/temporary.jks" -storepass android -keypass android \
    -alias fold -keyalg RSA -dname CN=SheroFold -validity 2
  apksigner sign --ks "$build/temporary.jks" --ks-pass pass:android \
    --out "$build/test.apk" "$build/aligned.apk"
  apksigner verify "$build/test.apk"
  # Check the compiled APK, including the ordinary build used by other suites.
  local permissions
  permissions=$(aapt2 dump permissions "$build/test.apk")
  for name in RECORD_AUDIO MODIFY_AUDIO_SETTINGS; do
    if [[ "${SHERO_USB_MIC-}" == 1 ]]; then
      [[ "$permissions" == *"android.permission.$name"* ]] || fail "Missing $name in the microphone test APK."
    else
      [[ "$permissions" != *"android.permission.$name"* ]] || fail "Unexpected $name in the ordinary test APK."
    fi
  done
}

phone() { "$adb" -s "$serial" "$@" 2>/dev/null; }
shell() { phone shell "$@" | tr -d '\r'; }
packages() { shell pm list packages -u "$package"; }
mapping() { phone reverse --list | awk -v port="$port" '$2 == port {print $3}'; }
owned() {
  [[ -s "$state/stamp" ]] &&
    shell dumpsys package "$package" | awk -F= '/^[[:space:]]*versionName=/{print $2}' |
      grep -Fx "$(cat "$state/stamp")" >/dev/null
}
unlocked() {
  shell dumpsys window policy | grep -F 'inputRestricted=false' >/dev/null ||
    fail "Unlock the $target before running a test."
}
foreground() {
  # am start -W may finish before WindowManager reports the new focus.
  local attempt
  for ((attempt=0; attempt<25; attempt++)); do
    if shell dumpsys window | grep -F 'mCurrentFocus=' | grep -F " $package/" >/dev/null; then
      return 0
    fi
    sleep 0.2
  done
  fail 'The test host did not gain focus.'
}
launch() {
  shell am start -W -n "$package/.Rehearsal" | grep -F 'Status: ok' >/dev/null ||
    fail 'Could not launch the test activity.'
  foreground
}

mkdir -p .local/fold-host
case "${1:-}" in
  build) compile; echo 'Temporary test APK built and verified offline.'; exit 0 ;;
  start) [[ ! -e "$state" ]] || fail 'Existing rehearsal. Run host.sh stop first.' ;;
  resume|home|restart|capture|stop) [[ -s "$state/device" ]] || fail 'No active rehearsal in this checkout.' ;;
  *) fail 'Usage: bash tests/fold/host.sh {build|start|resume|home|restart|capture|stop}' ;;
esac

# Pin commands to the selected target. Emulator runs never probe USB.
if [[ -n "${SHERO_FOLD_AVD-}" ]]; then
  serial=emulator-5584
  avd=Shero_UAT_API36
  if [[ "$SHERO_FOLD_AVD" == fold ]]; then
    serial=emulator-5586
    avd=Shero_Fold_API36
  fi
  [[ "$(phone emu avd name | head -1 | tr -d '\r')" == "$avd" ]] ||
    fail "Start $avd on $serial."
else
  serial=$("$adb" -d get-serialno 2>/dev/null) || fail "Connect one authorized $target."
  [[ -n "$serial" && "$serial" != unknown && "$serial" != emulator-* &&
     "$(shell getprop ro.product.model)" == "$model" &&
     "$(shell getprop ro.kernel.qemu)" != 1 && "$(shell am get-current-user)" == 0 ]] ||
    fail "Expected an authorized physical $target in the owner profile."
fi
device=$(printf '%s' "$serial" | shasum -a 256 | cut -d' ' -f1)
if [[ "$1" == start ]]; then
  unlocked
  existing=$(packages)
  route=$(mapping)
  [[ "$existing" != *"package:$package"* && -z "$route" ]] ||
    fail 'Package or USB port already in use. Existing resources left alone.'
  compile
  unlocked
  mkdir "$state"
  echo "$device" > "$state/device"
  echo "$stamp" > "$state/stamp"
  rollback=true
  phone install -t --user 0 --no-incremental "$build/test.apk" | grep -Fx Success >/dev/null ||
    fail 'Test APK installation declined or unavailable. Keep device protections enabled.'
  owned || fail 'Could not verify this installation.'
  phone reverse --no-rebind "$port" "$port" || fail 'USB forwarding unavailable.'
  touch "$state/reverse"
  launch
  rollback=false
  echo "Temporary host started on the $target. Run host.sh stop after testing."
  exit 0
fi
[[ "$device" == "$(cat "$state/device")" ]] || fail "Reconnect the original $target."
route=$(mapping)
if [[ "$1" == stop ]]; then
  if [[ -f "$state/reverse" && "$route" == "$port" ]]; then
    phone reverse --remove "$port"
  fi
  existing=$(packages)
  if grep -Fx "package:$package" <<< "$existing" >/dev/null; then
    owned || fail 'The app does not match this rehearsal. Refusing removal.'
    phone uninstall "$package" | grep -Fx Success >/dev/null || fail 'Test app cleanup incomplete.'
  fi
  rm -f "$state"/{device,stamp,reverse}
  rmdir "$state"
  echo "Temporary host removed from the $target."
  exit 0
fi

owned && [[ -f "$state/reverse" && "$route" == "$port" ]] || fail 'Check the test installation and USB port.'
unlocked
if [[ "$1" == resume ]]; then launch; exit 0; fi
foreground
if [[ "$1" == home ]]; then
  shell input keyevent KEYCODE_HOME >/dev/null
  exit 0
fi
if [[ "$1" == restart ]]; then
  # Only the temporary package verified above. Keep app data and the
  # loopback route intact so the next WebView sees any persisted state.
  before=$(shell pidof "$package")
  [[ "$before" =~ ^[0-9]+$ ]] || fail 'Could not identify the test process.'
  shell am force-stop --user 0 "$package" >/dev/null
  launch
  after=$(shell pidof "$package")
  [[ "$after" =~ ^[0-9]+$ && "$before" != "$after" ]] || fail 'The test process did not restart.'
  exit 0
fi

# Never call screencap on a personal phone. The foreground activity exports
# its own WebView to a private file. Fail closed if no fresh image arrives.
shell run-as "$package" rm -f files/view.png >/dev/null
shell am broadcast --receiver-foreground -p "$package" -a "$package.CAPTURE" >/dev/null
for ((i=0; i<20; i++)); do
  if shell run-as "$package" ls files/view.png >/dev/null; then
    phone exec-out run-as "$package" cat files/view.png
    shell run-as "$package" rm -f files/view.png >/dev/null
    exit 0
  fi
  sleep 0.15
done
fail 'Could not capture a focused test WebView.'
