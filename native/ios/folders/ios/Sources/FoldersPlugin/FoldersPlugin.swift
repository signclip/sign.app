// FoldersPlugin.swift — a folder outside the app on iPhone and iPad: a folder in Files ("On My iPhone"), iCloud Drive,
// another app's cloud, a drive or stick on USB-C, a server added in Files (06.12., user: „Ich bau das was gerade bei
// Android funktioniert auch für iOS“; the Android side native/android/FoldersPlugin.java, the web side
// signclip/sign app/9-ui/folders.js and app/2-storage/plugged-folder.js – the same calls, so nothing there changes).
//
//   The folder: pick() opens Apple's document picker for folders; the person chooses one, which is the consent. The
//               app keeps a bookmark of it (UserDefaults, under its tree id) and opens it again across restarts: the
//               folder is reached through its security scope, nothing above it and nothing beside it. Paths inside
//               are walked name by name; "..", "." and empty names are refused.
//   Drives:     iOS tells an app nothing about drives coming and going: volumes() = none, the event never comes – a
//               stick is chosen in the picker like any folder, and reach() says whether it is there now.
//   The Mac:    the same app as a Mac app (Mac Catalyst, 06.12., user: „Baue den Mac OS Build“): macOS mounts every
//               drive, stick and server share under /Volumes – volumes() lists them, the event "volumes" comes the moment
//               one is mounted or leaves (the folder /Volumes watched, and again 2 s later: a mount takes a moment), and
//               pick({ volume }) opens the picker in that drive. The Mac's own disk is left out.
//   Network:    lan()/storage() answer empty (the Android side looks for stores by DNS-SD); a server is chosen in Files.
// pick() → { tree, name, volume: null } · reach({ tree }) → { there } · forget({ tree }) ·
// stat({ tree, path }) → { there, dir, size } · list({ tree, path }) → { entries: [{ name, dir, size }] } ·
// read({ tree, path, from, to }) → { data (Base64), size } · write({ tree, path, data (Base64), append }) ·
// folder({ tree, path }) · remove({ tree, path }) · volumes() → { volumes: [] } · lan() · storage() → { storage: [] }
// Limits: one call carries at most 8 MiB (the web side asks 4 MiB a step) · a first write never goes over a file that
// is there (refused by the file system itself, not only asked before) · iCloud Drive: a file not yet downloaded is asked down first and
// read when it is there (up to 30 s) · reading and writing go through NSFileCoordinator, as Files expects of an app ·
// one queue: the calls run one after the other. COMPILED ONLY: no iPhone has run this yet.
import Foundation
import Capacitor
import UIKit
import UniformTypeIdentifiers

