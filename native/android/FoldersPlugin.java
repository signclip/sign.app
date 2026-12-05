// FoldersPlugin.java — a folder outside the app as a sharing point: a stick, a drive on USB-C, a card, and whatever
// else the phone's own folder picker lists (05.12., user: „In the Phone Show external storage via thunderbolt · With
// LAN in Netzwerk shown in sharingpoints“; signclip/sign app/9-ui/folders.js and app/2-storage/plugged-folder.js use it).
//
//   The folder: Android's folder access (Storage Access Framework). pick() opens the system picker – at a drive when
//               volume names one –, the person allows one folder, the system keeps that consent across restarts.
//               Everything after goes by tree (that folder's address) and a path inside it, walked name by name from
//               the folder downwards: nothing above it and nothing beside it is ever reached, whatever the web view asks.
//   Drives:     volumes() = what is plugged in and mounted right now; event "volumes" when one comes or goes.
//   Network:    lan({ on }) looks for stores that announce themselves in the same network (DNS-SD, as Bonjour does):
//               _webdavs._tcp · _webdav._tcp · _smb._tcp · _sftp-ssh._tcp. Found = event "storage", gone = "storageLost";
//               storage() = all found now. Finding only – Sign itself speaks WebDAV over https (the web side decides).
// pick({ volume }) → { tree, name, volume } · reach({ tree }) → { there } · forget({ tree }) ·
// stat({ tree, path }) → { there, dir, size } · list({ tree, path }) → { entries: [{ name, dir, size }] } ·
// read({ tree, path, from, to }) → { data (Base64), size } · write({ tree, path, data (Base64), append }) ·
// folder({ tree, path }) · remove({ tree, path }) · volumes() → { volumes: [{ id, label }] } ·
// lan({ on }) · storage() → { storage: [{ name, type, host, port, path }] }
// events: volumes { volumes } · storage { name, type, host, port, path } · storageLost { name, type }
// Limits: one call carries at most 8 MiB (the web side asks 4 MiB a step) · a first write never goes over a file that
// is there, and a folder that would rename the file keeps nothing of it · on a stick or drive a path is asked with one
// question (its ids are paths); any other provider is listed folder by folder · ids found are remembered, up to 20,000 ·
// no permission of its own: the picker is the consent. COMPILED ONLY: no phone has run this yet.
package org.signclip.signapp;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.os.storage.StorageManager;
import android.os.storage.StorageVolume;
import android.provider.DocumentsContract;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.channels.FileChannel;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "Folders")
public class FoldersPlugin extends Plugin {
    static final String EXTERNAL = "com.android.externalstorage.documents"; // sticks, drives, cards: a document's id is its path
    static final int MOST_IDS = 20000;
    static final int MOST_BYTES = 8 * 1024 * 1024;
    static final String[] TYPES = { "_webdavs._tcp", "_webdav._tcp", "_smb._tcp", "_sftp-ssh._tcp" };

    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<String, String> ids = new ConcurrentHashMap<>(); // tree, new line, path → the document's id

    @Override
    public void load() {
        try {
            StorageManager sm = (StorageManager) getContext().getSystemService(Context.STORAGE_SERVICE);
            if (sm != null) sm.registerStorageVolumeCallback(io, new StorageManager.StorageVolumeCallback() {
                @Override public void onStateChanged(StorageVolume volume) { ids.clear(); emit("volumes", new JSObject().put("volumes", volumesNow())); }
            });
        } catch (Exception e) { /* then the web side asks when the menu opens */ }
    }

    @Override
    protected void handleOnDestroy() { stopLan(); }

    private ContentResolver cr() { return getContext().getContentResolver(); }
    private void emit(String event, JSObject data) { main.post(() -> notifyListeners(event, data)); }

