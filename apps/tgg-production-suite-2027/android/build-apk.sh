#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(cd .. && pwd)"
SDK="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [[ -z "$SDK" ]]; then echo "Install the free Android SDK and set ANDROID_HOME."; exit 2; fi
API="${ANDROID_API:-35}"
BT="${BUILD_TOOLS:-$SDK/build-tools/35.0.0}"
JAR="$SDK/platforms/android-$API/android.jar"
OUT="${1:-$ROOT/artifacts}"
mkdir -p "$OUT" build
[[ -f "$JAR" && -x "$BT/aapt2" && -x "$BT/d8" && -x "$BT/apksigner" ]] || { echo "Missing Android API $API / build-tools 35.0.0."; exit 2; }
KEYSTORE="${TGG_DEBUG_KEYSTORE:-$PWD/build/debug.keystore}"
if [[ ! -f "$KEYSTORE" ]]; then
 keytool -genkeypair -dname "CN=TGG Development,O=Tru Go Getta,C=US" -keystore "$KEYSTORE" -storepass android -alias androiddebugkey -keypass android -keyalg RSA -keysize 2048 -validity 3650
fi
rm -rf build/classes build/dex
mkdir -p build/classes build/dex
javac --release 8 -cp "$JAR" -d build/classes src/com/tgg/platform/MainActivity.java
(cd build/classes && jar cf ../classes.jar .)
"$BT/d8" --min-api 26 --lib "$JAR" --output build/dex build/classes.jar
for MODE in studio cctv piano fx; do
 D="$PWD/build/$MODE"
 rm -rf "$D"; mkdir -p "$D/assets" "$D/res/drawable"
 if [[ "$MODE" == "studio" ]]; then
   PKG=com.tgg.soundstudio; LABEL="TGG Sound Studio"; FILE="TGG-Sound-Studio-2027-debug.apk"; cp "$ROOT/index.html" "$D/assets/index.html"; CAMERA=""; MIC='<uses-permission android:name="android.permission.RECORD_AUDIO"/><uses-feature android:name="android.hardware.microphone" android:required="false"/>'
 elif [[ "$MODE" == "cctv" ]]; then
   PKG=com.tgg.cctv; LABEL="TGG CCTV"; FILE="TGG-CCTV-2027-debug.apk"; cp "$ROOT/cctv.html" "$D/assets/cctv.html"; CAMERA='<uses-permission android:name="android.permission.CAMERA"/><uses-feature android:name="android.hardware.camera" android:required="false"/>'; MIC='<uses-permission android:name="android.permission.RECORD_AUDIO"/><uses-feature android:name="android.hardware.microphone" android:required="false"/>'
 elif [[ "$MODE" == "piano" ]]; then
   PKG=com.tgg.piano; LABEL="TGG Piano"; FILE="TGG-Piano-2027-debug.apk"; cp "$ROOT/piano.html" "$D/assets/piano.html"; CAMERA=""; MIC=""
 else
   PKG=com.tgg.fxlab; LABEL="TGG FX Lab"; FILE="TGG-FX-Lab-2027-debug.apk"; cp "$ROOT/fx.html" "$D/assets/fx.html"; CAMERA=""; MIC=""
 fi
 cat > "$D/AndroidManifest.xml" <<MANIFEST
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="$PKG" android:versionCode="2" android:versionName="0.2.0">
 <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="35"/>
 $MIC
 $CAMERA
 <application android:label="$LABEL" android:allowBackup="false" android:usesCleartextTraffic="false" android:theme="@android:style/Theme.Material.NoActionBar" android:icon="@drawable/tgg_icon">
  <activity android:name="com.tgg.platform.MainActivity" android:exported="true" android:configChanges="orientation|screenSize|keyboardHidden">
   <intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter>
  </activity>
 </application>
</manifest>
MANIFEST
 cat > "$D/res/drawable/tgg_icon.xml" <<'ICON'
<vector xmlns:android="http://schemas.android.com/apk/res/android" android:width="48dp" android:height="48dp" android:viewportWidth="48" android:viewportHeight="48">
 <path android:fillColor="#101217" android:pathData="M0,0h48v48h-48z"/>
 <path android:fillColor="#EAB655" android:pathData="M7,9h34v8h-13v22h-8v-22h-13z"/>
 <path android:fillColor="#A5732D" android:pathData="M7,19h8v20h-8zM33,19h8v20h-8z"/>
</vector>
ICON
 "$BT/aapt2" compile --dir "$D/res" -o "$D/res.zip"
 "$BT/aapt2" link -o "$D/base.apk" -I "$JAR" --manifest "$D/AndroidManifest.xml" -A "$D/assets" "$D/res.zip"
 cp "$D/base.apk" "$D/unsigned.apk"
 (cd build/dex && zip -q "$D/unsigned.apk" classes.dex)
 "$BT/zipalign" -f 4 "$D/unsigned.apk" "$D/aligned.apk"
 "$BT/apksigner" sign --ks "$KEYSTORE" --ks-key-alias androiddebugkey --ks-pass pass:android --key-pass pass:android --out "$OUT/$FILE" "$D/aligned.apk"
 "$BT/apksigner" verify --verbose "$OUT/$FILE"
 "$BT/zipalign" -c 4 "$OUT/$FILE"
 "$BT/aapt" dump badging "$OUT/$FILE" | sed -n '1,15p'
done