@objc(FoldersPlugin)
public class FoldersPlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    public let identifier = "FoldersPlugin"
    public let jsName = "Folders"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "pick", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reach", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "forget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stat", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "list", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "folder", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "volumes", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "lan", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "storage", returnType: CAPPluginReturnPromise)
    ]

    static let MOST = 8 * 1024 * 1024
    static let KEY = "sign.folders."
    private let queue = DispatchQueue(label: "sign.folders")
    private var picking: CAPPluginCall?
    private var pickingVolume: String? // the drive pick() began at, given back so it shows once
    private var open: [String: URL] = [:] // tree → its folder, scope entered

    // ---------- the folder ----------

    @objc func pick(_ call: CAPPluginCall) {
        let volume = call.getString("volume")
        DispatchQueue.main.async {
            guard let top = self.bridge?.viewController else { return call.reject("no window") }
            let picker = UIDocumentPickerViewController(forOpeningContentTypes: [UTType.folder], asCopy: false)
            picker.delegate = self
            picker.allowsMultipleSelection = false
            #if targetEnvironment(macCatalyst)
            if let v = volume, let drive = FoldersPlugin.drives().first(where: { $0.id == v }) { picker.directoryURL = drive.url }
            #endif
            self.picking = call
            self.pickingVolume = volume
            top.present(picker, animated: true)
        }
    }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let call = picking else { return }
        picking = nil
        guard let url = urls.first else { return call.reject("nothing chosen") }
        queue.async {
            let entered = url.startAccessingSecurityScopedResource()
            do {
                let bookmark = try url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil)
                let tree = UUID().uuidString
                UserDefaults.standard.set(bookmark, forKey: FoldersPlugin.KEY + tree)
                self.open[tree] = url
                call.resolve(["tree": tree, "name": url.lastPathComponent, "volume": self.pickingVolume ?? NSNull()])
            } catch {
                if entered { url.stopAccessingSecurityScopedResource() }
                call.reject("the folder could not be kept: \(error.localizedDescription)")
            }
        }
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        picking?.reject("closed")
        picking = nil
    }

    /** The folder of a tree, its scope entered (again after a restart, from its bookmark). */
    private func root(_ tree: String?) throws -> URL {
        guard let tree = tree, !tree.isEmpty else { throw Fail.say("no folder") }
        if let url = open[tree] { return url }
        guard let data = UserDefaults.standard.data(forKey: FoldersPlugin.KEY + tree) else { throw Fail.say("no consent for this folder") }
        var stale = false
        let url = try URL(resolvingBookmarkData: data, options: [], relativeTo: nil, bookmarkDataIsStale: &stale)
        _ = url.startAccessingSecurityScopedResource()
        if stale, let fresh = try? url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil) {
            UserDefaults.standard.set(fresh, forKey: FoldersPlugin.KEY + tree)
        }
        open[tree] = url
        return url
    }

    /** A path inside the folder, walked name by name: never above it. */
    private func inside(_ base: URL, _ path: String?) throws -> URL {
        var url = base
        for name in (path ?? "").split(separator: "/", omittingEmptySubsequences: true) {
            if name == "." || name == ".." || name.contains("\0") { throw Fail.say("not inside the folder") }
            url.appendPathComponent(String(name))
        }
        return url
    }

    enum Fail: Error { case say(String) }

    private func run(_ call: CAPPluginCall, _ work: @escaping () throws -> [String: Any]) {
        queue.async {
            do { call.resolve(try work()) } catch Fail.say(let text) { call.reject(text) } catch { call.reject(error.localizedDescription) }
        }
    }

    private func coordinated<T>(_ url: URL, writing: Bool, _ work: (URL) throws -> T) throws -> T {
        var outer: NSError?
        var result: Result<T, Error> = .failure(Fail.say("not reached"))
        let c = NSFileCoordinator(filePresenter: nil)
        if writing {
            c.coordinate(writingItemAt: url, options: [], error: &outer) { u in result = Result { try work(u) } }
        } else {
            c.coordinate(readingItemAt: url, options: [], error: &outer) { u in result = Result { try work(u) } }
        }
        if let e = outer { throw e }
        return try result.get()
    }

    /** iCloud Drive: a file that lies only in the cloud is asked down, and waited for (≤ 30 s). */
    private func here(_ url: URL) {
        guard let v = try? url.resourceValues(forKeys: [.isUbiquitousItemKey, .ubiquitousItemDownloadingStatusKey]),
              v.isUbiquitousItem == true, v.ubiquitousItemDownloadingStatus != .current else { return }
        try? FileManager.default.startDownloadingUbiquitousItem(at: url)
        for _ in 0..<60 {
            Thread.sleep(forTimeInterval: 0.5)
            if (try? url.resourceValues(forKeys: [.ubiquitousItemDownloadingStatusKey]))?.ubiquitousItemDownloadingStatus == .current { return }
        }
    }

    @objc func reach(_ call: CAPPluginCall) {
        run(call) {
            guard let base = try? self.root(call.getString("tree")) else { return ["there": false] }
            var dir: ObjCBool = false
            return ["there": FileManager.default.fileExists(atPath: base.path, isDirectory: &dir) && dir.boolValue]
        }
    }

    @objc func forget(_ call: CAPPluginCall) {
        run(call) {
            let tree = call.getString("tree") ?? ""
            self.open.removeValue(forKey: tree)?.stopAccessingSecurityScopedResource()
            UserDefaults.standard.removeObject(forKey: FoldersPlugin.KEY + tree)
            return [:]
        }
    }

    // ---------- files ----------

    @objc func stat(_ call: CAPPluginCall) {
        run(call) {
            let url = try self.inside(try self.root(call.getString("tree")), call.getString("path"))
            var dir: ObjCBool = false
            guard FileManager.default.fileExists(atPath: url.path, isDirectory: &dir) else { return ["there": false] }
            if dir.boolValue { return ["there": true, "dir": true] }
            let size = (try? url.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0
            return ["there": true, "dir": false, "size": size]
        }
    }

    @objc func list(_ call: CAPPluginCall) {
        run(call) {
            let url = try self.inside(try self.root(call.getString("tree")), call.getString("path"))
            let keys: [URLResourceKey] = [.isDirectoryKey, .fileSizeKey]
            let items = try FileManager.default.contentsOfDirectory(at: url, includingPropertiesForKeys: keys, options: [])
            var entries: [[String: Any]] = []
            for item in items {
                let name = item.lastPathComponent
                if name.hasPrefix(".") { continue } // .DS_Store, an iCloud placeholder's own name, the system's files
                let v = try? item.resourceValues(forKeys: Set(keys))
                entries.append(["name": name, "dir": v?.isDirectory ?? false, "size": v?.fileSize ?? 0])
            }
            return ["entries": entries]
        }
    }

    @objc func read(_ call: CAPPluginCall) {
        run(call) {
            let url = try self.inside(try self.root(call.getString("tree")), call.getString("path"))
            self.here(url)
            return try self.coordinated(url, writing: false) { u in
                let h = try FileHandle(forReadingFrom: u)
                defer { try? h.close() }
                let size = Int(try h.seekToEnd())
                let from = max(0, call.getInt("from") ?? 0)
                let to = min(size, call.getInt("to") ?? size)
                if to - from > FoldersPlugin.MOST { throw Fail.say("at most 8 MiB in one call") }
                try h.seek(toOffset: UInt64(from))
                let data = to > from ? (try h.read(upToCount: to - from) ?? Data()) : Data()
                return ["data": data.base64EncodedString(), "size": size]
            }
        }
    }

    @objc func write(_ call: CAPPluginCall) {
        run(call) {
            let url = try self.inside(try self.root(call.getString("tree")), call.getString("path"))
            guard let data = Data(base64Encoded: call.getString("data") ?? "") else { throw Fail.say("the bytes came broken") }
            if data.count > FoldersPlugin.MOST { throw Fail.say("at most 8 MiB in one call") }
            let append = call.getBool("append") ?? false
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try self.coordinated(url, writing: true) { u in
                if append {
                    guard let h = try? FileHandle(forWritingTo: u) else { throw Fail.say("not there: \(u.lastPathComponent)") }
                    defer { try? h.close() }
                    _ = try h.seekToEnd()
                    try h.write(contentsOf: data)
                } else {
                    if FileManager.default.fileExists(atPath: u.path) { throw Fail.say("exists") } // never over a file that is there
                    try data.write(to: u, options: [.withoutOverwriting])
                }
            }
            return [:]
        }
    }

    @objc func folder(_ call: CAPPluginCall) {
        run(call) {
            let url = try self.inside(try self.root(call.getString("tree")), call.getString("path"))
            try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
            return [:]
        }
    }

    @objc func remove(_ call: CAPPluginCall) {
        run(call) {
            let base = try self.root(call.getString("tree"))
            let url = try self.inside(base, call.getString("path"))
            if url.standardizedFileURL == base.standardizedFileURL { throw Fail.say("the folder itself stays") }
            if FileManager.default.fileExists(atPath: url.path) { try self.coordinated(url, writing: true) { u in try FileManager.default.removeItem(at: u) } }
            return [:]
        }
    }

    // ---------- what iOS does not tell ----------

    @objc func volumes(_ call: CAPPluginCall) {
        #if targetEnvironment(macCatalyst)
        call.resolve(["volumes": FoldersPlugin.drives().map { ["id": $0.id, "label": $0.label] }])
        #else
        call.resolve(["volumes": []])
        #endif
    }

    #if targetEnvironment(macCatalyst)
    // ---------- the Mac: drives under /Volumes ----------
    struct Drive { let id: String; let label: String; let url: URL }
    private var watcher: DispatchSourceFileSystemObject?

    /** Every mounted drive but the Mac's own disk: its UUID as id (a stick keeps it across renames), else its folder name. */
    static func drives() -> [Drive] {
        let keys: Set<URLResourceKey> = [.volumeUUIDStringKey, .volumeLocalizedNameKey, .volumeIsRootFileSystemKey, .volumeIsBrowsableKey]
        let own = Set([URL(fileURLWithPath: "/"), URL(fileURLWithPath: NSHomeDirectory())].compactMap { try? $0.resourceValues(forKeys: [.volumeUUIDStringKey]).volumeUUIDString })
        let all = (try? FileManager.default.contentsOfDirectory(at: URL(fileURLWithPath: "/Volumes", isDirectory: true), includingPropertiesForKeys: Array(keys), options: [.skipsHiddenFiles])) ?? []
        return all.compactMap { url in
            guard url.resolvingSymlinksInPath().path != "/", let v = try? url.resourceValues(forKeys: keys) else { return nil }
            if v.volumeIsRootFileSystem == true || v.volumeIsBrowsable == false { return nil }
            if let id = v.volumeUUIDString, own.contains(id) { return nil } // a mount point not yet mounted lies on my own disk
            return Drive(id: v.volumeUUIDString ?? url.lastPathComponent, label: v.volumeLocalizedName ?? url.lastPathComponent, url: url)
        }
    }

    override public func load() {
        let fd = Darwin.open("/Volumes", O_EVTONLY)
        guard fd >= 0 else { return }
        let source = DispatchSource.makeFileSystemObjectSource(fileDescriptor: fd, eventMask: [.write, .link, .rename, .delete], queue: .main)
        source.setEventHandler { [weak self] in
            self?.notifyListeners("volumes", data: [:])
            DispatchQueue.main.asyncAfter(deadline: .now() + 2) { self?.notifyListeners("volumes", data: [:]) }
        }
        source.setCancelHandler { Darwin.close(fd) }
        source.resume()
        watcher = source
    }
    #endif

    @objc func lan(_ call: CAPPluginCall) { call.resolve([:]) }
    @objc func storage(_ call: CAPPluginCall) { call.resolve(["storage": []]) }
}
