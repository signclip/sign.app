// NearbyPlugin.swift — Sign devices nearby on iPhone and iPad: found over Bluetooth LE, found and connected over the
// same Wi-Fi or Apple's own link between two of its devices (30.11.; the web part is app/9-ui/near.js in signclip/sign,
// the Android side native/android/NearbyPlugin.java).
//
//   Bluetooth LE: advertises the service SERVICE (the same UUID as Android) with its tag in its local name ("S:" +
//               16 hex – iOS lets an app put no service data into its advertisement) and scans for it: Android puts
//               the tag into service data, an iPhone into the name. Found = "found" { id: "ble:<tag>", via: "ble" }.
//               Bluetooth carries no data here.
//   Bonjour:    the service _sign._tcp (tag and name in its TXT record), listened on and browsed for with
//               includePeerToPeer: in the same Wi-Fi or a phone's hotspot it finds Android and iPhone alike
//               (via "lan"); between two Apple devices with no network at all it runs over Apple's own link (AWDL,
//               via "p2p") – no pairing sheet, nothing to switch on. connect({ id }) opens a TCP connection and says
//               who asks in a first frame (kind 2: tag, name). Frames as on Android: 4 bytes length, 1 byte kind
//               (0 text, 1 bytes), payload.
//   Wi-Fi Aware (iOS 26, iPhone 12 and later; built with the iOS 26 SDK): the way to an Android phone with no shared
//               network. iOS talks to nobody unpaired: pair() shows Apple's pairing sheet (this iPhone publishes
//               _sign._tcp and shows a PIN when the Android asks); the Android types the PIN (NearbyPlugin.java,
//               "Paired"). From then on a listener takes connections of every paired device over Wi-Fi Aware: TCP,
//               both say who they are in a first frame (kind 2), then the same frames. Only the Android starts –
//               reports say an iPhone does not find a service an Android publishes.
//               COMPILED ONLY: no phone has run this; it needs the entitlement com.apple.developer.wifi-aware
//               (Publish), so an app signed with a developer account; reports in Apple's forum say pairing with
//               Android often fails.
//   Android ↔ iPhone, no shared network (01.12., user: „Baue“ – the hotspot and Bluetooth as the slow way):
//               link({ id: "ble:<tag>" }) on a bubble found by Bluetooth only. This iPhone connects to the Android
//               (GATT, service SERVICE), reads her L2CAP channel (PSM) and opens it: the Bluetooth link – words and
//               takes, ≈ 0.2–1 Mbit/s, no picture (via "ble"). Then it reads her hotspot (HOT: name, password,
//               address, port – the Android opens its own hotspot for that, with no internet), joins it
//               (NEHotspotConfiguration – needs the entitlement com.apple.developer.networking.HotspotConfiguration,
//               so a signed app; without it: "problem" { what: "join", ssid, pass } to join by hand in Settings) and
//               dials her TCP port for 120 s: the fast link, picture and sound (via "lan"). The other way round the
//               Android writes her hotspot into INVITE, and this iPhone joins and dials (asked: true – she asked).
//               This iPhone also offers an L2CAP channel (its PSM in PSM) for an Android that taps it.
//               COMPILED ONLY: no phone has run this.
//   Reading a nearcard (01.12., user: „aneinanderhalten von iPhone und Android – Android erstellt automatisch die
//               Verbindung, iPhone wählt sich ein, Sachen werden übertragen“): read() opens Apple's NFC sheet
//               (NFCNDEFReaderSession); held to an Android, the iPhone reads its nearcard and says "touched" { url }
//               – near.js then links (Bluetooth, then the Android's hotspot). near.js starts read() by itself when an
//               Android with Sign comes very close over Bluetooth (rssi). Needs the entitlement
//               com.apple.developer.nfc.readersession.formats (NDEF) – a signed app. COMPILED ONLY.
//               "found" from Bluetooth says os: "android" (tag in service data) or "ios" (tag in the name); while
//               Sign is open the scan reports again every FOUND_GAP seconds, so near.js sees her come closer.
// Not here: NFC as a tag: Apple allows it only for payments, keys, tickets. An iPhone reads an Android's tag by itself
// (a notice to tap, the link opens the web app).
// start({ tag, label }) · stop() · state() · connect({ id }) · send({ id, text | b64 }) · close({ id }) · pair() · link({ id }) · read()
// events: found { id, tag, label, via: lan | p2p | ble, rssi } · lost { id } · open { id, tag, asked, via } ·
//         message { id, text | b64 } · closed { id } · problem { what }
// Limits: in the background iOS advertises without the name and scans only now and then: finding works while Sign is
// open · the first browse asks once for "local network" · a frame ≤ 4 MB · two who connect to each other in the same
// moment close each other's connection (tap again).
import Foundation
import Capacitor
import CoreBluetooth
import Network
#if !targetEnvironment(macCatalyst) // the Mac (06.12.): it joins a hotspot with networksetup (joinOnMac)
import class NetworkExtension.NEHotspotConfiguration // only these two: NetworkExtension also has an older NWEndpoint
import class NetworkExtension.NEHotspotConfigurationManager
#endif
#if canImport(CoreNFC)
import CoreNFC
#endif
#if canImport(WiFiAware)
import WiFiAware
import DeviceDiscoveryUI
import SwiftUI
#endif