    // ---------- drives plugged in ----------
    private JSArray volumesNow() {
        JSArray out = new JSArray();
        try {
            StorageManager sm = (StorageManager) getContext().getSystemService(Context.STORAGE_SERVICE);
            if (sm == null) return out;
            for (StorageVolume v : sm.getStorageVolumes()) {
                if (!v.isRemovable() || v.getUuid() == null || !Environment.MEDIA_MOUNTED.equals(v.getState())) continue;
                JSObject o = new JSObject();
                o.put("id", v.getUuid());
                o.put("label", String.valueOf(v.getDescription(getContext())));
                out.put(o);
            }
        } catch (Exception e) { /* none to name */ }
        return out;
    }

    @PluginMethod
    public void volumes(PluginCall call) {
        call.resolve(new JSObject().put("volumes", volumesNow()));
    }

    // ---------- the consent: one folder, picked once ----------
    @PluginMethod
    public void pick(PluginCall call) {
        Intent pick = null;
        String want = call.getString("volume");
        try {
            StorageManager sm = (StorageManager) getContext().getSystemService(Context.STORAGE_SERVICE);
            if (want != null && sm != null) for (StorageVolume v : sm.getStorageVolumes()) if (want.equals(v.getUuid())) pick = v.createOpenDocumentTreeIntent(); // the picker opens at that drive
        } catch (Exception e) { pick = null; }
        if (pick == null) pick = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        pick.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
        startActivityForResult(call, pick, "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) { call.reject("cancelled"); return; }
        Uri tree = result.getData().getData();
        try {
            cr().takePersistableUriPermission(tree, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            JSObject out = new JSObject();
            out.put("tree", tree.toString());
            out.put("name", nameOf(tree, DocumentsContract.getTreeDocumentId(tree)));
            String volume = call.getString("volume");
            if (volume != null) out.put("volume", volume);
            call.resolve(out);
        } catch (Exception e) {
            call.reject(String.valueOf(e.getMessage()));
        }
    }

    /** The folder a call names – only one the person allowed and the system still holds. */
    private Uri tree(PluginCall call, boolean write) throws Exception {
        String t = call.getString("tree");
        if (t == null) throw new IOException("no folder named");
        Uri uri = Uri.parse(t);
        for (UriPermission p : cr().getPersistedUriPermissions()) {
            if (p.getUri().equals(uri) && p.isReadPermission() && (!write || p.isWritePermission())) return uri;
        }
        throw new SecurityException("no consent for this folder");
    }

    @PluginMethod
    public void reach(PluginCall call) {
        io.execute(() -> {
            JSObject out = new JSObject();
            try {
                Uri tree = tree(call, false);
                try (Cursor c = cr().query(DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree)), new String[] { DocumentsContract.Document.COLUMN_DOCUMENT_ID }, null, null, null)) {
                    out.put("there", c != null && c.moveToFirst());
                }
            } catch (Exception e) {
                out.put("there", false); // unplugged, or the consent was taken back
            }
            call.resolve(out);
        });
    }

    @PluginMethod
    public void forget(PluginCall call) {
        try {
            String t = call.getString("tree");
            if (t != null) cr().releasePersistableUriPermission(Uri.parse(t), Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        } catch (Exception e) { /* held no more */ }
        ids.clear();
        call.resolve();
    }

    // ---------- paths inside the folder ----------
    private static String[] parts(String path) throws IOException {
        if (path == null || path.isEmpty()) return new String[0];
        String[] p = path.split("/", -1);
        for (String s : p) if (s.isEmpty() || s.equals(".") || s.equals("..")) throw new IOException("not a path inside the folder");
        return p;
    }

    private void remember(Uri tree, String path, String id) { if (ids.size() < MOST_IDS) ids.put(tree + "\n" + path, id); }

    private String nameOf(Uri tree, String id) {
        try (Cursor c = cr().query(DocumentsContract.buildDocumentUriUsingTree(tree, id), new String[] { DocumentsContract.Document.COLUMN_DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) return c.getString(0);
        } catch (Exception e) { /* its last part then */ }
        String tail = id.substring(Math.max(id.lastIndexOf('/'), id.lastIndexOf(':')) + 1);
        return tail.isEmpty() ? "USB" : tail;
    }

    /** The child of a folder by its name, or null. */
    private String child(Uri tree, String parent, String name) {
        if (EXTERNAL.equals(tree.getAuthority())) {
            String id = parent.endsWith(":") ? parent + name : parent + "/" + name;
            try (Cursor c = cr().query(DocumentsContract.buildDocumentUriUsingTree(tree, id), new String[] { DocumentsContract.Document.COLUMN_DOCUMENT_ID }, null, null, null)) {
                return c != null && c.moveToFirst() ? id : null;
            } catch (Exception e) {
                return null;
            }
        }
        try (Cursor c = cr().query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, parent), new String[] { DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME }, null, null, null)) {
            while (c != null && c.moveToNext()) if (name.equals(c.getString(1))) return c.getString(0);
        } catch (Exception e) { /* not there */ }
        return null;
    }

