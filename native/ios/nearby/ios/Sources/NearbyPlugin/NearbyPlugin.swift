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
// Not here: NFC as a tag: Apple allows it only for payments, keys, tickets. An iPhone reads an Android's tag by itself
// (a notice to tap, the link opens the web app).
// start({ tag, label }) · stop() · state() · connect({ id }) · send({ id, text | b64 }) · close({ id }) · pair()
// events: found { id, tag, label, via: lan | p2p | ble, rssi } · lost { id } · open { id, tag, asked, via } ·
//         message { id, text | b64 } · closed { id } · problem { what }
// Limits: in the background iOS advertises without the name and scans only now and then: finding works while Sign is
// open · the first browse asks once for "local network" · a frame ≤ 4 MB · two who connect to each other in the same
// moment close each other's connection (tap again).
import Foundation
import Capacitor
import CoreBluetooth
import Network
#if canImport(WiFiAware)
import WiFiAware
import DeviceDiscoveryUI
import SwiftUI
#endif

@objc(NearbyPlugin)
public class NearbyPlugin: CAPPlugin, CAPBridgedPlugin, CBCentralManagerDelegate, CBPeripheralManagerDelegate {
    public let identifier = "NearbyPlugin"
    public let jsName = "Nearby"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "state", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "connect", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "send", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "close", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pair", returnType: CAPPluginReturnPromise)
    ]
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
    private var endpoints: [String: NWEndpoint] = [:] // id → where her service is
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
            call.resolve(["aware": false, "lan": self.listener != nil, "ble": true, "nfc": false, "pair": self.canPair()])
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.central?.stopScan()
            self.peripheral?.stopAdvertising()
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
        var now: [String: NWEndpoint] = [:]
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
            let c = NWConnection(to: e, using: self.parameters())
            self.conns[id] = c
            var answered = false
            c.stateUpdateHandler = { [weak self] s in
                guard let self = self else { return }
                switch s {
                case .ready:
                    if answered { return }
                    answered = true
                    self.write(c, kind: 2, Data((self.tag + "\n" + self.label).utf8), done: nil) // who asks: she learns my tag before anything else
                    call.resolve()
                    self.notifyListeners("open", data: ["id": id, "tag": String(id.dropFirst(4)), "label": "", "asked": false, "via": self.viaOf(c)])
                    self.read(c, id: id)
                case .failed, .cancelled:
                    if !answered { answered = true; call.reject("not reachable") }
                    self.drop(c, id: id)
                default:
                    break
                }
            }
            c.start(queue: self.queue)
        }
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
