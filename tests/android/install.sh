#!/usr/bin/env bash
set -euo pipefail
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/build-tools/36.0.0:$JAVA_HOME/bin:$PATH"
export ANDROID_SERIAL="${ANDROID_SERIAL:-emulator-5584}"
[[ "$ANDROID_SERIAL" == emulator-* && "$(adb emu avd name | head -1 | tr -d '\r')" == Shero_UAT_API36 ]] || {
  echo "Start the dedicated Shero_UAT_API36 emulator first." >&2; exit 1
}
build=.local/uat-android
jar="$ANDROID_HOME/platforms/android-36/android.jar"
mkdir -p "$build/classes" "$HOME/.android"
key="$HOME/.android/shero-uat-debug.jks"
if [[ ! -f "$key" ]]; then
  keytool -genkeypair -keystore "$key" -storepass android -keypass android -alias uat -keyalg RSA -dname CN=SheroUAT -validity 3650
fi
javac --release 11 -classpath "$jar" -d "$build/classes" tests/android/Rehearsal.java
d8 --min-api 29 --lib "$jar" --output "$build" "$build"/classes/local/shero/uat/*.class
aapt2 link -I "$jar" --manifest tests/android/AndroidManifest.xml -o "$build/app.apk"
(cd "$build"; zip -q app.apk classes.dex)
zipalign -f 4 "$build/app.apk" "$build/aligned.apk"
apksigner sign --ks "$key" --ks-pass pass:android --out "$build/uat.apk" "$build/aligned.apk"
adb install -r "$build/uat.apk"