@objc(NearbyPlugin)
public class NearbyPlugin: CAPPlugin, CAPBridgedPlugin, CBCentralManagerDelegate, CBPeripheralManagerDelegate, CBPeripheralDelegate {
    public let identifier = "NearbyPlugin"
    public let jsName = "Nearby"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "state", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "send", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "close", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pair", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "link", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise)
    ]
    static let foundGap = 1.5
    private var lastFound: [String: Date] = [:] // tag → when "found" was last said (main thread)
    private var nfcSession: AnyObject? // the open NFC sheet
    static let psmUUID = CBUUID(string: "7A1E0003-5199-4E2C-9B8A-516E5C11B001")
    static let hotUUID = CBUUID(string: "7A1E0002-5199-4E2C-9B8A-516E5C11B001")
    static let inviteUUID = CBUUID(string: "7A1E0004-5199-4E2C-9B8A-516E5C11B001")
    static let dialMs = 120.0
    // Bluetooth link and hotspot (main thread)
    private var blePeers: [String: CBPeripheral] = [:] // tag → found by Bluetooth (kept, else iOS lets it go)
    private var linking: [UUID: String] = [:] // peripheral → her tag, while connecting to read her channel and hotspot
    private var psm: CBL2CAPPSM = 0
    private var serviceAdded = false
    private var invites: [UUID: Data] = [:] // a long write in pieces, per central
    private var links: [String: StreamLink] = [:] // "ble:<tag>" → the Bluetooth link
    static let service = CBUUID(string: "7A1E0001-5199-4E2C-9B8A-516E5C11B001")
    static let lanType = "_sign._tcp"
    static let maxFrame = 4 * 1024 * 1024
    private var central: CBCentralManager?
    private var peripheral: CBPeripheralManager?
    private var tag = ""
    private var label = ""

    // everything below "Bonjour" is touched on this queue only
    private let queue = DispatchQueue(label: "org.signclip.signapp.nearby")
    private var listener: NWListener?
    private var browser: NWBrowser?
    private var endpoints: [String: Network.NWEndpoint] = [:] // id → where her service is
    private var vias: [String: String] = [:] // id → "lan" or "p2p", as last said
    private var conns: [String: NWConnection] = [:] // id → the open connection
    private var awareOut: [String: (Data) async throws -> Void] = [:] // id → how to send to someone paired over Wi-Fi Aware
    private var awareTasks: [String: Task<Void, Never>] = [:] // id → what serves her connection (cancelled = closed)
    private var awareListening: Task<Void, Never>?

    @objc func start(_ call: CAPPluginCall) {
        let t = call.getString("tag") ?? ""
        if t.isEmpty { call.reject("no tag"); return }
        tag = t
        label = call.getString("label") ?? ""
        DispatchQueue.main.async {
            if self.central == nil { self.central = CBCentralManager(delegate: self, queue: nil) } else { self.scan() }
            if self.peripheral == nil { self.peripheral = CBPeripheralManager(delegate: self, queue: nil) } else { self.advertise() }
        }
        queue.async {
            self.startLan()
            self.startAware()
            call.resolve(["aware": false, "lan": self.listener != nil, "ble": true, "nfc": false, "pair": self.canPair(), "link": true, "read": NearbyPlugin.canRead(), "nearcard": false])
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.central?.stopScan()
            self.peripheral?.stopAdvertising()
            for l in self.links.values { l.close() }
            self.links = [:]
            for p in self.blePeers.values where p.state != .disconnected { self.central?.cancelPeripheralConnection(p) }
            self.blePeers = [:]
            self.linking = [:]
        }
        queue.async {
            self.stopLan()
            self.stopAware()
            call.resolve()
        }
    }

    @objc func state(_ call: CAPPluginCall) {
        queue.async {
            call.resolve(["awareHardware": false, "aware": false, "lan": self.listener != nil, "ble": self.central?.state == .poweredOn, "nfc": false, "permission": CBManager.authorization == .allowedAlways])
        }
    }

    // ---------- Bluetooth LE: finding only ----------
    private func scan() {
        guard let c = central, c.state == .poweredOn else { return }
        c.scanForPeripherals(withServices: [NearbyPlugin.service], options: [CBCentralManagerScanOptionAllowDuplicatesKey: true]) // again and again: near.js sees her come closer (rssi)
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
        guard p.state == .poweredOn else { return }
        if !serviceAdded { // the service an Android reads and writes: my channel, her hotspot as an invitation
            serviceAdded = true
            let svc = CBMutableService(type: NearbyPlugin.service, primary: true)
            svc.characteristics = [
                CBMutableCharacteristic(type: NearbyPlugin.psmUUID, properties: [.read], value: nil, permissions: [.readable]),
                CBMutableCharacteristic(type: NearbyPlugin.inviteUUID, properties: [.write], value: nil, permissions: [.writeable])
            ]
            p.add(svc)
            p.publishL2CAPChannel(withEncryption: false)
        }
        advertise()
    }

    public func peripheralManager(_ p: CBPeripheralManager, didPublishL2CAPChannel PSM: CBL2CAPPSM, error: Error?) {
        if error == nil { psm = PSM }
    }

    public func peripheralManager(_ p: CBPeripheralManager, didReceiveRead request: CBATTRequest) {
        guard request.characteristic.uuid == NearbyPlugin.psmUUID else { p.respond(to: request, withResult: .attributeNotFound); return }
        let value = Data("\(psm)\n\(tag)".utf8)
        if request.offset > value.count { p.respond(to: request, withResult: .invalidOffset); return }
        request.value = value.subdata(in: request.offset..<value.count)
        p.respond(to: request, withResult: .success)
    }

    /** An Android tapped me and wrote her hotspot: join it, dial her – she asked. */
    public func peripheralManager(_ p: CBPeripheralManager, didReceiveWrite requests: [CBATTRequest]) {
        guard let first = requests.first else { return }
        for r in requests where r.characteristic.uuid == NearbyPlugin.inviteUUID {
            var d = invites[r.central.identifier] ?? Data()
            if r.offset == 0 { d = Data() }
            if let v = r.value { if d.count < r.offset { d.append(Data(count: r.offset - d.count)) }; d.replaceSubrange(r.offset..<min(d.count, r.offset + v.count), with: v) }
            invites[r.central.identifier] = d
        }
        p.respond(to: first, withResult: .success)
        for r in requests {
            guard let d = invites[r.central.identifier], let hot = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else { continue }
            invites[r.central.identifier] = nil
            hotspot(hot, asked: true)
        }
    }

    /** Her Bluetooth link to me (an Android tapped me): her first frame says who. */
    public func peripheralManager(_ p: CBPeripheralManager, didOpen channel: CBL2CAPChannel?, error: Error?) {
        guard let ch = channel, error == nil else { return }
        linked(ch, asked: true, herTag: nil)
    }

    public func centralManager(_ c: CBCentralManager, didDiscover p: CBPeripheral, advertisementData: [String: Any], rssi RSSI: NSNumber) {
        var found: String? = nil, os = ""
        if let data = (advertisementData[CBAdvertisementDataServiceDataKey] as? [CBUUID: Data])?[NearbyPlugin.service] {
            found = data.map { String(format: "%02x", $0) }.joined(); os = "android"
        } else if let name = advertisementData[CBAdvertisementDataLocalNameKey] as? String, name.hasPrefix("S:") {
            found = String(name.dropFirst(2)); os = "ios"
        }
        guard let t = found, t != tag else { return }
        blePeers[t] = p
        if let at = lastFound[t], Date().timeIntervalSince(at) < NearbyPlugin.foundGap { return }
        lastFound[t] = Date()
        notifyListeners("found", data: ["id": "ble:" + t, "tag": t, "via": "ble", "rssi": RSSI.intValue, "os": os])
    }

    // ---------- Android ↔ iPhone: the Bluetooth link, then her hotspot. Compiled only – see the head of this file ----------
    /** A tap on someone found by Bluetooth only: connect to her, read her channel and her hotspot. */
    @objc func link(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? "", t = String(id.dropFirst(4))
        DispatchQueue.main.async {
            guard id.hasPrefix("ble:"), let p = self.blePeers[t], let c = self.central, c.state == .poweredOn else { call.reject("not reachable"); return }
            if self.links[id] != nil { call.resolve(); return }
            self.linking[p.identifier] = t
            p.delegate = self
            c.connect(p, options: nil)
            call.resolve()
        }
    }

    public func centralManager(_ c: CBCentralManager, didConnect p: CBPeripheral) {
        guard linking[p.identifier] != nil else { return }
        p.discoverServices([NearbyPlugin.service])
    }

    public func centralManager(_ c: CBCentralManager, didFailToConnect p: CBPeripheral, error: Error?) {
        if linking.removeValue(forKey: p.identifier) != nil { notifyListeners("problem", data: ["what": "link"]) }
    }

    public func peripheral(_ p: CBPeripheral, didDiscoverServices error: Error?) {
        guard let svc = p.services?.first(where: { $0.uuid == NearbyPlugin.service }) else { notifyListeners("problem", data: ["what": "link"]); return }
        p.discoverCharacteristics([NearbyPlugin.psmUUID, NearbyPlugin.hotUUID], for: svc)
    }

    public func peripheral(_ p: CBPeripheral, didDiscoverCharacteristicsFor svc: CBService, error: Error?) {
        if let ch = svc.characteristics?.first(where: { $0.uuid == NearbyPlugin.psmUUID }) { p.readValue(for: ch) }
    }

    public func peripheral(_ p: CBPeripheral, didUpdateValueFor ch: CBCharacteristic, error: Error?) {
        guard let v = ch.value, error == nil, let t = linking[p.identifier] else { return }
        if ch.uuid == NearbyPlugin.psmUUID {
            let parts = String(decoding: v, as: UTF8.self).split(separator: "\n")
            if let n = parts.first.flatMap({ UInt16($0) }), n > 0 { p.openL2CAPChannel(CBL2CAPPSM(n)) }
            if let hot = p.services?.first(where: { $0.uuid == NearbyPlugin.service })?.characteristics?.first(where: { $0.uuid == NearbyPlugin.hotUUID }) { p.readValue(for: hot) } // the Android opens her hotspot now
            _ = t
        } else if ch.uuid == NearbyPlugin.hotUUID {
            linking[p.identifier] = nil
            if let hot = (try? JSONSerialization.jsonObject(with: v)) as? [String: Any] { hotspot(hot, asked: false) }
        }
    }

    public func peripheral(_ p: CBPeripheral, didOpen channel: CBL2CAPChannel?, error: Error?) {
        guard let ch = channel, error == nil else { notifyListeners("problem", data: ["what": "link"]); return }
        linked(ch, asked: false, herTag: linking[p.identifier] ?? blePeers.first(where: { $0.value === p })?.key)
    }

    /** A Bluetooth link stands: I say who I am; if I do not know her yet, her first frame says it. */
    private func linked(_ ch: CBL2CAPChannel, asked: Bool, herTag: String?) {
        let l = StreamLink(ch)
        var id = herTag.map { "ble:" + $0 } ?? ""
        l.onFrame = { [weak self, weak l] kind, body in
            guard let self = self, let l = l else { return }
            if kind == 2 {
                let her = String(String(decoding: body, as: UTF8.self).split(separator: "\n", maxSplits: 1).first ?? "")
                if her.count != 16 || her == self.tag { l.close(); return }
                if id.isEmpty || id == "ble:" + her {
                    id = "ble:" + her
                    if self.links[id] != nil && self.links[id] !== l { l.close(); return }
                    self.links[id] = l
                    self.notifyListeners("open", data: ["id": id, "tag": her, "label": "", "asked": asked, "via": "ble"])
                }
                return
            }
            if id.isEmpty { return }
            if kind == 0 { self.notifyListeners("message", data: ["id": id, "text": String(decoding: body, as: UTF8.self)]) }
            else if kind == 1 { self.notifyListeners("message", data: ["id": id, "b64": body.base64EncodedString()]) }
        }
        l.onClose = { [weak self, weak l] in
            guard let self = self, !id.isEmpty, self.links[id] === l else { return }
            self.links[id] = nil
            self.notifyListeners("closed", data: ["id": id])
        }
        l.open()
        l.send(NearbyPlugin.framed(kind: 2, Data((tag + "\n" + label).utf8)))
    }

    /** Her hotspot: join it (or say how by hand), then dial her port until it stands or DIAL_MS are over. */
    private func hotspot(_ hot: [String: Any], asked: Bool) {
        guard let ssid = hot["s"] as? String, let pass = hot["p"] as? String, let ip = hot["i"] as? String, let port = (hot["o"] as? NSNumber)?.intValue, let her = hot["t"] as? String, !ssid.isEmpty else {
            notifyListeners("problem", data: ["what": "hotspot"]); return
        }
        #if targetEnvironment(macCatalyst)
        queue.async { // the Mac: macOS's own tool joins (a few seconds); only when it fails, the problem says how by hand
            if !NearbyPlugin.joinOnMac(ssid, pass) { self.notifyListeners("problem", data: ["what": "join", "ssid": ssid, "pass": pass]) }
            self.dialHost(ip, port, her: her, asked: asked, until: Date().addingTimeInterval(NearbyPlugin.dialMs))
        }
        #else
        let conf = NEHotspotConfiguration(ssid: ssid, passphrase: pass, isWEP: false)
        conf.joinOnce = true
        NEHotspotConfigurationManager.shared.apply(conf) { [weak self] error in
            guard let self = self else { return }
            let code = (error as NSError?)?.code
            if error != nil && code != 13 { // 13: already joined (NEHotspotConfigurationError.alreadyAssociated)
                self.notifyListeners("problem", data: ["what": "join", "ssid": ssid, "pass": pass])
            }
            self.queue.async { self.dialHost(ip, port, her: her, asked: asked, until: Date().addingTimeInterval(NearbyPlugin.dialMs)) }
        }
        #endif
    }

    #if targetEnvironment(macCatalyst)
    /**
     * The Mac joins her hotspot (06.12., user: „NFC WiFi aware und das automatische beitreiten zum Hotspot auch auf dem
     * Mac“): NEHotspotConfiguration is iPhone only, so macOS's own networksetup does it – the Wi-Fi interface first
     * (-listallhardwareports), then -setairportnetwork, which prints only when it fails. → joined
     */
    static func joinOnMac(_ ssid: String, _ pass: String) -> Bool {
        guard let ports = spawn("/usr/sbin/networksetup", ["-listallhardwareports"]) else { return false }
        let lines = ports.components(separatedBy: "\n")
        var device: String?
        for (i, l) in lines.enumerated() where (l.contains("Wi-Fi") || l.contains("AirPort")) && l.hasPrefix("Hardware Port:") && i + 1 < lines.count {
            if lines[i + 1].hasPrefix("Device:") { device = lines[i + 1].dropFirst(7).trimmingCharacters(in: .whitespaces); break }
        }
        guard let d = device, !d.isEmpty, let out = spawn("/usr/sbin/networksetup", ["-setairportnetwork", d, ssid, pass]) else { return false }
        return out.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    /** A tool of macOS, its output (stdout and stderr). The Mac app is not sandboxed, so it may start one. → nil when it could not start */
    static func spawn(_ path: String, _ args: [String]) -> String? {
        var fds: [Int32] = [0, 0]
        guard Darwin.pipe(&fds) == 0 else { return nil }
        var actions: posix_spawn_file_actions_t? = nil
        posix_spawn_file_actions_init(&actions)
        defer { posix_spawn_file_actions_destroy(&actions) }
        posix_spawn_file_actions_adddup2(&actions, fds[1], 1)
        posix_spawn_file_actions_adddup2(&actions, fds[1], 2)
        posix_spawn_file_actions_addclose(&actions, fds[0])
        let argv: [UnsafeMutablePointer<CChar>?] = ([path] + args).map { strdup($0) } + [nil]
        defer { argv.forEach { free($0) } }
        let envp: [UnsafeMutablePointer<CChar>?] = [nil]
        var pid: pid_t = 0
        guard posix_spawn(&pid, path, &actions, nil, argv, envp) == 0 else { Darwin.close(fds[0]); Darwin.close(fds[1]); return nil }
        Darwin.close(fds[1])
        var data = Data(), buf = [UInt8](repeating: 0, count: 4096)
        while true { let n = Darwin.read(fds[0], &buf, buf.count); if n <= 0 { break }; data.append(buf, count: n) }
        Darwin.close(fds[0])
        var status: Int32 = 0
        waitpid(pid, &status, 0)
        return String(decoding: data, as: UTF8.self)
    }
    #endif

    private func dialHost(_ ip: String, _ port: Int, her: String, asked: Bool, until: Date) {
        let id = "lan:" + her
        guard conns[id] == nil, Date() < until, let p = Network.NWEndpoint.Port(rawValue: UInt16(clamping: port)) else { return }
        let params = NWParameters.tcp
        params.requiredInterfaceType = .wifi // her hotspot has no internet: iOS must not take the mobile network instead
        dial(Network.NWEndpoint.hostPort(host: Network.NWEndpoint.Host(ip), port: p), id: id, asked: asked, using: params) { [weak self] (ok: Bool) in
            guard !ok, let self = self else { return }
            self.queue.asyncAfter(deadline: .now() + 3, execute: { [weak self] in self?.dialHost(ip, port, her: her, asked: asked, until: until) })
        }
    }

    // ---------- Bonjour: the same Wi-Fi, a hotspot, or Apple's own link between two of its devices ----------
    private func parameters() -> NWParameters {
        let p = NWParameters.tcp
        p.includePeerToPeer = true // also with no network at all, between two Apple devices
        return p
    }

    private func startLan() {
        stopLan()
        do {
            let l = try NWListener(using: parameters())
            var txt = NWTXTRecord()
            txt["tag"] = tag
            txt["label"] = String(label.prefix(40))
            l.service = NWListener.Service(name: "sign-" + tag, type: NearbyPlugin.lanType, domain: nil, txtRecord: txt)
            l.newConnectionHandler = { [weak self] c in self?.accepted(c) }
            l.stateUpdateHandler = { [weak self] s in
                if case .failed = s { self?.notifyListeners("problem", data: ["what": "lan-listen"]) }
            }
            l.start(queue: queue)
            listener = l
        } catch {
            notifyListeners("problem", data: ["what": "lan-listen"])
        }
        let b = NWBrowser(for: .bonjourWithTXTRecord(type: NearbyPlugin.lanType, domain: nil), using: parameters())
        b.browseResultsChangedHandler = { [weak self] results, _ in self?.browsed(results) }
        b.start(queue: queue)
        browser = b
    }

    private func stopLan() {
        listener?.cancel()
        browser?.cancel()
        listener = nil
        browser = nil
        for c in conns.values { c.cancel() }
        conns = [:]
        endpoints = [:]
        vias = [:]
    }

    /** Who is there now. A result seen only on Apple's own link is "p2p", one in a shared network "lan". */
    private func browsed(_ results: Set<NWBrowser.Result>) {
        var now: [String: Network.NWEndpoint] = [:]
        var labels: [String: String] = [:]
        var how: [String: String] = [:]
        for r in results {
            guard case let .bonjour(txt) = r.metadata, let t = txt["tag"], !t.isEmpty, t != tag else { continue }
            let id = "lan:" + t
            let own = !r.interfaces.isEmpty && r.interfaces.allSatisfy { $0.name.hasPrefix("awdl") }
            now[id] = r.endpoint
            labels[id] = txt["label"] ?? ""
            how[id] = own ? "p2p" : "lan"
        }
        for id in endpoints.keys where now[id] == nil && conns[id] == nil {
            notifyListeners("lost", data: ["id": id])
        }
        for (id, via) in how where endpoints[id] == nil || vias[id] != via {
            notifyListeners("found", data: ["id": id, "tag": String(id.dropFirst(4)), "label": labels[id] ?? "", "via": via])
        }
        endpoints = now
        vias = how
    }

    private func viaOf(_ c: NWConnection) -> String {
        if let name = c.currentPath?.availableInterfaces.first?.name, name.hasPrefix("awdl") { return "p2p" }
        return "lan"
    }

    @objc func connect(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        queue.async {
            if self.conns[id] != nil { call.resolve(); return }
            guard let e = self.endpoints[id] else { call.reject("not reachable"); return }
            self.dial(e, id: id, asked: false, using: self.parameters()) { ok in if ok { call.resolve() } else { call.reject("not reachable") } }
        }
    }

    /** A TCP connection to her; I say who I am first. done(true) once it stands, done(false) if it never did. */
    private func dial(_ e: Network.NWEndpoint, id: String, asked: Bool, using params: NWParameters, done: @escaping (Bool) -> Void) {
        let c = NWConnection(to: e, using: params)
        conns[id] = c
        var answered = false
        c.stateUpdateHandler = { [weak self] s in
            guard let self = self else { return }
            switch s {
            case .ready:
                if answered { return }
                answered = true
                self.write(c, kind: 2, Data((self.tag + "\n" + self.label).utf8), done: nil) // who asks: she learns my tag before anything else
                done(true)
                self.notifyListeners("open", data: ["id": id, "tag": String(id.dropFirst(4)), "label": "", "asked": asked, "via": self.viaOf(c)])
                self.read(c, id: id)
            case .failed, .cancelled:
                if !answered { answered = true; if self.conns[id] === c { self.conns[id] = nil }; done(false); return }
                self.drop(c, id: id)
            case .waiting:
                if !answered { answered = true; c.cancel(); if self.conns[id] === c { self.conns[id] = nil }; done(false) } // not reachable now (not joined yet): tried again later
            default:
                break
            }
        }
        c.start(queue: queue)
    }

    /** Someone connected to my listener: her first frame says who (kind 2: tag, name). */
    private func accepted(_ c: NWConnection) {
        var id = ""
        c.stateUpdateHandler = { [weak self] s in
            guard let self = self else { return }
            switch s {
            case .ready:
                self.frame(c, { kind, body in
                    let parts = String(decoding: body, as: UTF8.self).split(separator: "\n", maxSplits: 1, omittingEmptySubsequences: false)
                    let her = parts.first.map { String($0) } ?? ""
                    if kind != 2 || her.count != 16 || her == self.tag || self.conns["lan:" + her] != nil { c.cancel(); return }
                    id = "lan:" + her
                    self.conns[id] = c
                    self.notifyListeners("open", data: ["id": id, "tag": her, "label": parts.count > 1 ? String(parts[1]) : "", "asked": true, "via": self.viaOf(c)])
                    self.read(c, id: id)
                }, { c.cancel() })
            case .failed, .cancelled:
                if !id.isEmpty { self.drop(c, id: id) }
            default:
                break
            }
        }
        c.start(queue: queue)
    }

    /** One frame: 4 bytes length, 1 byte kind, payload. */
    private func frame(_ c: NWConnection, _ then: @escaping (UInt8, Data) -> Void, _ gone: @escaping () -> Void) {
        c.receive(minimumIncompleteLength: 5, maximumLength: 5) { head, _, _, error in
            guard let head = head, head.count == 5, error == nil else { gone(); return }
            let h = [UInt8](head)
            let n = Int(h[0]) << 24 | Int(h[1]) << 16 | Int(h[2]) << 8 | Int(h[3])
            if n < 0 || n > NearbyPlugin.maxFrame { gone(); return }
            if n == 0 { then(h[4], Data()); return }
            c.receive(minimumIncompleteLength: n, maximumLength: n) { body, _, _, error in
                guard let body = body, body.count == n, error == nil else { gone(); return }
                then(h[4], body)
            }
        }
    }

    private func read(_ c: NWConnection, id: String) {
        frame(c, { [weak self] kind, body in
            guard let self = self else { return }
            if kind == 0 {
                self.notifyListeners("message", data: ["id": id, "text": String(decoding: body, as: UTF8.self)])
            } else if kind == 1 {
                self.notifyListeners("message", data: ["id": id, "b64": body.base64EncodedString()])
            }
            self.read(c, id: id)
        }, { [weak self] in self?.drop(c, id: id) })
    }

    private func write(_ c: NWConnection, kind: UInt8, _ body: Data, done: ((Bool) -> Void)?) {
        let n = UInt32(body.count)
        var out = Data([UInt8(n >> 24), UInt8((n >> 16) & 0xff), UInt8((n >> 8) & 0xff), UInt8(n & 0xff), kind])
        out.append(body)
        c.send(content: out, completion: .contentProcessed { error in done?(error == nil) })
    }

    /** Gone, from her side or by a fault: said once. */
    private func drop(_ c: NWConnection, id: String) {
        c.cancel()
        if conns[id] === c {
            conns[id] = nil
            notifyListeners("closed", data: ["id": id])
        }
    }

    @objc func send(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        let text = call.getString("text")
        let body: Data
        if let t = text { body = Data(t.utf8) } else { body = Data(base64Encoded: call.getString("b64") ?? "") ?? Data() }
        queue.async {
            if id.hasPrefix("ble:") { // the Bluetooth link (main thread)
                let framed = NearbyPlugin.framed(kind: text != nil ? 0 : 1, body)
                DispatchQueue.main.async { if let l = self.links[id] { l.send(framed); call.resolve() } else { call.reject("not open") } }
                return
            }
            if let out = self.awareOut[id] { // someone paired over Wi-Fi Aware
                let framed = NearbyPlugin.framed(kind: text != nil ? 0 : 1, body)
                Task { do { try await out(framed); call.resolve() } catch { call.reject("send failed") } }
                return
            }
            guard let c = self.conns[id] else { call.reject("not open"); return }
            self.write(c, kind: text != nil ? 0 : 1, body) { ok in
                if ok { call.resolve() } else { call.reject("send failed") }
            }
        }
    }

    @objc func close(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        queue.async {
            if let c = self.conns[id] {
                self.conns[id] = nil
                c.cancel()
            }
            if let t = self.awareTasks[id] { self.awareTasks[id] = nil; self.awareOut[id] = nil; t.cancel() }
            if id.hasPrefix("ble:") { DispatchQueue.main.async { if let l = self.links.removeValue(forKey: id) { l.close() } } }
            call.resolve()
        }
    }

    static func framed(kind: UInt8, _ body: Data) -> Data {
        let n = UInt32(body.count)
        var out = Data([UInt8(n >> 24), UInt8((n >> 16) & 0xff), UInt8((n >> 8) & 0xff), UInt8(n & 0xff), kind])
        out.append(body)
        return out
    }

    // ---------- Wi-Fi Aware (iOS 26): the way to an Android phone. Compiled only – see the head of this file ----------
    private func canPair() -> Bool {
        #if canImport(WiFiAware)
        if #available(iOS 26.0, *) { return WACapabilities.supportedFeatures.contains(.wifiAware) && WAPublishableService.allServices[NearbyPlugin.lanType] != nil }
        #endif
        return false
    }

    /** Apple's pairing sheet: this iPhone can be found for pairing and shows a PIN when someone asks. */
    @objc func pair(_ call: CAPPluginCall) {
        #if canImport(WiFiAware)
        if #available(iOS 26.0, *), canPair(), let service = WAPublishableService.allServices[NearbyPlugin.lanType] {
            DispatchQueue.main.async {
                guard let top = self.bridge?.viewController else { call.reject("no view"); return }
                let sheet = UIHostingController(rootView: PairSheet(service: service) { [weak self] in
                    top.dismiss(animated: true)
                    self?.queue.async { self?.startAware() } // someone new may be paired: the listener takes her from now on
                })
                top.present(sheet, animated: true) { call.resolve() }
            }
            return
        }
        #endif
        call.reject("not supported")
    }

    private func startAware() {
        #if canImport(WiFiAware)
        if #available(iOS 26.0, *) { listenAware() }
        #endif
    }

    private func stopAware() {
        awareListening?.cancel()
        awareListening = nil
        for t in awareTasks.values { t.cancel() }
        awareTasks = [:]
        awareOut = [:]
    }

    #if canImport(WiFiAware)
    /** Every paired device may connect over Wi-Fi Aware. */
    @available(iOS 26.0, *)
    private func listenAware() {
        awareListening?.cancel()
        guard canPair(), let service = WAPublishableService.allServices[NearbyPlugin.lanType] else { return }
        awareListening = Task { [weak self] in
            do {
                let listener = try NetworkListener(for: .wifiAware(.connecting(to: service, from: .allPairedDevices)), using: .parameters { TCP() })
                try await listener.run { [weak self] connection in
                    await self?.serveAware(connection)
                }
            } catch {
                if !Task.isCancelled { self?.notifyListeners("problem", data: ["what": "aware-listen"]) }
            }
        }
    }

    /** Someone paired connected: both say who they are (kind 2), then frames until one side ends. */
    @available(iOS 26.0, *)
    private func serveAware(_ c: NetworkConnection<TCP>) async {
        var id = ""
        do {
            try await c.send(NearbyPlugin.framed(kind: 2, Data((tag + "\n" + label).utf8)))
            let (kind, body) = try await awareFrame(c)
            let parts = String(decoding: body, as: UTF8.self).split(separator: "\n", maxSplits: 1, omittingEmptySubsequences: false)
            let her = parts.first.map { String($0) } ?? ""
            if kind != 2 || her.count != 16 || her == tag { return }
            id = "awp:" + her
            let serving = Task { [weak self] in
                guard let self = self else { return }
                do {
                    while !Task.isCancelled {
                        let (k, b) = try await self.awareFrame(c)
                        if k == 0 {
                            self.notifyListeners("message", data: ["id": id, "text": String(decoding: b, as: UTF8.self)])
                        } else if k == 1 {
                            self.notifyListeners("message", data: ["id": id, "b64": b.base64EncodedString()])
                        }
                    }
                } catch { }
            }
            let known = queue.sync { () -> Bool in
                if self.awareTasks[id] != nil { return true }
                self.awareTasks[id] = serving
                self.awareOut[id] = { data in try await c.send(data) }
                return false
            }
            if known { serving.cancel(); return }
            notifyListeners("found", data: ["id": id, "tag": her, "label": parts.count > 1 ? String(parts[1]) : "", "via": "aware"])
            notifyListeners("open", data: ["id": id, "tag": her, "label": parts.count > 1 ? String(parts[1]) : "", "asked": true, "via": "aware"])
            await serving.value
        } catch { }
        if !id.isEmpty {
            let was = queue.sync { () -> Bool in
                let had = self.awareTasks[id] != nil
                self.awareTasks[id] = nil
                self.awareOut[id] = nil
                return had
            }
            if was { notifyListeners("closed", data: ["id": id]) }
        }
    }

    @available(iOS 26.0, *)
    private func awareFrame(_ c: NetworkConnection<TCP>) async throws -> (UInt8, Data) {
        let h = [UInt8](try await c.receive(exactly: 5).content)
        let n = Int(h[0]) << 24 | Int(h[1]) << 16 | Int(h[2]) << 8 | Int(h[3])
        if n < 0 || n > NearbyPlugin.maxFrame { throw NWError.posix(.EMSGSIZE) }
        if n == 0 { return (h[4], Data()) }
        return (h[4], try await c.receive(exactly: n).content)
    }
    #endif
}

