#!/bin/sh
# embed.sh — what EmbedPlugin needs in the generated android/ (01.12.): run by both workflows after "cap add android".
# LiteRT-LM's Android library, pinned (0.20.0, 23.11.2026: the first release with EmbeddingEngine and outputSize),
# and the two system libraries its GPU path opens – neither required, so a phone without OpenCL installs and
# computes on its CPU. The model is not in the APK (EmbedPlugin.java fetches it once).
# Every line is added once and checked: if the template changes so that one is missing, the build stops here.
set -eu
m=android/app/src/main/AndroidManifest.xml
g=android/app/build.gradle
lib() { grep -q "android:name=\"$1\"" "$m" || sed -i "s#</application>#    <uses-native-library android:name=\"$1\" android:required=\"false\" />\n    </application>#" "$m"; } # inside <application>, its last lines
lib libOpenCL.so
lib libvndksupport.so
grep -q 'litertlm-android' "$g" || printf '\ndependencies {\n    implementation "com.google.ai.edge.litertlm:litertlm-android:0.20.0"\n}\n' >> "$g"
for x in 'uses-native-library android:name="libOpenCL.so"' 'uses-native-library android:name="libvndksupport.so"'; do grep -q "$x" "$m" || { echo "embed.sh: $x missing in $m"; exit 1; }; done
grep -q 'litertlm-android:0.20.0' "$g" || { echo "embed.sh: litertlm missing in $g"; exit 1; }
echo "embed.sh: LiteRT-LM 0.20.0, OpenCL and vndksupport (not required)"
