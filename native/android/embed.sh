#!/bin/sh
# embed.sh — what EmbedPlugin needs in the generated android/ (01.12.): run by both workflows after "cap add android".
# LiteRT-LM's Android library, pinned (0.19.1, 05.11.2026; 0.20.0 is built for Java 25, which the Android tools of Capacitor 7 cannot read),
# and the two system libraries its GPU path opens – neither required, so a phone without OpenCL installs and
# computes on its CPU. The model is not in the APK (EmbedPlugin.java fetches it once).
# Every line is added once and checked: if the template changes so that one is missing, the build stops here.
set -eu
m=android/app/src/main/AndroidManifest.xml
g=android/app/build.gradle
lib() { grep -q "android:name=\"$1\"" "$m" || sed -i "s#</application>#    <uses-native-library android:name=\"$1\" android:required=\"false\" />\n    </application>#" "$m"; } # inside <application>, its last lines
# LiteRT-LM declares minSdk 24 (Android 7.0, 2016): the app's 23 (Android 6.0) is raised – phones that run the native
# Whisper (armv8.2-a, about 2018) all have Android 8 or newer.
v=android/variables.gradle
sed -i -E 's/minSdkVersion = 2[0-3]\b/minSdkVersion = 24/' "$v"
grep -qE 'minSdkVersion = (2[4-9]|[3-9][0-9])' "$v" || { echo "embed.sh: minSdkVersion not ≥ 24 in $v"; exit 1; }
lib libOpenCL.so
lib libvndksupport.so
grep -q 'litertlm-android' "$g" || printf '\ndependencies {\n    implementation "com.google.ai.edge.litertlm:litertlm-android:0.19.1"\n}\n' >> "$g"
for x in 'uses-native-library android:name="libOpenCL.so"' 'uses-native-library android:name="libvndksupport.so"'; do grep -q "$x" "$m" || { echo "embed.sh: $x missing in $m"; exit 1; }; done
grep -q 'litertlm-android:0.19.1' "$g" || { echo "embed.sh: litertlm missing in $g"; exit 1; }
echo "embed.sh: LiteRT-LM 0.19.1, OpenCL and vndksupport (not required), $(grep -o "minSdkVersion = [0-9]*" "$v")"
