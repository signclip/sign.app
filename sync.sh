#!/bin/sh
# sync.sh [folder of signclip/sign] — copy the whole app into web/. Run from this folder, then commit.
# The code is written in signclip/sign; this repo only publishes it (GitHub Pages) and builds the APK, the iPhone app and the Mac app.
# Only what is committed there is copied: web/VERSION names it. sign.lite's sync.sh works the same way and leaves parts out.
set -e
SRC="${1:-../sign}"
if [ -n "$(git -C "$SRC" status --porcelain)" ]; then echo "$SRC holds changes that are not committed"; exit 1; fi
APP="$(ls -d "$SRC"/app*/ | head -1)"
rm -rf web && mkdir web
cp -R "$APP"/index.html "$APP"/confirm.html "$APP"/manifest.json "$APP"/sw.js "$APP"/project.json web/
for d in 0-i18n 1-model 2-storage 3-index 4-save 5-take 6-compute 7-similar 8-join 9-ui icons; do cp -R "$APP/$d" web/; done
# 6-compute (27.11.): landmarks and mask on the phone after a take; its engine and model come from native/libs.sh into web/lib/
# the base map under Similar's spots (26.11.): only the tiles and their list, not the script that makes them
mkdir web/basemap && cp "$APP"/basemap/*.json web/basemap/
git -C "$SRC" log -1 --format='%H %cs' > web/VERSION
echo "web/ from $(cat web/VERSION)"