    /** The document a path names, or null: from the allowed folder downwards, name by name. */
    private String find(Uri tree, String path) throws IOException {
        String id = DocumentsContract.getTreeDocumentId(tree);
        String[] p = parts(path);
        if (p.length == 0) return id;
        String known = ids.get(tree + "\n" + path);
        if (known != null) return known;
        StringBuilder at = new StringBuilder();
        for (String name : p) {
            if (at.length() > 0) at.append('/');
            at.append(name);
            String next = ids.get(tree + "\n" + at);
            if (next == null) {
                next = child(tree, id, name);
                if (next == null) return null;
                remember(tree, at.toString(), next);
            }
            id = next;
        }
        return id;
    }

    /** A folder and those above it, made where they are missing. → its id */
    private String make(Uri tree, String path) throws Exception {
        String id = DocumentsContract.getTreeDocumentId(tree);
        StringBuilder at = new StringBuilder();
        for (String name : parts(path)) {
            if (at.length() > 0) at.append('/');
            at.append(name);
            String next = ids.get(tree + "\n" + at);
            if (next == null) next = child(tree, id, name);
            if (next == null) {
                Uri made = DocumentsContract.createDocument(cr(), DocumentsContract.buildDocumentUriUsingTree(tree, id), DocumentsContract.Document.MIME_TYPE_DIR, name);
                if (made == null) throw new IOException("cannot make a folder here");
                next = DocumentsContract.getDocumentId(made);
            }
            remember(tree, at.toString(), next);
            id = next;
        }
        return id;
    }

    @PluginMethod
    public void stat(PluginCall call) {
        io.execute(() -> {
            try {
                Uri tree = tree(call, false);
                String path = call.getString("path", "");
                String id = find(tree, path);
                JSObject out = new JSObject();
                out.put("there", false);
                if (id != null) {
                    try (Cursor c = cr().query(DocumentsContract.buildDocumentUriUsingTree(tree, id), new String[] { DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_SIZE }, null, null, null)) {
                        if (c != null && c.moveToFirst()) {
                            boolean dir = DocumentsContract.Document.MIME_TYPE_DIR.equals(c.getString(0));
                            out.put("there", true);
                            out.put("dir", dir);
                            if (!dir) out.put("size", c.isNull(1) ? 0L : c.getLong(1));
                        }
                    } catch (Exception e) {
                        ids.remove(tree + "\n" + path); // it was there once
                    }
                }
                call.resolve(out);
            } catch (Exception e) {
                call.reject(String.valueOf(e.getMessage()));
            }
        });
    }

