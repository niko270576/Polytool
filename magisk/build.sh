#!/bin/sh
# Makes Polytool-Magisk.zip from an APK (default: ../build/Polytool.apk from ../build.sh).
set -e
cd "$(dirname "$0")"
APK=${1:-../build/Polytool.apk}
[ -f "$APK" ] || { echo "Build the APK first (../build.sh) or give its path"; exit 1; }
rm -rf out; mkdir -p out; cp -r module out/m
rm -f out/m/system/app/Polytool/.keep; cp "$APK" out/m/system/app/Polytool/Polytool.apk
(cd out/m && zip -qr9 ../Polytool-Magisk.zip .)
echo "Done: magisk/out/Polytool-Magisk.zip"
