// NearbyPlugin.java — Sign devices nearby find each other and connect without any network (30.11., user: „Verbindung
// ganz ohne Netz … seamless, nicht einzeln etwas aktivieren“; signclip/sign app/9-ui/near.js uses it).
//
//   Wi-Fi Aware (Android 8+, where the chip has it): every Sign device publishes and subscribes the service "sign" with
//               its tag (16 hex: who it is, from app/9-ui/near.js) and its name in the service info. A device found =
//               event "found". connect({ id }) asks it (a discovery message), both request a Wi-Fi Aware network, the
//               one asked listens on a port, the other connects: a TCP socket straight between the two phones, no
//               router, no hotspot, no internet. Frames: 4 bytes length, 1 byte kind (0 text, 1 bytes), payload.
//   Same Wi-Fi: the same Wi-Fi or one phone's hotspot, no internet needed (also with an iPhone): the service _sign._tcp is
//               registered and looked for (DNS-SD, as Bonjour does), tag and name in its TXT record. connect({ id })
//               opens a TCP socket to her port – bound to the Wi-Fi network, because a Wi-Fi without internet is not
//               the phone's default – and says who asks in a first frame (kind 2: tag, name); then the same frames.
//   Bluetooth LE: advertise the same tag (service data under SERVICE_UUID) and scan for it – finds Sign devices also
//               where Wi-Fi Aware is missing (older or cheaper chips, iPhones before iOS 26): event "found" with
//               via "ble" and its signal. Bluetooth carries no data here: found by BLE only = connect through a
//               shared network or the group's tide (near.js decides).
//   NFC:        SignTagService answers as an NFC tag (Type 4, NDEF) with the link set by setCard – another phone held
//               to this one reads it. While the app is in front, reader mode switches on and off with a random beat
//               (≈ 450 / 550 ms), so of two phones held together one reads while the other answers; a link read =
//               event "touched". When this phone's tag was read, "read" (so the touch counts as yes on both sides).
// start({ tag, label, card }) · stop() · connect({ id }) · send({ id, text | b64 }) · close({ id }) · state()
// events: found { id, tag, label, via: aware | lan | ble, rssi } · lost { id } · open { id, tag, asked, via } · message { id, text | b64 } ·
//         closed { id } · touched { url } · read {} · problem { what }
// Permissions: "nearby devices" (Android 12+: Bluetooth scan/advertise/connect; Android 13+: nearby Wi-Fi devices) –
// asked once by start(); before Android 13 Wi-Fi Aware needs location instead.
// Limits: Wi-Fi Aware: ≤ 255 bytes of service info, data paths per phone depend on the chip (often 1–2 at once) ·
// a connection uses the PSK derived from both tags (the payload is sealed again by near.js) · BLE: tag only, no data ·
// NFC: phones must touch (≈ 4 cm), screen on and unlocked; reader mode only while Sign is in front · two who connect
// to each other in the same moment close each other's socket (near.js lets only one of them start after a touch).
package org.signclip.signapp;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothManager;
import android.bluetooth.le.AdvertiseCallback;
import android.bluetooth.le.AdvertiseData;
import android.bluetooth.le.AdvertiseSettings;
import android.bluetooth.le.BluetoothLeAdvertiser;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.Context;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.net.wifi.aware.AttachCallback;
import android.net.wifi.aware.DiscoverySessionCallback;
import android.net.wifi.aware.PeerHandle;
import android.net.wifi.aware.PublishConfig;
import android.net.wifi.aware.PublishDiscoverySession;
import android.net.wifi.aware.SubscribeConfig;
import android.net.wifi.aware.SubscribeDiscoverySession;
import android.net.wifi.aware.WifiAwareManager;
import android.net.wifi.aware.WifiAwareNetworkInfo;
import android.net.wifi.aware.WifiAwareNetworkSpecifier;
import android.net.wifi.aware.WifiAwareSession;
import android.nfc.NdefMessage;
import android.nfc.NdefRecord;
import android.nfc.NfcAdapter;
import android.nfc.Tag;
import android.nfc.tech.Ndef;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelUuid;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.Random;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "Nearby", permissions = {
    @Permission(alias = "ble", strings = { Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_ADVERTISE, Manifest.permission.BLUETOOTH_CONNECT }),
    @Permission(alias = "wifi", strings = { Manifest.permission.NEARBY_WIFI_DEVICES }),
    @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION })
})
public class NearbyPlugin extends Plugin {
    static final String SERVICE = "sign";
    static final ParcelUuid SERVICE_UUID = ParcelUuid.fromString("7a1e0001-5199-4e2c-9b8a-516e5c11b001");
    static final int MAX_FRAME = 4 * 1024 * 1024;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService io = Executors.newCachedThreadPool();
    private final Random random = new Random();
    private String tag = "", label = "";
    private boolean running = false, reading = false;