#if canImport(WiFiAware)
/** Apple's own view for pairing, and a way to close it. */
@available(iOS 26.0, *)
struct PairSheet: View {
    let service: WAPublishableService
    let done: () -> Void
    var body: some View {
        VStack(spacing: 32) {
            DevicePairingView(.wifiAware(.connecting(to: service, from: .selected([])))) {
                Image(systemName: "dot.radiowaves.left.and.right")
                Text("Sign")
            } fallback: {
                Image(systemName: "xmark.circle")
            }
            Button(action: done) {
                Image(systemName: "checkmark.circle.fill").font(.largeTitle)
            }
        }
        .padding()
    }
}
#endif

/** An L2CAP channel as frames: 4 bytes length, 1 byte kind, payload – read and written on the main run loop. */
final class StreamLink: NSObject, StreamDelegate {
    let channel: CBL2CAPChannel
    var onFrame: (UInt8, Data) -> Void = { _, _ in }
    var onClose: () -> Void = {}
    private var inbox = Data(), outbox = Data(), closed = false
    init(_ channel: CBL2CAPChannel) { self.channel = channel }

    func open() {
        for st in [channel.inputStream as InputStream as Stream, channel.outputStream as OutputStream as Stream] {
            st.delegate = self
            st.schedule(in: .main, forMode: .default)
            st.open()
        }
    }

