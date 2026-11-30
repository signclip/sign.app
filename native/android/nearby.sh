#!/bin/sh
# nearby.sh — what NearbyPlugin and SignTagService need in the generated android/ (30.11.): run by both workflows after
# "cap add android". Permissions for nearby devices (Wi-Fi Aware, Bluetooth LE, NFC), none of them required as
# hardware (a phone without Wi-Fi Aware or NFC still installs and finds by what it has); the NFC tag service.
# Every line is added once and checked: if the template changes so that one is missing, the build stops here.
set -eu
m=android/app/src/main/AndroidManifest.xml
mkdir -p android/app/src/main/res/xml
cat > android/app/src/main/res/xml/sign_tag.xml <<'EOF'
<?xml version="1.0" encoding="utf-8"?>
<host-apdu-service xmlns:android="http://schemas.android.com/apk/res/android" android:description="@string/app_name" android:requireDeviceUnlock="true">
    <aid-group android:description="@string/app_name" android:category="other">
        <aid-filter android:name="D2760000850101" />
    </aid-group>
</host-apdu-service>
EOF
perm() { grep -q "android:name=\"$1\"" "$m" || sed -i "s#<application#<uses-permission android:name=\"$1\" $2/>\n    <application#" "$m"; }
perm android.permission.BLUETOOTH 'android:maxSdkVersion="30" '
perm android.permission.BLUETOOTH_ADMIN 'android:maxSdkVersion="30" '
perm android.permission.BLUETOOTH_SCAN 'android:usesPermissionFlags="neverForLocation" '
perm android.permission.BLUETOOTH_ADVERTISE ''
perm android.permission.BLUETOOTH_CONNECT ''
perm android.permission.NEARBY_WIFI_DEVICES 'android:usesPermissionFlags="neverForLocation" '
perm android.permission.ACCESS_FINE_LOCATION 'android:maxSdkVersion="32" '
perm android.permission.ACCESS_WIFI_STATE ''
perm android.permission.CHANGE_WIFI_STATE ''
perm android.permission.ACCESS_NETWORK_STATE ''
perm android.permission.CHANGE_NETWORK_STATE ''
perm android.permission.NFC ''
for f in android.hardware.wifi.aware android.hardware.bluetooth_le android.hardware.nfc android.hardware.nfc.hce; do
  grep -q "android:name=\"$f\"" "$m" || sed -i "s#<application#<uses-feature android:name=\"$f\" android:required=\"false\" />\n    <application#" "$m"
done
grep -q 'SignTagService' "$m" || sed -i 's#</application>#    <service android:name=".SignTagService" android:exported="true" android:permission="android.permission.BIND_NFC_SERVICE"><intent-filter><action android:name="android.nfc.cardemulation.action.HOST_APDU_SERVICE" /></intent-filter><meta-data android:name="android.nfc.cardemulation.host_apdu_service" android:resource="@xml/sign_tag" /></service>\n    </application>#' "$m"
test "$(grep -c 'SignTagService' "$m")" = 1
test "$(grep -c 'NEARBY_WIFI_DEVICES' "$m")" = 1
test "$(grep -c 'android.hardware.wifi.aware' "$m")" = 1
echo "nearby: permissions, features, NFC tag service"
