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
//   Paired (Wi-Fi Aware 4.0, Android 14+ on hardware that can pair – the way to an iPhone with iOS 26, which talks
//               to nobody unpaired): pair({}) subscribes to the service _sign._tcp. An iPhone showing its pairing sheet
//               is found, asked to show its PIN (bootstrapping), the PIN is typed into a dialog here, the two pair
//               (PASN). Then a secured data path, a TCP socket to her port, and both say who they are in a first
//               frame (kind 2). Paired once, she is found again by herself: "found" with via "aware".
//               COMPILED ONLY: no phone has run this; reports in Apple's forum say pairing with Android often fails.
//   Android ↔ iPhone, no shared network (01.12., user: „Baue“): link({ id: "ble:<tag>" }) on a bubble found by
//               Bluetooth only. A GATT server offers: PSM (my L2CAP channel) and HOT (my hotspot – read = this phone
//               opens its own hotspot, LocalOnlyHotspot, no internet, nothing to switch on; answer: name, password,
//               address, my TCP port, my tag). Tapping: read her PSM, open the L2CAP channel – the Bluetooth link,
//               words and takes, ≈ 0.2–1 Mbit/s (via "ble"); is she an iPhone (she offers INVITE), open my hotspot
//               and write it into INVITE: she joins and dials my TCP port – the fast link (via "lan"). Tapped by an
//               iPhone: she reads PSM and HOT and does the same from her side. Who tapped is the one who asked.
//               COMPILED ONLY: no phone has run this. Before Android 13 the hotspot needs location switched on.
//   Bluetooth LE: advertise the same tag (service data under SERVICE_UUID) and scan for it – finds Sign devices also
//               where Wi-Fi Aware is missing (older or cheaper chips, iPhones before iOS 26): event "found" with
//               via "ble" and its signal. Bluetooth carries no data here: found by BLE only = connect through a
//               shared network or the group's tide (near.js decides).
//   NFC:        SignTagService answers as an NFC tag (Type 4, NDEF) with the link set by setCard – another phone held
//               to this one reads it. While the app is in front, reader mode switches on and off with a random beat
//               (≈ 450 / 550 ms), so of two phones held together one reads while the other answers; a link read =
//               event "touched". When this phone's tag was read, "read" (so the touch counts as yes on both sides).
// start({ tag, label, nearcard }) · stop() · connect({ id }) · send({ id, text | b64 }) · close({ id }) · state() · pair() · link({ id })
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
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattServer;
import android.bluetooth.BluetoothGattServerCallback;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.BluetoothServerSocket;
import android.bluetooth.BluetoothSocket;
import android.net.wifi.WifiManager;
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
import android.net.wifi.aware.AwarePairingConfig;
import android.net.wifi.aware.Characteristics;
import android.net.wifi.aware.ServiceDiscoveryInfo;
import android.net.wifi.aware.WifiAwareDataPathSecurityConfig;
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
        java.io.Closeable link; // what carries her now: the TCP socket or the Bluetooth link
        DataOutputStream out;
        boolean asked;
        InetAddress host; // same Wi-Fi: where her service listens
        int port;
        String alias; // paired (Wi-Fi Aware 4.0): the name her pairing is kept under
        boolean joining;
    }

    @PluginMethod
    public void start(PluginCall call) {
        tag = call.getString("tag", "");
        label = call.getString("label", "");
        String nearcard = call.getString("nearcard", "");
        if (tag.isEmpty()) { call.reject("no tag"); return; }
        SignTagService.link = nearcard; // the NFC tag answers with my nearcard (a #near= link) from now on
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
        boolean nfc = startNfc();
        r.put("nfc", nfc);
        r.put("nearcard", nfc); // this phone can be read: near.js lets the smaller tag connect first after a touch
        r.put("pair", canPair());
        r.put("link", startLink());
        call.resolve(r);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        running = false;
        stopNfc(); stopLink(); stopBle(); stopLan();
        for (Peer p : peers.values()) closePeer(p, false);
        peers.clear();
        if (pub != null) pub.close();
        if (sub != null) sub.close();
        if (pairSub != null) pairSub.close();
        if (aware != null) aware.close();
        pub = null; sub = null; pairSub = null; aware = null; pairing = 0;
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
                    if (canPair() && !kept().getAll().isEmpty()) subscribePaired(); // someone was paired before: she is looked for by herself
                }
                @Override public void onAttachFailed() { emit("problem", new JSObject().put("what", "aware")); }
            }, main);
            return true;
        } catch (SecurityException e) { return false; }
    }

    // ---------- paired (Wi-Fi Aware 4.0): the way to an iPhone. Compiled only – see the head of this file ----------
    static final String PAIR_SERVICE = "_sign._tcp";
    static final long PAIR_MS = 120_000; // after pair(): how long someone unpaired who is found is asked for her PIN
    private SubscribeDiscoverySession pairSub;
    private long pairing; // until when
    private final java.util.Set<PeerHandle> asking = java.util.Collections.newSetFromMap(new ConcurrentHashMap<PeerHandle, Boolean>());

    /** alias of a paired device → her tag, learnt at the first connection. */
    private android.content.SharedPreferences kept() { return getContext().getSharedPreferences("sign.nearby.paired", Context.MODE_PRIVATE); }

    private boolean canPair() {
        if (Build.VERSION.SDK_INT < 34 || !getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_WIFI_AWARE)) return false;
        try {
            WifiAwareManager m = (WifiAwareManager) getContext().getSystemService(Context.WIFI_AWARE_SERVICE);
            Characteristics c = m == null ? null : m.getCharacteristics();
            return c != null && c.isAwarePairingSupported();
        } catch (Exception e) { return false; }
    }

    /** The tap on someone found by Bluetooth only: for PAIR_MS, whoever shows a pairing sheet nearby is asked for her PIN. */
    @PluginMethod
    public void pair(PluginCall call) {
        if (!running || aware == null || !canPair()) { call.reject("not supported"); return; }
        pairing = System.currentTimeMillis() + PAIR_MS;
        main.post(() -> { if (pairSub != null) { pairSub.close(); pairSub = null; } subscribePaired(); }); // anew: who is there already is discovered again
        call.resolve();
    }

    @android.annotation.TargetApi(34)
    private void subscribePaired() {
        if (aware == null || pairSub != null) return;
        try {
            AwarePairingConfig how = new AwarePairingConfig.Builder().setPairingSetupEnabled(true).setPairingVerificationEnabled(true).setPairingCacheEnabled(true)
                .setBootstrappingMethods(AwarePairingConfig.PAIRING_BOOTSTRAPPING_PIN_CODE_KEYPAD).build();
            aware.subscribe(new SubscribeConfig.Builder().setServiceName(PAIR_SERVICE).setPairingConfig(how).build(), new DiscoverySessionCallback() {
                @Override public void onSubscribeStarted(SubscribeDiscoverySession s) { pairSub = s; }
                @Override public void onServiceDiscovered(ServiceDiscoveryInfo info) { pairedFound(info.getPeerHandle(), info.getPairedAlias()); }
                @Override public void onBootstrappingSucceeded(PeerHandle peer, int method) { askPin(peer); } // her phone shows the PIN now
                @Override public void onBootstrappingFailed(PeerHandle peer) { asking.remove(peer); emit("problem", new JSObject().put("what", "pair-bootstrap")); }
                @Override public void onPairingSetupSucceeded(PeerHandle peer, String alias) { asking.remove(peer); connectPaired(peer, alias); }
                @Override public void onPairingSetupFailed(PeerHandle peer) { asking.remove(peer); emit("problem", new JSObject().put("what", "pair-setup")); }
                @Override public void onPairingVerificationSucceed(PeerHandle peer, String alias) { pairedFound(peer, alias); }
                @Override public void onPairingVerificationFailed(PeerHandle peer) { emit("problem", new JSObject().put("what", "pair-verify")); }
                @Override public void onServiceLost(PeerHandle peer, int reason) { lost(peer); }
            }, main);
        } catch (Exception e) { emit("problem", new JSObject().put("what", "pair-subscribe")); }
    }

    /** Someone publishing _sign._tcp. Paired before and her tag known = found; unpaired while pair() runs = asked for her PIN. */
    @android.annotation.TargetApi(34)
    private void pairedFound(PeerHandle peer, String alias) {
        if (alias != null) {
            String t = kept().getString(alias, "");
            if (t.isEmpty()) { if (System.currentTimeMillis() < pairing) connectPaired(peer, alias); return; } // paired, never connected: now, to learn who she is
            Peer p = pairedPeer(t, alias, peer);
            emit("found", new JSObject().put("id", p.id).put("tag", t).put("label", p.label == null ? "" : p.label).put("via", "aware"));
            return;
        }
        if (System.currentTimeMillis() >= pairing || pairSub == null || !asking.add(peer)) return;
        try { pairSub.initiateBootstrappingRequest(peer, AwarePairingConfig.PAIRING_BOOTSTRAPPING_PIN_CODE_KEYPAD); }
        catch (Exception e) { asking.remove(peer); emit("problem", new JSObject().put("what", "pair-bootstrap")); }
    }

    private Peer pairedPeer(String t, String alias, PeerHandle handle) {
        String id = "awp:" + t;
        Peer p = peers.get(id);
        if (p == null) { p = new Peer(); p.id = id; p.tag = t; peers.put(id, p); }
        p.viaSub = handle; p.alias = alias;
        return p;
    }

    /** Her phone shows a PIN: typed here, then the two pair. */
    @android.annotation.TargetApi(34)
    private void askPin(PeerHandle peer) {
        android.app.Activity a = getActivity();
        if (a == null || pairSub == null) { asking.remove(peer); return; }
        a.runOnUiThread(() -> {
            final android.widget.EditText field = new android.widget.EditText(a);
            field.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
            new android.app.AlertDialog.Builder(a).setTitle("PIN").setView(field)
                .setPositiveButton(android.R.string.ok, (d, w) -> {
                    String pin = field.getText().toString().trim(), alias = "sign-" + Long.toString(System.nanoTime(), 36);
                    try { pairSub.initiatePairingRequest(peer, alias, Characteristics.WIFI_AWARE_CIPHER_SUITE_NCS_PK_PASN_128, pin); }
                    catch (Exception e) { asking.remove(peer); emit("problem", new JSObject().put("what", "pair-setup")); }
                })
                .setNegativeButton(android.R.string.cancel, (d, w) -> asking.remove(peer))
                .setOnCancelListener((d) -> asking.remove(peer)).show();
        });
    }

    /** A secured data path to someone paired, then a socket; both say who they are first (her tag is not known before). */
    @android.annotation.TargetApi(34)
    private void connectPaired(PeerHandle peer, String alias) {
        if (pairSub == null) return;
        String t = kept().getString(alias, "");
        Peer p = t.isEmpty() ? new Peer() : pairedPeer(t, alias, peer);
        if (t.isEmpty()) { p.id = "awp:" + alias; p.viaSub = peer; p.alias = alias; }
        if (p.socket != null || p.callback != null) return;
        WifiAwareNetworkSpecifier.Builder spec = new WifiAwareNetworkSpecifier.Builder(pairSub, peer);
        try { spec.setDataPathSecurityConfig(new WifiAwareDataPathSecurityConfig.Builder(Characteristics.WIFI_AWARE_CIPHER_SUITE_NCS_PK_PASN_128).build()); }
        catch (Exception e) { /* this phone wants no security named for someone paired: the pairing's own key is taken */ }
        request(p, spec.build(), false);
    }

    /** The socket to someone paired stands: my frame of who I am, hers back – then she is a peer like any other. */
    private void openedPaired(Peer p, Socket s) throws Exception {
        synchronized (p) { if (p.socket != null || p.joining) { s.close(); return; } p.joining = true; } // the network says more than once that it stands: one socket
        try { helloPaired(p, s); } finally { p.joining = false; }
    }

    private void helloPaired(Peer p, Socket s) throws Exception {
        s.setSoTimeout(8000);
        byte[] who = (tag + "\n" + label).getBytes(StandardCharsets.UTF_8);
        DataOutputStream o = new DataOutputStream(s.getOutputStream());
        o.writeInt(who.length); o.writeByte(2); o.write(who); o.flush();
        DataInputStream in = new DataInputStream(s.getInputStream());
        int n = in.readInt(), kind = in.readByte();
        if (n <= 0 || n > 400 || kind != 2) { s.close(); throw new java.io.IOException("no hello"); }
        byte[] b = new byte[n];
        in.readFully(b);
        s.setSoTimeout(0);
        String[] parts = new String(b, StandardCharsets.UTF_8).split("\n", 2);
        String her = parts[0].trim();
        if (!her.matches("[0-9a-f]{16}") || her.equals(tag)) { s.close(); throw new java.io.IOException("no tag"); }
        if (p.alias != null) kept().edit().putString(p.alias, her).apply();
        p.id = "awp:" + her; p.tag = her; p.label = parts.length > 1 ? parts[1] : "";
        peers.put(p.id, p);
        emit("found", new JSObject().put("id", p.id).put("tag", her).put("label", p.label).put("via", "aware"));
        opened(p, s, false);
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
        if (p != null && p.id.startsWith("awp:")) { // paired: the secured data path
            if (p.socket == null && p.viaSub != null && p.alias != null && Build.VERSION.SDK_INT >= 34) { final Peer q = p; main.post(() -> connectPaired(q.viaSub, q.alias)); }
            call.resolve(); return;
        }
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
                io.execute(() -> { try { Socket s = network.getSocketFactory().createSocket(addr, port); if (p.alias != null) openedPaired(p, s); else opened(p, s, false); } catch (Exception e) { emit("problem", new JSObject().put("what", "socket")); } });
            }
            @Override public void onLost(Network network) { closePeer(p, true); }
            @Override public void onUnavailable() { emit("problem", new JSObject().put("what", "unavailable")); }
        };
        cm.requestNetwork(req, p.callback, 15000);
    }

    private void opened(Peer p, Socket s, boolean asked) throws Exception {
        synchronized (p) { if (p.link != null) { s.close(); return; } p.socket = s; }
        openedStream(p, s, s.getInputStream(), s.getOutputStream(), asked, p.id.startsWith("lan:") ? "lan" : "aware");
    }

    /** A link stands (TCP or Bluetooth): frames in until it ends. */
    private void openedStream(Peer p, java.io.Closeable c, java.io.InputStream ins, java.io.OutputStream os, boolean asked, String via) throws Exception {
        synchronized (p) {
            if (p.link != null && p.link != p.socket) { c.close(); return; }
            p.link = c; p.out = new DataOutputStream(new java.io.BufferedOutputStream(os, 16384));
        }
        emit("open", new JSObject().put("id", p.id).put("tag", p.tag).put("label", p.label == null ? "" : p.label).put("asked", asked).put("via", via));
        DataInputStream in = new DataInputStream(ins);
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
        try { if (p.link != null) p.link.close(); } catch (Exception e) { /* closed */ }
        try { if (p.server != null) p.server.close(); } catch (Exception e) { /* closed */ }
        try { if (p.callback != null) ((ConnectivityManager) getContext().getSystemService(Context.CONNECTIVITY_SERVICE)).unregisterNetworkCallback(p.callback); } catch (Exception e) { /* gone */ }
        boolean was = p.socket != null || p.link != null;
        p.socket = null; p.link = null; p.server = null; p.out = null; p.callback = null; p.asked = false;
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
            opened(p, s, !invited.remove(her)); // I tapped her and gave her my hotspot: I asked, she is not to ask me
        } catch (Exception e) { try { s.close(); } catch (Exception x) { /* closed */ } }
    }

    private void stopLan() {
        try { if (nsd != null && registered != null) nsd.unregisterService(registered); } catch (Exception e) { /* not registered */ }
        try { if (nsd != null && discovering != null) nsd.stopServiceDiscovery(discovering); } catch (Exception e) { /* not looking */ }
        try { if (lanServer != null) lanServer.close(); } catch (Exception e) { /* closed */ }
        registered = null; discovering = null; lanServer = null; lanNames.clear();
    }

    // ---------- Android ↔ iPhone: Bluetooth link and my hotspot. Compiled only – see the head of this file ----------
    static final UUID HOT_UUID = UUID.fromString("7a1e0002-5199-4e2c-9b8a-516e5c11b001");
    static final UUID PSM_UUID = UUID.fromString("7a1e0003-5199-4e2c-9b8a-516e5c11b001");
    static final UUID INVITE_UUID = UUID.fromString("7a1e0004-5199-4e2c-9b8a-516e5c11b001");
    private final Map<String, BluetoothDevice> bleDevices = new ConcurrentHashMap<>(); // tag → found by Bluetooth
    private final java.util.Set<String> invited = java.util.Collections.newSetFromMap(new ConcurrentHashMap<String, Boolean>()); // tags I gave my hotspot
    private BluetoothGattServer gattServer;
    private BluetoothServerSocket l2Server;
    private int l2Psm;
    private WifiManager.LocalOnlyHotspotReservation hotspot;
    private volatile byte[] hotValue; // what HOT answers once my hotspot stands
    private final java.util.List<Runnable> hotWaiting = new java.util.ArrayList<>();

    private boolean startLink() {
        try {
            BluetoothManager bm = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
            BluetoothAdapter a = bm == null ? null : bm.getAdapter();
            if (a == null || !a.isEnabled()) return false;
            gattServer = bm.openGattServer(getContext(), new BluetoothGattServerCallback() {
                @Override public void onCharacteristicReadRequest(BluetoothDevice d, int req, int offset, BluetoothGattCharacteristic ch) {
                    if (PSM_UUID.equals(ch.getUuid())) { answer(d, req, offset, (l2Psm + "\n" + tag).getBytes(StandardCharsets.UTF_8)); return; }
                    if (HOT_UUID.equals(ch.getUuid())) { ensureHotspot(() -> answer(d, req, offset, hotValue)); return; }
                    try { gattServer.sendResponse(d, req, BluetoothGatt.GATT_FAILURE, offset, null); } catch (SecurityException e) { /* gone */ }
                }
            });
            BluetoothGattService svc = new BluetoothGattService(SERVICE_UUID.getUuid(), BluetoothGattService.SERVICE_TYPE_PRIMARY);
            svc.addCharacteristic(new BluetoothGattCharacteristic(PSM_UUID, BluetoothGattCharacteristic.PROPERTY_READ, BluetoothGattCharacteristic.PERMISSION_READ));
            svc.addCharacteristic(new BluetoothGattCharacteristic(HOT_UUID, BluetoothGattCharacteristic.PROPERTY_READ, BluetoothGattCharacteristic.PERMISSION_READ));
            gattServer.addService(svc);
            if (Build.VERSION.SDK_INT >= 29) {
                final BluetoothServerSocket server = a.listenUsingInsecureL2capChannel();
                l2Server = server; l2Psm = server.getPsm();
                io.execute(() -> { while (running && l2Server == server) { try { final BluetoothSocket bs = server.accept(); io.execute(() -> acceptedLink(bs)); } catch (Exception e) { break; } } });
            }
            return true;
        } catch (Exception e) { return false; }
    }

    private void answer(BluetoothDevice d, int req, int offset, byte[] value) {
        try {
            byte[] v = value == null ? new byte[0] : value;
            if (offset > v.length) { gattServer.sendResponse(d, req, BluetoothGatt.GATT_INVALID_OFFSET, offset, null); return; }
            gattServer.sendResponse(d, req, BluetoothGatt.GATT_SUCCESS, offset, java.util.Arrays.copyOfRange(v, offset, v.length));
        } catch (Exception e) { /* gone */ }
    }

    /** My own hotspot (no internet): opened once, kept while Sign runs; then what HOT answers. */
    private void ensureHotspot(Runnable then) {
        if (hotValue != null) { then.run(); return; }
        synchronized (hotWaiting) { hotWaiting.add(then); if (hotWaiting.size() > 1) return; }
        main.post(() -> {
            try {
                WifiManager wm = (WifiManager) getContext().getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                wm.startLocalOnlyHotspot(new WifiManager.LocalOnlyHotspotCallback() {
                    @Override public void onStarted(WifiManager.LocalOnlyHotspotReservation r) {
                        hotspot = r;
                        io.execute(() -> hotReady(r));
                    }
                    @Override public void onFailed(int reason) { emit("problem", new JSObject().put("what", "hotspot").put("reason", reason)); hotDone("{\"e\":" + reason + "}"); }
                }, main);
            } catch (Exception e) { emit("problem", new JSObject().put("what", "hotspot")); hotDone("{\"e\":-1}"); }
        });
    }

    @SuppressWarnings("deprecation")
    private void hotReady(WifiManager.LocalOnlyHotspotReservation r) {
        String ssid = "", pass = "";
        try {
            if (Build.VERSION.SDK_INT >= 30) { android.net.wifi.SoftApConfiguration c = r.getSoftApConfiguration(); ssid = c.getSsid(); pass = c.getPassphrase(); }
            else { android.net.wifi.WifiConfiguration c = r.getWifiConfiguration(); ssid = c.SSID; pass = c.preSharedKey; }
        } catch (Exception e) { /* none */ }
        if (ssid != null && ssid.length() > 1 && ssid.startsWith("\"") && ssid.endsWith("\"")) ssid = ssid.substring(1, ssid.length() - 1);
        String ip = "";
        for (int i = 0; i < 20 && ip.isEmpty(); i++) { ip = hotspotAddress(); if (ip.isEmpty()) try { Thread.sleep(150); } catch (InterruptedException e) { break; } } // the interface comes a moment after
        int port = lanServer == null ? 0 : lanServer.getLocalPort();
        try {
            JSObject o = new JSObject().put("s", ssid == null ? "" : ssid).put("p", pass == null ? "" : pass).put("i", ip).put("o", port).put("t", tag);
            hotDone(o.toString());
        } catch (Exception e) { hotDone("{\"e\":-2}"); }
    }

    private void hotDone(String json) {
        hotValue = json.getBytes(StandardCharsets.UTF_8);
        java.util.List<Runnable> run;
        synchronized (hotWaiting) { run = new java.util.ArrayList<>(hotWaiting); hotWaiting.clear(); }
        for (Runnable x : run) x.run();
        if (json.contains("\"e\"")) hotValue = null; // failed: tried again on the next read
    }

    /** The IPv4 address of my hotspot: a private address on a Wi-Fi interface (ap0, swlan0, wlan1 …), not mobile data. */
    private static String hotspotAddress() {
        String any = "";
        try {
            for (java.net.NetworkInterface n : java.util.Collections.list(java.net.NetworkInterface.getNetworkInterfaces())) {
                String name = n.getName();
                if (!n.isUp() || n.isLoopback() || name.startsWith("rmnet") || name.startsWith("ccmni") || name.startsWith("tun") || name.startsWith("dummy") || name.startsWith("v4-")) continue;
                for (InetAddress a : java.util.Collections.list(n.getInetAddresses())) {
                    if (!(a instanceof java.net.Inet4Address) || !a.isSiteLocalAddress()) continue;
                    if (name.startsWith("ap") || name.startsWith("swlan") || name.startsWith("softap") || name.startsWith("wlan")) return a.getHostAddress();
                    any = a.getHostAddress();
                }
            }
        } catch (Exception e) { /* none */ }
        return any;
    }

    /** Someone opened my L2CAP channel: her first frame says who. */
    private void acceptedLink(BluetoothSocket bs) {
        try {
            DataInputStream in = new DataInputStream(bs.getInputStream());
            int n = in.readInt(), kind = in.readByte();
            if (n <= 0 || n > 400 || kind != 2) { bs.close(); return; }
            byte[] b = new byte[n];
            in.readFully(b);
            String[] parts = new String(b, StandardCharsets.UTF_8).split("\n", 2);
            String her = parts[0].trim();
            if (!her.matches("[0-9a-f]{16}") || her.equals(tag)) { bs.close(); return; }
            Peer p = blePeer(her, parts.length > 1 ? parts[1] : "");
            hello(bs.getOutputStream());
            openedStream(p, bs, in, bs.getOutputStream(), true, "ble");
        } catch (Exception e) { try { bs.close(); } catch (Exception x) { /* closed */ } }
    }

    private Peer blePeer(String her, String name) {
        String id = "ble:" + her;
        Peer p = peers.get(id);
        if (p == null) { p = new Peer(); p.id = id; p.tag = her; peers.put(id, p); }
        if (name != null && !name.isEmpty()) p.label = name;
        return p;
    }

    private void hello(java.io.OutputStream os) throws java.io.IOException {
        byte[] who = (tag + "\n" + label).getBytes(StandardCharsets.UTF_8);
        DataOutputStream o = new DataOutputStream(os);
        o.writeInt(who.length); o.writeByte(2); o.write(who); o.flush();
    }

    /** The tap on someone found by Bluetooth only: her channel, and – is she an iPhone – my hotspot for her. */
    @PluginMethod
    public void link(PluginCall call) {
        String id = call.getString("id", ""), her = id.startsWith("ble:") ? id.substring(4) : "";
        BluetoothDevice d = bleDevices.get(her);
        if (!running || d == null) { call.reject("not reachable"); return; }
        Peer known = peers.get(id);
        if (known != null && known.link != null) { call.resolve(); return; }
        try { d.connectGatt(getContext(), false, new Linker(her, d), BluetoothDevice.TRANSPORT_LE); call.resolve(); }
        catch (SecurityException e) { call.reject("permission"); }
    }

    /** One GATT visit to her: MTU, services, read PSM → open the channel; write my hotspot into INVITE if she has it. */
    private class Linker extends BluetoothGattCallback {
        final String her; final BluetoothDevice device;
        BluetoothGattCharacteristic invite;
        Linker(String her, BluetoothDevice device) { this.her = her; this.device = device; }
        @Override public void onConnectionStateChange(BluetoothGatt g, int status, int state) {
            try {
                if (state == BluetoothProfile.STATE_CONNECTED) g.requestMtu(247);
                else if (state == BluetoothProfile.STATE_DISCONNECTED) g.close();
            } catch (SecurityException e) { /* gone */ }
        }
        @Override public void onMtuChanged(BluetoothGatt g, int mtu, int status) { try { g.discoverServices(); } catch (SecurityException e) { /* gone */ } }
        @Override public void onServicesDiscovered(BluetoothGatt g, int status) {
            BluetoothGattService svc = g.getService(SERVICE_UUID.getUuid());
            BluetoothGattCharacteristic psm = svc == null ? null : svc.getCharacteristic(PSM_UUID);
            invite = svc == null ? null : svc.getCharacteristic(INVITE_UUID);
            try { if (psm != null) g.readCharacteristic(psm); else { emit("problem", new JSObject().put("what", "link")); g.disconnect(); } } catch (SecurityException e) { /* gone */ }
        }
        @Override public void onCharacteristicRead(BluetoothGatt g, BluetoothGattCharacteristic ch, byte[] value, int status) { read(g, value, status); } // Android 13+
        @SuppressWarnings("deprecation")
        @Override public void onCharacteristicRead(BluetoothGatt g, BluetoothGattCharacteristic ch, int status) { if (Build.VERSION.SDK_INT < 33) read(g, ch.getValue(), status); }
        private void read(BluetoothGatt g, byte[] value, int status) {
            String[] parts = new String(value == null ? new byte[0] : value, StandardCharsets.UTF_8).split("\n");
            int psm = 0;
            try { psm = Integer.parseInt(parts[0].trim()); } catch (Exception e) { /* none */ }
            final int at = psm;
            if (at > 0 && Build.VERSION.SDK_INT >= 29) io.execute(() -> dialLink(her, device, at));
            if (invite == null) { try { g.disconnect(); } catch (SecurityException e) { /* gone */ } return; } // an Android: the channel is all
            ensureHotspot(() -> main.post(() -> writeInvite(g)));
        }
        @SuppressWarnings("deprecation")
        private void writeInvite(BluetoothGatt g) {
            byte[] v = hotValue;
            if (v == null) { try { g.disconnect(); } catch (SecurityException e) { /* gone */ } return; }
            invited.add(her);
            try {
                if (Build.VERSION.SDK_INT >= 33) g.writeCharacteristic(invite, v, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT);
                else { invite.setValue(v); invite.setWriteType(BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT); g.writeCharacteristic(invite); }
            } catch (SecurityException e) { /* gone */ }
        }
        @Override public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic ch, int status) {
            if (status != BluetoothGatt.GATT_SUCCESS) { invited.remove(her); emit("problem", new JSObject().put("what", "invite")); }
            try { g.disconnect(); } catch (SecurityException e) { /* gone */ }
        }
    }

    @android.annotation.TargetApi(29)
    private void dialLink(String her, BluetoothDevice d, int psm) {
        Peer p = blePeer(her, "");
        if (p.link != null) return;
        try {
            BluetoothSocket bs = d.createInsecureL2capChannel(psm);
            bs.connect();
            hello(bs.getOutputStream());
            DataInputStream in = new DataInputStream(bs.getInputStream());
            int n = in.readInt(), kind = in.readByte(); // her hello: who she is
            if (n <= 0 || n > 400 || kind != 2) { bs.close(); return; }
            byte[] b = new byte[n];
            in.readFully(b);
            String[] parts = new String(b, StandardCharsets.UTF_8).split("\n", 2);
            if (parts.length > 1 && !parts[1].isEmpty()) p.label = parts[1];
            openedStream(p, bs, in, bs.getOutputStream(), false, "ble");
        } catch (Exception e) { emit("problem", new JSObject().put("what", "link")); }
    }

    private void stopLink() {
        try { if (gattServer != null) gattServer.close(); } catch (Exception e) { /* closed */ }
        try { if (l2Server != null) l2Server.close(); } catch (Exception e) { /* closed */ }
        try { if (hotspot != null) hotspot.close(); } catch (Exception e) { /* closed */ }
        gattServer = null; l2Server = null; hotspot = null; hotValue = null; bleDevices.clear(); invited.clear();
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
            bleDevices.put(t, r.getDevice());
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
            if (advertiser != null) advertiser.startAdvertising(new AdvertiseSettings.Builder().setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_BALANCED).setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_MEDIUM).setConnectable(true).build(), // connectable: an iPhone reads my channel and hotspot (link)
                new AdvertiseData.Builder().addServiceUuid(SERVICE_UUID).build(), new AdvertiseData.Builder().addServiceData(SERVICE_UUID, unhex(tag)).build(), advertised); // the tag in the scan response: both together exceed 31 bytes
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
