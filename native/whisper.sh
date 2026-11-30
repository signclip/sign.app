#!/bin/sh
# whisper.sh <target folder> — whisper.cpp for the APK's native Whisper (30.11., user: „Whisper als natives Plugin“).
# Takes the source of one tagged version from GitHub and checks that the tag names exactly the commit written here:
# a moved tag stops the build. Then puts native/android/whisper (CMakeLists.txt, sign_whisper.c) beside it.
#   <target>/whisper.cpp/   the source (≈ 30 MB, built for arm64-v8a by the Android build, android.yml)
# A new version = a new tag and its commit here (git ls-remote https://github.com/ggml-org/whisper.cpp <tag>).
set -eu
TAG=v1.9.6
COMMIT=96ec4d9823e9d0211944172da35f9f29134af990
out=$1
mkdir -p "$out"
rm -rf "$out/whisper.cpp"
git -c advice.detachedHead=false clone -q --depth 1 --branch "$TAG" https://github.com/ggml-org/whisper.cpp "$out/whisper.cpp"
got=$(git -C "$out/whisper.cpp" rev-parse HEAD)
if [ "$got" != "$COMMIT" ]; then echo "whisper: $TAG is commit $got, not $COMMIT"; exit 1; fi
rm -rf "$out/whisper.cpp/.git" "$out/whisper.cpp/examples" "$out/whisper.cpp/bindings" "$out/whisper.cpp/models" "$out/whisper.cpp/samples"
cp "$(dirname "$0")/android/whisper/CMakeLists.txt" "$(dirname "$0")/android/whisper/sign_whisper.c" "$out/"
echo "whisper: $TAG ($COMMIT) → $out"