    func send(_ d: Data) { outbox.append(d); flush() }

    func close() {
        if closed { return }
        closed = true
        for st in [channel.inputStream as InputStream as Stream, channel.outputStream as OutputStream as Stream] { st.close(); st.remove(from: .main, forMode: .default) }
        onClose()
    }

    private func flush() {
        let o: OutputStream = channel.outputStream
        while !outbox.isEmpty && o.hasSpaceAvailable {
            let n = outbox.withUnsafeBytes { o.write($0.bindMemory(to: UInt8.self).baseAddress!, maxLength: outbox.count) }
            if n <= 0 { break }
            outbox.removeFirst(n)
        }
    }

    func stream(_ st: Stream, handle event: Stream.Event) {
        switch event {
        case .hasBytesAvailable:
            var buf = [UInt8](repeating: 0, count: 8192)
            let input: InputStream = channel.inputStream
            while input.hasBytesAvailable {
                let n = input.read(&buf, maxLength: buf.count)
                if n <= 0 { break }
                inbox.append(buf, count: n)
            }
            while inbox.count >= 5 {
                let h = [UInt8](inbox.prefix(5))
                let n = Int(h[0]) << 24 | Int(h[1]) << 16 | Int(h[2]) << 8 | Int(h[3])
                if n < 0 || n > NearbyPlugin.maxFrame { close(); return }
                if inbox.count < 5 + n { break }
                let body = inbox.subdata(in: inbox.startIndex + 5 ..< inbox.startIndex + 5 + n)
                inbox.removeFirst(5 + n)
                onFrame(h[4], body)
            }
        case .hasSpaceAvailable:
            flush()
        case .errorOccurred, .endEncountered:
            close()
        default:
            break
        }
    }
}