    // ---------- Wi-Fi Aware ----------
    private WifiAwareSession aware;
    private PublishDiscoverySession pub;
    private SubscribeDiscoverySession sub;
    private final Map<String, Peer> peers = new ConcurrentHashMap<>(); // touched from the plugin's thread, the main thread and the finder's
    private int msgId = 1;

    static class Peer {
        String id, tag, label;
        PeerHandle viaSub, viaPub;
        ConnectivityManager.NetworkCallback callback;
        ServerSocket server;
        Socket socket;
        DataOutputStream out;
        boolean asked;
        InetAddress host; // same Wi-Fi: where her service listens
        int port;
    }

    @PluginMethod
    public void start(PluginCall call) {
        tag = call.getString("tag", "");
        label = call.getString("label", "");
        String card = call.getString("card", "");
        if (tag.isEmpty()) { call.reject("no tag"); return; }
        SignTagService.link = card; // the NFC tag answers with this link from now on
        if (!granted()) { requestPermissionForAliases(aliases(), call, "afterPermission"); return; }
        begin(call);
    }

    /** Android 13+: Bluetooth and nearby Wi-Fi devices · 12: Bluetooth, and location for Wi-Fi Aware · before: location. */
    private String[] aliases() { return Build.VERSION.SDK_INT >= 33 ? new String[] { "ble", "wifi" } : Build.VERSION.SDK_INT >= 31 ? new String[] { "ble", "location" } : new String[] { "location" }; }
    private boolean granted() {
        for (String a : aliases()) if (getPermissionState(a) != PermissionState.GRANTED) return false;
        return true;
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        if (!granted()) { emit("problem", new JSObject().put("what", "permission")); }
        begin(call); // what works without it (NFC) still starts
    }

    private void begin(PluginCall call) {
        running = true;
        JSObject r = new JSObject();
        r.put("aware", startAware());
        r.put("lan", startLan());
        r.put("ble", startBle());
        r.put("nfc", startNfc());
        call.resolve(r);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        running = false;
        stopNfc(); stopBle(); stopLan();
        for (Peer p : peers.values()) closePeer(p, false);
        peers.clear();
        if (pub != null) pub.close();
        if (sub != null) sub.close();
        if (aware != null) aware.close();
        pub = null; sub = null; aware = null;
        call.resolve();
    }

    @PluginMethod
    public void state(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        JSObject r = new JSObject();
        r.put("awareHardware", Build.VERSION.SDK_INT >= 26 && pm.hasSystemFeature(PackageManager.FEATURE_WIFI_AWARE));
        r.put("aware", aware != null);
        r.put("lan", lanServer != null);
        r.put("ble", advertiser != null);
        r.put("nfc", NfcAdapter.getDefaultAdapter(getContext()) != null && NfcAdapter.getDefaultAdapter(getContext()).isEnabled());
        r.put("permission", granted());
        call.resolve(r);
    }

