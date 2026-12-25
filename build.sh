#!/bin/sh
# Needs (Ubuntu/Debian): openjdk, aapt, apksigner, zipalign, dalvik-exchange, libandroid-23-java
# KEYSTORE / KEYPASS choose the signing key; updates must be signed with the same key.
set -e
cd "$(dirname "$0")"
AJ=${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
KEYSTORE=${KEYSTORE:-polytool.jks}; KEYPASS=${KEYPASS:-polytool}
rm -rf build; mkdir -p build/stub build/app build/apk
[ -f "$KEYSTORE" ] || keytool -genkeypair -keystore "$KEYSTORE" -storepass "$KEYPASS" -alias app -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Polytool" 2>/dev/null
O="-nowarn -encoding UTF-8 -source 8 -target 8 -Xlint:-options -bootclasspath $AJ"
javac $O -d build/stub stubs/android/bluetooth/*.java
javac $O -cp build/stub -d build/app src/gr/polytool/app/*.java
dalvik-exchange --dex --min-sdk-version=26 --output=build/apk/classes.dex build/app
aapt package -f -M AndroidManifest.xml -S res -A assets -I "$AJ" -F build/raw.apk
(cd build/apk && aapt add ../raw.apk classes.dex >/dev/null)
zipalign -f 4 build/raw.apk build/Polytool.apk
apksigner sign --ks "$KEYSTORE" --ks-pass "pass:$KEYPASS" --min-sdk-version 26 build/Polytool.apk
apksigner verify --min-sdk-version 26 --verbose build/Polytool.apk | head -4