// ---------- reading a nearcard (Apple's NFC sheet). Compiled only – see the head of this file ----------
extension NearbyPlugin {
    static func canRead() -> Bool {
        #if canImport(CoreNFC)
        return NFCNDEFReaderSession.readingAvailable
        #else
        return false
        #endif
    }

    @objc func read(_ call: CAPPluginCall) {
        #if canImport(CoreNFC)
        guard NearbyPlugin.canRead() else { call.reject("not supported"); return }
        DispatchQueue.main.async {
            if self.nfcSession != nil { call.resolve(); return }
            let session = NFCNDEFReaderSession(delegate: self, queue: nil, invalidateAfterFirstRead: true)
            session.alertMessage = "Halte dein iPhone an das Android mit Sign."
            self.nfcSession = session
            session.begin()
            call.resolve()
        }
        #else
        call.reject("not supported")
        #endif
    }
}

#if canImport(CoreNFC)
extension NearbyPlugin: NFCNDEFReaderSessionDelegate {
    public func readerSession(_ session: NFCNDEFReaderSession, didInvalidateWithError error: Error) {
        DispatchQueue.main.async { self.nfcSession = nil }
    }

    public func readerSession(_ session: NFCNDEFReaderSession, didDetectNDEFs messages: [NFCNDEFMessage]) {
        for m in messages {
            for r in m.records {
                if let u = r.wellKnownTypeURIPayload(), u.absoluteString.contains("near=") {
                    notifyListeners("touched", data: ["url": u.absoluteString])
                    return
                }
            }
        }
    }
}
#endif
