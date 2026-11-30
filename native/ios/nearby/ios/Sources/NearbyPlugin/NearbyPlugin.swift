// NearbyPlugin.swift — Sign devices nearby, found over Bluetooth LE on iPhone and iPad (30.11.; the web part is
// app/9-ui/near.js in signclip/sign, the Android side native/android/NearbyPlugin.java).
//
// Advertises the service SERVICE (the same UUID as Android) with its tag in its local name ("S:" + 16 hex – iOS lets an
// app put no service data into its advertisement) and scans for it: Android puts the tag into service data, an iPhone
// into the name. Found = event "found" { id: "ble:<tag>", tag, via: "ble", rssi }. Bluetooth carries no data here.
// Not here yet: Wi-Fi Aware (iOS 26) – it needs Apple's pairing screen (DeviceDiscoveryUI) once per pair and Android 16's
// pairing to work with Android; NFC as a tag (Apple allows it only for payments, keys, tickets). An iPhone reads an
// Android's tag by itself (a notice to tap, the link opens the web app).
// start({ tag }) · stop() · state() · events: found · problem { what }
// Limits: in the background iOS advertises without the name and scans only now and then: finding works while Sign is open.
import Foundation
import Capacitor
import CoreBluetooth

@objc(NearbyPlugin)
public class NearbyPlugin: CAPPlugin, CAPBridgedPlugin, CBCentralManagerDelegate, CBPeripheralManagerDelegate {
    public let identifier = "NearbyPlugin"
    public let jsName = "Nearby"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "state", returnType: CAPPluginReturnPromise)
    ]
    static let service = CBUUID(string: "7A1E0001-5199-4E2C-9B8A-516E5C11B001")
    private var central: CBCentralManager?
    private var peripheral: CBPeripheralManager?
    private var tag = ""

    @objc func start(_ call: CAPPluginCall) {
        tag = call.getString("tag") ?? ""
        if tag.isEmpty { call.reject("no tag"); return }
        DispatchQueue.main.async {
            if self.central == nil { self.central = CBCentralManager(delegate: self, queue: nil) } else { self.scan() }
            if self.peripheral == nil { self.peripheral = CBPeripheralManager(delegate: self, queue: nil) } else { self.advertise() }
            call.resolve(["aware": false, "ble": true, "nfc": false])
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.central?.stopScan()
            self.peripheral?.stopAdvertising()
            call.resolve()
        }
    }

    @objc func state(_ call: CAPPluginCall) {
        call.resolve(["awareHardware": false, "aware": false, "ble": central?.state == .poweredOn, "nfc": false, "permission": CBManager.authorization == .allowedAlways])
    }

    private func scan() {
        guard let c = central, c.state == .poweredOn else { return }
        c.scanForPeripherals(withServices: [NearbyPlugin.service], options: [CBCentralManagerScanOptionAllowDuplicatesKey: false])
    }

    private func advertise() {
        guard let p = peripheral, p.state == .poweredOn, !tag.isEmpty else { return }
        p.stopAdvertising()
        p.startAdvertising([CBAdvertisementDataServiceUUIDsKey: [NearbyPlugin.service], CBAdvertisementDataLocalNameKey: "S:" + String(tag.prefix(16))])
    }

    public func centralManagerDidUpdateState(_ c: CBCentralManager) {
        if c.state == .poweredOn { scan() } else if c.state == .unauthorized { notifyListeners("problem", data: ["what": "permission"]) }
    }

    public func peripheralManagerDidUpdateState(_ p: CBPeripheralManager) {
        if p.state == .poweredOn { advertise() }
    }

    public func centralManager(_ c: CBCentralManager, didDiscover p: CBPeripheral, advertisementData: [String: Any], rssi RSSI: NSNumber) {
        var found: String? = nil
        if let data = (advertisementData[CBAdvertisementDataServiceDataKey] as? [CBUUID: Data])?[NearbyPlugin.service] {
            found = data.map { String(format: "%02x", $0) }.joined()
        } else if let name = advertisementData[CBAdvertisementDataLocalNameKey] as? String, name.hasPrefix("S:") {
            found = String(name.dropFirst(2))
        }
        guard let t = found, t != tag else { return }
        notifyListeners("found", data: ["id": "ble:" + t, "tag": t, "via": "ble", "rssi": RSSI.intValue])
    }
}
