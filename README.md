# sign.app

Veröffentlicht die Sign-App: **Web-App** über GitHub Pages, **Android-App** (APK) und **iOS-App** (iPhone, iPad) über Capacitor.
Der Code entsteht in [signclip/sign](https://github.com/signclip/sign) in dessen App-Ordner; hier liegt nur eine Kopie in `web/` (Stand in `web/VERSION`), vollständig. Einen Teil davon, allein als Webseite, veröffentlicht [sign.lite](https://github.com/signclip/sign.lite).

| Was | Wie |
| --- | --- |
| Kopie aktualisieren | `sh sync.sh ../sign`, dann committen |
| Web-App | jeder Push auf `main` → GitHub Pages, Adresse `https://signclip.github.io/sign.app/` (einmalig: Settings → Pages → Source: GitHub Actions) |
| Android-APK | jeder Push auf `main` → Actions → der neueste Lauf `android` → Review deployments → release → approve → nach ≈ 3 min Release „apk“ → `sign.apk` |
| iOS | jeder Push auf `main` → Lauf `ios` auf macOS, **unsigniert** (kein Apple-Konto): Release `ios` mit `sign-ios.ipa` (für AltStore/SideStore mit eigener Apple-ID, 7 Tage) und `sign-ios-simulator.zip`; Anpassungen in `native/ios/setup.sh`. TestFlight braucht das Apple Developer Program (signclip/sign `md/INFRASTRUCTURE.md` „Ausrollen“) |
| Bau-Art und Schlüssel | Standard: Debug-Bau mit Secret `DEBUG_KEYSTORE`. Variable `APK_BUILD` = `release` → Release-Bau (nicht debugbar). Secrets `RELEASE_KEYSTORE` (Base64), `RELEASE_STORE_PASSWORD`, `RELEASE_KEY_PASSWORD` → eigener Schlüssel; neuer Schlüssel = neue App, installiert sich nicht über die alte |
| Bibliotheken | Whisper, SQLite, h3 und MediaPipe holt jeder Bau aus der npm-Registry, prüft sie gegen ihre SHA-512 und legt sie nach `web/lib/` (`native/libs.sh`, ≈ 39 MB, nicht im Repo). Kein Gerät lädt Code von einem anderen Server. Für den Server, der für atlas rechnet: `sh native/libs.sh /opt/sign/app/lib server` legt zusätzlich LiteRT-LM dazu (≈ 117 MB, nie in Web-App oder APK) |
| Modell für landmarks | `holistic_landmarker.task` (≈ 14 MB, von Google) kommt erst mit, wenn seine SHA-512 in `native/models.txt` steht. Der Lauf nennt die Zeile zum Eintragen (Actions → Lauf → Hinweise) |
| Whisper in der APK | whisper.cpp `v1.9.6`, geprüft gegen seinen Commit (`native/whisper.sh`), gebaut als `libsignwhisper.so` nur für arm64 (≈ +4 MB APK, ≈ +4 min Bau). Das Modell `ggml-small-q8_0.bin` (≈ 260 MB, SHA-256 in `native/android/WhisperPlugin.java`) holt die App einmal selbst; ohne passenden Prozessor bleibt Whisper in der WebView |
| EmbeddingGemma 2 in der APK | LiteRT-LM `0.19.1` von Google Maven (`native/android/embed.sh`), Plugin `native/android/EmbedPlugin.java` (01.12.). Das Modell `embeddinggemma-2-740m.litertlm` (≈ 485 MB) holt die App einmal von Hugging Face; seine SHA-256 steht danach in `sign-debug.txt` und wird einmal in `EmbedPlugin.java` eingetragen. GPU über OpenCL, sonst CPU. JS-Seite: `signclip/sign` `app/6-compute/embed-native.js`. |
| Ordner am Handy | iOS: `native/ios/folders` (06.12., Dokument-Wähler, Lesezeichen je Ordner; dieselben Aufrufe) · Android: `native/android/FoldersPlugin.java` (05.12.): Androids Ordnerzugriff – ein Stick, ein Laufwerk an USB-C, eine Karte als sharing point (LocalStorage), dazu was im selben Netzwerk einen Speicher ankündigt (DNS-SD). Die Einwilligung ist der Ordner-Wähler des Systems, einmal je Ordner. Nur gebaut, an keinem Handy gelaufen |
| Mac | `.github/workflows/mac.yml` (06.12.): dieselbe iOS-App als Mac-App (Mac Catalyst), ad hoc signiert, Release „mac“ → `sign-mac.zip`; erstes Öffnen per Rechtsklick → Öffnen. Laufwerke unter /Volumes melden sich selbst (`native/ios/folders`). Hotspot-Beitritt über networksetup; NFC antwortet „nicht da“ (kein Leser im Mac), Wi-Fi Aware schaltet sich ein, sobald macOS es kann; ohne Filesystem-Plugin. Nur gebaut, an keinem Mac gelaufen |
| Vor `main` | jeder Push auf einen Branch baut beide Arten mit einem Schlüssel nur für diesen Lauf (`check`) |

App-Icon: `native/icon.py` zeichnet es einmal (Web-Größen nach signclip/sign `app/icons/`, Android nach `native/android/res`); die APK übernimmt `native/android/res` bei jedem Bau.

Keine Zugangsdaten in diesem Repo: Passwörter und Schlüssel liegen nur im Schlüsselbund des Geräts.
