#!/usr/bin/env bash
# Build + sign the APK. Keystore & password live OUTSIDE the repo (~/.secrets).
set -euo pipefail
cd "$(dirname "$0")"
SDK=/opt/android-sdk; BT=$SDK/build-tools/35.0.0; JAR=$SDK/platforms/android-35/android.jar
KS=${KS:-$HOME/.secrets/gharemeen-release-v2.jks}; PASSFILE=${PASSFILE:-$HOME/.secrets/ks.pass}
rm -rf build/gen build/obj build/dex build/compiled_res build/*.apk; mkdir -p build/gen build/obj build/dex build/compiled_res
$BT/aapt2 compile --dir res -o build/compiled_res
$BT/aapt2 link -o build/unsigned.apk -I $JAR --manifest AndroidManifest.xml --java build/gen build/compiled_res/*.flat --min-sdk-version 24 --target-sdk-version 34 --version-code 4 --version-name 1.3.0
javac --release 8 -cp $JAR -d build/obj $(find src build/gen -name '*.java') 2>&1 | grep -v "^warning\|^Note" || true
$BT/d8 --min-api 24 --lib $JAR --output build/dex $(find build/obj -name '*.class')
cp build/unsigned.apk build/with-dex.apk && (cd build/dex && zip -q ../with-dex.apk classes.dex)
$BT/zipalign -f -p 4 build/with-dex.apk build/aligned.apk
export KSPASS="$(tr -d '\n' < "$PASSFILE")"
$BT/apksigner sign --ks "$KS" --ks-key-alias gharemeen --ks-pass env:KSPASS --key-pass env:KSPASS --out gharemeen-portal.apk build/aligned.apk
$BT/apksigner verify --verbose gharemeen-portal.apk | head -8
rm -f gharemeen-portal.apk.idsig
ls -l gharemeen-portal.apk
