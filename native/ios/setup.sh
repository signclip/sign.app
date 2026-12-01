#!/bin/sh
# The iOS app beside the Android one (30.11.): run after "npx cap add ios && npx cap sync ios", from the repo root.
# What iOS asks of every app that uses camera, microphone, place and photos: a sentence each, shown when it asks.
# The app's own link org.signclip.signapp:// (back from the browser, as on Android). The icon (1024 px, no alpha).
set -e
P=ios/App/App/Info.plist
put() { /usr/libexec/PlistBuddy -c "Delete :$1" "$P" 2>/dev/null || true; /usr/libexec/PlistBuddy -c "Add :$1 string $2" "$P"; }
put NSCameraUsageDescription "Sign nimmt Takes mit der Kamera auf."
put NSMicrophoneUsageDescription "Sign nimmt den Ton zum Take auf."
put NSLocationWhenInUseUsageDescription "Sign merkt sich grob, wo ein Take entstand (eine Zelle von etwa 250 km²)."
put NSPhotoLibraryAddUsageDescription "Sign legt Takes auf Wunsch in deine Fotos."
put NSBluetoothAlwaysUsageDescription "Sign findet andere mit Sign in der Nähe, auch ohne Netz."
put NFCReaderUsageDescription "Sign liest die nearcard eines Android, das du an dein iPhone hältst, und verbindet euch."
put NSLocalNetworkUsageDescription "Sign findet andere mit Sign im selben WLAN und verbindet sich direkt mit ihnen, ohne Internet."
/usr/libexec/PlistBuddy -c "Delete :NSBonjourServices" "$P" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :NSBonjourServices array" -c "Add :NSBonjourServices:0 string _sign._tcp" "$P"
# Wi-Fi Aware (iOS 26): the service this app may publish – towards an Android phone with no shared network (NearbyPlugin.swift)
/usr/libexec/PlistBuddy -c "Delete :WiFiAwareServices" "$P" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :WiFiAwareServices dict" -c "Add :WiFiAwareServices:_sign._tcp dict" -c "Add :WiFiAwareServices:_sign._tcp:Publishable dict" "$P"
/usr/libexec/PlistBuddy -c "Delete :CFBundleURLTypes" "$P" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :CFBundleURLTypes array" -c "Add :CFBundleURLTypes:0 dict" -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes array" -c "Add :CFBundleURLTypes:0:CFBundleURLSchemes:0 string org.signclip.signapp" "$P"
put CFBundleShortVersionString "1.${RUN:-0}"; put CFBundleVersion "${RUN:-0}"
I=ios/App/App/Assets.xcassets/AppIcon.appiconset
cp native/ios/AppIcon-1024.png "$I/AppIcon-512@2x.png"
grep -c "NSCameraUsageDescription\|org.signclip.signapp" "$P"
test "$(grep -c "_sign._tcp" "$P")" = 2