    private boolean startAware() {
        if (Build.VERSION.SDK_INT < 26 || !getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_WIFI_AWARE)) return false;
        WifiAwareManager m = (WifiAwareManager) getContext().getSystemService(Context.WIFI_AWARE_SERVICE);
        if (m == null || !m.isAvailable()) return false;
        try {
            m.attach(new AttachCallback() {
                @Override public void onAttached(WifiAwareSession session) {
                    aware = session;
                    byte[] info = (tag + "\n" + label).getBytes(StandardCharsets.UTF_8);
                    if (info.length > 255) info = java.util.Arrays.copyOf(info, 255);
                    session.publish(new PublishConfig.Builder().setServiceName(SERVICE).setServiceSpecificInfo(info).build(), new DiscoverySessionCallback() {
                        @Override public void onPublishStarted(PublishDiscoverySession s) { pub = s; }
                        @Override public void onMessageReceived(PeerHandle peer, byte[] message) { asked(peer, new String(message, StandardCharsets.UTF_8)); }
                    }, main);
                    session.subscribe(new SubscribeConfig.Builder().setServiceName(SERVICE).build(), new DiscoverySessionCallback() {
                        @Override public void onSubscribeStarted(SubscribeDiscoverySession s) { sub = s; }
                        @Override public void onServiceDiscovered(PeerHandle peer, byte[] info, java.util.List<byte[]> filter) { discovered(peer, info); }
                        @Override public void onServiceLost(PeerHandle peer, int reason) { lost(peer); }
                    }, main);
                }
                @Override public void onAttachFailed() { emit("problem", new JSObject().put("what", "aware")); }
            }, main);
            return true;
        } catch (SecurityException e) { return false; }
    }

    private void discovered(PeerHandle handle, byte[] info) {
        String[] parts = new String(info == null ? new byte[0] : info, StandardCharsets.UTF_8).split("\n", 2);
        String t = parts[0];
        if (t.isEmpty() || t.equals(tag)) return;
        String id = "aware:" + t;
        Peer p = peers.get(id);
        if (p == null) { p = new Peer(); p.id = id; p.tag = t; peers.put(id, p); }
        p.viaSub = handle;
        p.label = parts.length > 1 ? parts[1] : "";
        emit("found", new JSObject().put("id", id).put("tag", t).put("label", p.label).put("via", "aware"));
    }

    private void lost(PeerHandle handle) {
        for (Peer p : peers.values()) if (handle.equals(p.viaSub) && p.socket == null) emit("lost", new JSObject().put("id", p.id));
    }

    /** The PSK of a connection: from both tags (sorted), so both sides know it without saying it. */
    private String pskOf(String a, String b) {
        try {
            String s = a.compareTo(b) < 0 ? a + b : b + a;
            byte[] h = MessageDigest.getInstance("SHA-256").digest(("sign-near " + s).getBytes(StandardCharsets.UTF_8));
            StringBuilder out = new StringBuilder();
            for (int i = 0; i < 16; i++) out.append(String.format("%02x", h[i]));
            return out.toString();
        } catch (Exception e) { return "sign-near-" + a + b; }
    }

    @PluginMethod
    public void connect(PluginCall call) {
        Peer p = peers.get(call.getString("id", ""));
        if (p != null && p.id.startsWith("lan:")) { connectLan(p, call); return; }
        if (p == null || p.viaSub == null || sub == null || Build.VERSION.SDK_INT < 29) { call.reject("not reachable"); return; }
        if (p.socket != null) { call.resolve(); return; }
        sub.sendMessage(p.viaSub, msgId++, ("c " + tag).getBytes(StandardCharsets.UTF_8)); // "connect to me": she listens
        WifiAwareNetworkSpecifier spec = new WifiAwareNetworkSpecifier.Builder(sub, p.viaSub).setPskPassphrase(pskOf(tag, p.tag)).build();
        request(p, spec, false);
        call.resolve();
    }

    /** She asked to connect: listen on a port, request the network for her. */
    private void asked(PeerHandle handle, String message) {
        if (!message.startsWith("c ") || pub == null || Build.VERSION.SDK_INT < 29) return;
        String t = message.substring(2).trim(), id = "aware:" + t;
        Peer p = peers.get(id);
        if (p == null) { p = new Peer(); p.id = id; p.tag = t; peers.put(id, p); }
        if (p.server != null || p.socket != null) return;
        p.viaPub = handle; p.asked = true;
        try {
            p.server = new ServerSocket(0);
            final Peer q = p;
            io.execute(() -> { try { Socket s = q.server.accept(); opened(q, s, true); } catch (Exception e) { /* closed */ } });
            WifiAwareNetworkSpecifier spec = new WifiAwareNetworkSpecifier.Builder(pub, handle).setPskPassphrase(pskOf(tag, t)).setPort(p.server.getLocalPort()).build();
            request(p, spec, true);
        } catch (Exception e) { emit("problem", new JSObject().put("what", "listen")); }
    }

    private void request(Peer p, WifiAwareNetworkSpecifier spec, boolean listening) {
        ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        NetworkRequest req = new NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI_AWARE).setNetworkSpecifier(spec).build();
        p.callback = new ConnectivityManager.NetworkCallback() {
            @Override public void onCapabilitiesChanged(Network network, NetworkCapabilities caps) {
                if (listening || p.socket != null || Build.VERSION.SDK_INT < 29) return;
                if (!(caps.getTransportInfo() instanceof WifiAwareNetworkInfo)) return;
                WifiAwareNetworkInfo info = (WifiAwareNetworkInfo) caps.getTransportInfo();
                Inet6Address addr = info.getPeerIpv6Addr();
                int port = info.getPort();
                if (addr == null || port <= 0) return;
                io.execute(() -> { try { opened(p, network.getSocketFactory().createSocket(addr, port), false); } catch (Exception e) { emit("problem", new JSObject().put("what", "socket")); } });
            }
            @Override public void onLost(Network network) { closePeer(p, true); }
            @Override public void onUnavailable() { emit("problem", new JSObject().put("what", "unavailable")); }
        };
        cm.requestNetwork(req, p.callback, 15000);
    }

    private void opened(Peer p, Socket s, boolean asked) throws Exception {
        synchronized (p) {
            if (p.socket != null) { s.close(); return; }
            p.socket = s; p.out = new DataOutputStream(s.getOutputStream());
        }
        emit("open", new JSObject().put("id", p.id).put("tag", p.tag).put("label", p.label == null ? "" : p.label).put("asked", asked).put("via", p.id.startsWith("lan:") ? "lan" : "aware"));
        DataInputStream in = new DataInputStream(s.getInputStream());
        try {
            while (true) {
                int n = in.readInt(), kind = in.readByte();
                if (n < 0 || n > MAX_FRAME) break;
                byte[] b = new byte[n];
                in.readFully(b);
                JSObject m = new JSObject().put("id", p.id);
                if (kind == 0) m.put("text", new String(b, StandardCharsets.UTF_8)); else m.put("b64", Base64.encodeToString(b, Base64.NO_WRAP));
                emit("message", m);
            }
        } catch (Exception e) { /* gone */ }
        closePeer(p, true);
    }

    @PluginMethod
    public void send(PluginCall call) {
        Peer p = peers.get(call.getString("id", ""));
        if (p == null || p.out == null) { call.reject("not open"); return; }
        String text = call.getString("text", null), b64 = call.getString("b64", null);
        byte[] b = text != null ? text.getBytes(StandardCharsets.UTF_8) : Base64.decode(b64 == null ? "" : b64, Base64.DEFAULT);
        io.execute(() -> {
            try { synchronized (p.out) { p.out.writeInt(b.length); p.out.writeByte(text != null ? 0 : 1); p.out.write(b); p.out.flush(); } call.resolve(); }
            catch (Exception e) { call.reject("send failed"); closePeer(p, true); }
        });
    }

    @PluginMethod
    public void close(PluginCall call) {
        Peer p = peers.get(call.getString("id", ""));
        if (p != null) closePeer(p, false);
        call.resolve();
    }

    private void closePeer(Peer p, boolean tell) {
        try { if (p.socket != null) p.socket.close(); } catch (Exception e) { /* closed */ }
        try { if (p.server != null) p.server.close(); } catch (Exception e) { /* closed */ }
        try { if (p.callback != null) ((ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE)).unregisterNetworkCallback(p.callback); } catch (Exception e) { /* gone */ }
        boolean was = p.socket != null;
        p.socket = null; p.server = null; p.out = null; p.callback = null; p.asked = false;
        if (tell && was) emit("closed", new JSObject().put("id", p.id));
    }

    // ---------- the same Wi-Fi or a phone's hotspot (no internet needed): found by DNS-SD, a TCP socket ----------
    static final String LAN_TYPE = "_sign._tcp";
    private NsdManager nsd;
    private ServerSocket lanServer;
    private NsdManager.RegistrationListener registered;
    private NsdManager.DiscoveryListener discovering;
    private final Map<String, String> lanNames = new ConcurrentHashMap<>(); // service name → tag, to say who is gone

    private boolean startLan() {
        stopLan();
        try {
            nsd = (NsdManager) getContext().getSystemService(Context.NSD_SERVICE);
            if (nsd == null) return false;
            final ServerSocket server = new ServerSocket(0);
            lanServer = server;
            io.execute(() -> { while (!server.isClosed()) { try { final Socket s = server.accept(); io.execute(() -> accepted(s)); } catch (Exception e) { break; } } });
            NsdServiceInfo info = new NsdServiceInfo();
            info.setServiceName("sign-" + tag); info.setServiceType(LAN_TYPE); info.setPort(server.getLocalPort());
            info.setAttribute("tag", tag); info.setAttribute("label", label.length() > 40 ? label.substring(0, 40) : label);
            registered = new NsdManager.RegistrationListener() {
                @Override public void onServiceRegistered(NsdServiceInfo i) { }
                @Override public void onRegistrationFailed(NsdServiceInfo i, int code) { emit("problem", new JSObject().put("what", "lan-register")); }
                @Override public void onServiceUnregistered(NsdServiceInfo i) { }
                @Override public void onUnregistrationFailed(NsdServiceInfo i, int code) { }
            };
            nsd.registerService(info, NsdManager.PROTOCOL_DNS_SD, registered);
            discovering = new NsdManager.DiscoveryListener() {
                @Override public void onDiscoveryStarted(String type) { }
                @Override public void onDiscoveryStopped(String type) { }
                @Override public void onStartDiscoveryFailed(String type, int code) { emit("problem", new JSObject().put("what", "lan-discover")); }
                @Override public void onStopDiscoveryFailed(String type, int code) { }
                @Override public void onServiceFound(NsdServiceInfo s) { if (s.getServiceName() != null && !s.getServiceName().startsWith("sign-" + tag)) resolve(s, 0); }
                @Override public void onServiceLost(NsdServiceInfo s) {
                    String t = s.getServiceName() == null ? null : lanNames.remove(s.getServiceName());
                    Peer p = t == null ? null : peers.get("lan:" + t);
                    if (p != null && p.socket == null) emit("lost", new JSObject().put("id", p.id));
                }
            };
            nsd.discoverServices(LAN_TYPE, NsdManager.PROTOCOL_DNS_SD, discovering);
            return true;
        } catch (Exception e) { return false; }
    }

    /** Her address, port and TXT record. Older Android resolves one at a time: asked again after a moment. */
    private void resolve(NsdServiceInfo s, int tries) {
        try {
            nsd.resolveService(s, new NsdManager.ResolveListener() {
                @Override public void onResolveFailed(NsdServiceInfo i, int code) { if (code == NsdManager.FAILURE_ALREADY_ACTIVE && tries < 8 && running) main.postDelayed(() -> resolve(s, tries + 1), 300); }
                @Override public void onServiceResolved(NsdServiceInfo i) {
                    byte[] t = i.getAttributes().get("tag"), l = i.getAttributes().get("label");
                    String her = t == null ? "" : new String(t, StandardCharsets.UTF_8);
                    if (!her.matches("[0-9a-f]{16}") || her.equals(tag) || i.getHost() == null) return;
                    String id = "lan:" + her;
                    Peer p = peers.get(id);
                    if (p == null) { p = new Peer(); p.id = id; p.tag = her; peers.put(id, p); }
                    p.host = i.getHost(); p.port = i.getPort(); p.label = l == null ? "" : new String(l, StandardCharsets.UTF_8);
                    lanNames.put(i.getServiceName(), her);
                    emit("found", new JSObject().put("id", id).put("tag", her).put("label", p.label).put("via", "lan"));
                }
            });
        } catch (Exception e) { /* stopped meanwhile */ }
    }

    private void connectLan(Peer p, PluginCall call) {
        if (p.socket != null) { call.resolve(); return; }
        if (p.host == null || p.port <= 0) { call.reject("not reachable"); return; }
        io.execute(() -> {
            Socket s;
            try {
                s = lanSocket(p.host, p.port);
                byte[] who = (tag + "\n" + label).getBytes(StandardCharsets.UTF_8);
                DataOutputStream o = new DataOutputStream(s.getOutputStream());
                o.writeInt(who.length); o.writeByte(2); o.write(who); o.flush(); // who asks: she learns my tag before anything else
            } catch (Exception e) { call.reject("not reachable"); return; }
            call.resolve();
            try { opened(p, s, false); } catch (Exception e) { closePeer(p, true); }
        });
    }

    /** A Wi-Fi without internet is not the phone's default network: the socket is bound to it, else it would go out over mobile data. */
    private Socket lanSocket(InetAddress host, int port) throws Exception {
        ConnectivityManager cm = (ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE);
        try {
            for (Network n : cm.getAllNetworks()) {
                NetworkCapabilities c = cm.getNetworkCapabilities(n);
                if (c == null || !c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) continue;
                Socket s = new Socket();
                n.bindSocket(s);
                s.connect(new InetSocketAddress(host, port), 4000);
                return s;
            }
        } catch (Exception e) { /* not through a Wi-Fi network (this phone is the hotspot itself): plainly */ }
        Socket s = new Socket();
        s.connect(new InetSocketAddress(host, port), 4000);
        return s;
    }

    /** Someone connected to my port: her first frame says who (kind 2: tag, name). */
    private void accepted(Socket s) {
        try {
            s.setSoTimeout(5000);
            DataInputStream in = new DataInputStream(s.getInputStream());
            int n = in.readInt(), kind = in.readByte();
            if (n <= 0 || n > 400 || kind != 2) { s.close(); return; }
            byte[] b = new byte[n];
            in.readFully(b);
            s.setSoTimeout(0);
            String[] parts = new String(b, StandardCharsets.UTF_8).split("\n", 2);
            String her = parts[0].trim();
            if (!her.matches("[0-9a-f]{16}") || her.equals(tag)) { s.close(); return; }
            String id = "lan:" + her;
            Peer p = peers.get(id);
            if (p == null) { p = new Peer(); p.id = id; p.tag = her; peers.put(id, p); }
            if (p.label == null || p.label.isEmpty()) p.label = parts.length > 1 ? parts[1] : "";
            opened(p, s, true);
        } catch (Exception e) { try { s.close(); } catch (Exception x) { /* closed */ } }
    }

    private void stopLan() {
        try { if (nsd != null && registered != null) nsd.unregisterService(registered); } catch (Exception e) { /* not registered */ }
        try { if (nsd != null && discovering != null) nsd.stopServiceDiscovery(discovering); } catch (Exception e) { /* not looking */ }
        try { if (lanServer != null) lanServer.close(); } catch (Exception e) { /* closed */ }
        registered = null; discovering = null; lanServer = null; lanNames.clear();
    }

    // ---------- Bluetooth LE: finding only ----------
    private BluetoothLeAdvertiser advertiser;
    private BluetoothLeScanner scanner;
    private final AdvertiseCallback advertised = new AdvertiseCallback() { @Override public void onStartFailure(int code) { advertiser = null; } };
    private final ScanCallback scanned = new ScanCallback() {
        @Override public void onScanResult(int type, ScanResult r) {
            if (r.getScanRecord() == null) return;
            byte[] d = r.getScanRecord().getServiceData(SERVICE_UUID);
            String t = d != null ? hex(d) : null;
            if (t == null) { String name = r.getScanRecord().getDeviceName(); if (name != null && name.startsWith("S:")) t = name.substring(2); } // an iPhone puts its tag into its name
            if (t == null || t.equals(tag)) return;
            emit("found", new JSObject().put("id", "ble:" + t).put("tag", t).put("via", "ble").put("rssi", r.getRssi()));
        }
    };

    private boolean startBle() {
        try {
            BluetoothManager bm = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
            BluetoothAdapter a = bm == null ? null : bm.getAdapter();
            if (a == null || !a.isEnabled()) return false;
            advertiser = a.getBluetoothLeAdvertiser();
            scanner = a.getBluetoothLeScanner();
            if (advertiser != null) advertiser.startAdvertising(new AdvertiseSettings.Builder().setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_BALANCED).setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_MEDIUM).setConnectable(false).build(),
                new AdvertiseData.Builder().addServiceUuid(SERVICE_UUID).addServiceData(SERVICE_UUID, unhex(tag)).build(), advertised);
            if (scanner != null) scanner.startScan(java.util.Collections.singletonList(new ScanFilter.Builder().setServiceUuid(SERVICE_UUID).build()), new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_BALANCED).build(), scanned);
            return advertiser != null || scanner != null;
        } catch (SecurityException e) { return false; }
    }

    private void stopBle() {
        try { if (advertiser != null) advertiser.stopAdvertising(advertised); if (scanner != null) scanner.stopScan(scanned); } catch (SecurityException e) { /* off */ }
        advertiser = null; scanner = null;
    }

    static String hex(byte[] b) { StringBuilder s = new StringBuilder(); for (byte x : b) s.append(String.format("%02x", x)); return s.toString(); }
    static byte[] unhex(String s) { int n = Math.min(8, s.length() / 2); byte[] b = new byte[n]; for (int i = 0; i < n; i++) b[i] = (byte) Integer.parseInt(s.substring(2 * i, 2 * i + 2), 16); return b; }

    // ---------- NFC: answer as a tag, read the other's ----------
    private final Runnable beat = new Runnable() {
        @Override public void run() {
            if (!running || getActivity() == null) return;
            NfcAdapter nfc = NfcAdapter.getDefaultAdapter(getContext());
            if (nfc == null || !nfc.isEnabled()) return;
            try {
                if (reading) { nfc.disableReaderMode(getActivity()); reading = false; } // answer as a tag for a while
                else {
                    nfc.enableReaderMode(getActivity(), NearbyPlugin.this::tagSeen, NfcAdapter.FLAG_READER_NFC_A | NfcAdapter.FLAG_READER_SKIP_NDEF_CHECK | NfcAdapter.FLAG_READER_NO_PLATFORM_SOUNDS, null);
                    reading = true;
                }
            } catch (Exception e) { /* activity gone */ }
            main.postDelayed(this, 350 + random.nextInt(300));
        }
    };

    private boolean startNfc() {
        NfcAdapter nfc = NfcAdapter.getDefaultAdapter(getContext());
        SignTagService.onRead = () -> emit("read", new JSObject());
        if (nfc == null || !nfc.isEnabled()) return false;
        main.removeCallbacks(beat);
        main.post(beat);
        return true;
    }

    private void stopNfc() {
        main.removeCallbacks(beat);
        try { NfcAdapter nfc = NfcAdapter.getDefaultAdapter(getContext()); if (nfc != null && reading && getActivity() != null) nfc.disableReaderMode(getActivity()); } catch (Exception e) { /* off */ }
        reading = false;
    }

    @Override protected void handleOnPause() { main.removeCallbacks(beat); try { NfcAdapter nfc = NfcAdapter.getDefaultAdapter(getContext()); if (nfc != null && reading) nfc.disableReaderMode(getActivity()); } catch (Exception e) { /* off */ } reading = false; }
    @Override protected void handleOnResume() { if (running) { main.removeCallbacks(beat); main.post(beat); } }

    private void tagSeen(Tag t) {
        try {
            Ndef ndef = Ndef.get(t);
            if (ndef == null) return;
            ndef.connect();
            NdefMessage m = ndef.getNdefMessage();
            ndef.close();
            if (m == null) return;
            for (NdefRecord r : m.getRecords()) {
                android.net.Uri u = r.toUri();
                if (u != null) { emit("touched", new JSObject().put("url", u.toString())); return; }
            }
        } catch (Exception e) { /* moved away */ }
    }

    private void emit(String event, JSObject data) { main.post(() -> notifyListeners(event, data)); }
}