    @PluginMethod
    public void list(PluginCall call) {
        io.execute(() -> {
            try {
                Uri tree = tree(call, false);
                String path = call.getString("path", "");
                String id = find(tree, path);
                JSArray entries = new JSArray();
                if (id != null) {
                    try (Cursor c = cr().query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, id), new String[] { DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_SIZE }, null, null, null)) {
                        while (c != null && c.moveToNext()) {
                            String name = c.getString(1);
                            if (name == null || name.isEmpty()) continue;
                            boolean dir = DocumentsContract.Document.MIME_TYPE_DIR.equals(c.getString(2));
                            JSObject e = new JSObject();
                            e.put("name", name);
                            e.put("dir", dir);
                            if (!dir) e.put("size", c.isNull(3) ? 0L : c.getLong(3));
                            entries.put(e);
                            remember(tree, path.isEmpty() ? name : path + "/" + name, c.getString(0));
                        }
                    }
                }
                call.resolve(new JSObject().put("entries", entries));
            } catch (Exception e) {
                call.reject(String.valueOf(e.getMessage()));
            }
        });
    }

    @PluginMethod
    public void read(PluginCall call) {
        io.execute(() -> {
            try {
                Uri tree = tree(call, false);
                String id = find(tree, call.getString("path", ""));
                if (id == null) { call.reject("not there"); return; }
                long from = Math.max(0L, call.getData().optLong("from", 0L));
                long to = call.getData().optLong("to", -1L);
                try (ParcelFileDescriptor pfd = cr().openFileDescriptor(DocumentsContract.buildDocumentUriUsingTree(tree, id), "r")) {
                    if (pfd == null) { call.reject("not there"); return; }
                    try (FileInputStream in = new FileInputStream(pfd.getFileDescriptor())) {
                        FileChannel ch = in.getChannel();
                        long size = ch.size();
                        long end = to < 0 || to > size ? size : to;
                        int n = (int) Math.max(0L, Math.min(end - from, (long) MOST_BYTES));
                        ByteBuffer buf = ByteBuffer.allocate(n);
                        ch.position(from);
                        while (buf.hasRemaining() && ch.read(buf) > 0) { /* until these bytes are in */ }
                        JSObject out = new JSObject();
                        out.put("data", Base64.encodeToString(buf.array(), 0, buf.position(), Base64.NO_WRAP));
                        out.put("size", size);
                        call.resolve(out);
                    }
                }
            } catch (Exception e) {
                call.reject(String.valueOf(e.getMessage()));
            }
        });
    }

    @PluginMethod
    public void write(PluginCall call) {
        io.execute(() -> {
            try {
                Uri tree = tree(call, true);
                String path = call.getString("path", "");
                boolean append = Boolean.TRUE.equals(call.getBoolean("append", false));
                byte[] data = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
                if (data.length > MOST_BYTES) { call.reject("too much for one call"); return; }
                if (parts(path).length == 0) { call.reject("no file named"); return; }
                String id = find(tree, path);
                if (!append) {
                    if (id != null) { call.reject("exists"); return; } // never over a file that is there
                    int cut = path.lastIndexOf('/');
                    String name = cut < 0 ? path : path.substring(cut + 1);
                    String parent = make(tree, cut < 0 ? "" : path.substring(0, cut));
                    Uri made = DocumentsContract.createDocument(cr(), DocumentsContract.buildDocumentUriUsingTree(tree, parent), "application/octet-stream", name);
                    if (made == null) { call.reject("cannot write here"); return; }
                    id = DocumentsContract.getDocumentId(made);
                    if (!name.equals(nameOf(tree, id))) { // the folder gave it another name (signs it cannot keep): nothing of it stays
                        try { DocumentsContract.deleteDocument(cr(), made); } catch (Exception e) { /* gone */ }
                        call.reject("this folder cannot keep the name");
                        return;
                    }
                    remember(tree, path, id);
                } else if (id == null) { call.reject("not there"); return; }
                try (OutputStream out = cr().openOutputStream(DocumentsContract.buildDocumentUriUsingTree(tree, id), append ? "wa" : "w")) {
                    if (out == null) { call.reject("cannot write here"); return; }
                    out.write(data);
                }
                call.resolve();
            } catch (Exception e) {
                call.reject(String.valueOf(e.getMessage()));
            }
        });
    }

    @PluginMethod
    public void folder(PluginCall call) {
        io.execute(() -> {
            try {
                make(tree(call, true), call.getString("path", ""));
                call.resolve();
            } catch (Exception e) {
                call.reject(String.valueOf(e.getMessage()));
            }
        });
    }

    @PluginMethod
    public void remove(PluginCall call) {
        io.execute(() -> {
            try {
                Uri tree = tree(call, true);
                String path = call.getString("path", "");
                if (parts(path).length == 0) { call.reject("the folder itself stays"); return; }
                String id = find(tree, path);
                if (id != null) {
                    try { DocumentsContract.deleteDocument(cr(), DocumentsContract.buildDocumentUriUsingTree(tree, id)); } catch (FileNotFoundException e) { /* gone already */ }
                }
                ids.clear(); // what lay below it went with it
                call.resolve();
            } catch (Exception e) {
                call.reject(String.valueOf(e.getMessage()));
            }
        });
    }

    // ---------- stores that announce themselves in the same network ----------
    private NsdManager nsd;
    private final List<NsdManager.DiscoveryListener> looking = new ArrayList<>();
    private final Map<String, JSObject> stores = new ConcurrentHashMap<>(); // type, new line, name → what was found

    @PluginMethod
    public void lan(PluginCall call) {
        boolean on = !Boolean.FALSE.equals(call.getBoolean("on", true));
        stopLan();
        if (on) startLan();
        call.resolve();
    }

    @PluginMethod
    public void storage(PluginCall call) {
        JSArray all = new JSArray();
        for (JSObject s : stores.values()) all.put(s);
        call.resolve(new JSObject().put("storage", all));
    }

    private void startLan() {
        try {
            nsd = (NsdManager) getContext().getSystemService(Context.NSD_SERVICE);
            if (nsd == null) return;
            for (final String type : TYPES) {
                NsdManager.DiscoveryListener l = new NsdManager.DiscoveryListener() {
                    @Override public void onDiscoveryStarted(String t) { }
                    @Override public void onDiscoveryStopped(String t) { }
                    @Override public void onStartDiscoveryFailed(String t, int code) { }
                    @Override public void onStopDiscoveryFailed(String t, int code) { }
                    @Override public void onServiceFound(NsdServiceInfo s) { if (s.getServiceName() != null) resolve(s, type, 0); }
                    @Override public void onServiceLost(NsdServiceInfo s) {
                        if (s.getServiceName() == null || stores.remove(type + "\n" + s.getServiceName()) == null) return;
                        emit("storageLost", new JSObject().put("name", s.getServiceName()).put("type", type));
                    }
                };
                looking.add(l);
                nsd.discoverServices(type, NsdManager.PROTOCOL_DNS_SD, l);
            }
        } catch (Exception e) { /* no network to look in */ }
    }

    private void stopLan() {
        for (NsdManager.DiscoveryListener l : looking) {
            try { if (nsd != null) nsd.stopServiceDiscovery(l); } catch (Exception e) { /* not looking */ }
        }
        looking.clear();
        stores.clear();
        nsd = null;
    }

    /** Its address, port and path. Older Android resolves one at a time: asked again after a moment. */
    private void resolve(final NsdServiceInfo s, final String type, final int tries) {
        final NsdManager m = nsd;
        if (m == null) return;
        try {
            m.resolveService(s, new NsdManager.ResolveListener() {
                @Override public void onResolveFailed(NsdServiceInfo i, int code) { if (code == NsdManager.FAILURE_ALREADY_ACTIVE && tries < 8 && nsd != null) main.postDelayed(() -> resolve(s, type, tries + 1), 300); }
                @Override public void onServiceResolved(NsdServiceInfo i) {
                    if (i.getHost() == null || i.getServiceName() == null) return;
                    String host = i.getHost().getHostAddress();
                    if (host == null) return;
                    int scope = host.indexOf('%');
                    if (scope >= 0) host = host.substring(0, scope);
                    JSObject o = new JSObject();
                    o.put("name", i.getServiceName());
                    o.put("type", type);
                    o.put("host", host);
                    o.put("port", i.getPort());
                    byte[] path = i.getAttributes().get("path");
                    if (path != null) o.put("path", new String(path, StandardCharsets.UTF_8));
                    stores.put(type + "\n" + i.getServiceName(), o);
                    emit("storage", o);
                }
            });
        } catch (Exception e) { /* stopped meanwhile */ }
    }
}
