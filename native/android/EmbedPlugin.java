// EmbedPlugin.java — EmbeddingGemma 2 on the phone for the Sign app (01.12., user: „Baue natives Plugin“).
// Why: one model puts a picture and a text into one space of 256 numbers – a picture finds pictures (who, where, what
// is held up), a typed word finds a picture. On the server it runs in a browser (signclip/sign 6-compute/embed.js);
// in the APK's web view the library's WebAssembly would be slow and its 116 MB of runtimes would have to lie beside
// the app. LiteRT-LM's own Android library (com.google.ai.edge.litertlm 0.20.0, 23.11.2026) uses the phone's GPU
// or all its cores.
// JS: signclip/sign app/6-compute/embed-native.js
//   available()                  → { ok, why?, cores }
//   load({ gpu? })               → { label, hash, backend, ms }   fetches the model once (event "progress"
//                                                                 { loaded, total }), keeps its SHA-256, then holds it
//   embed({ text } | { image })  → { vector, ms }                 text as given (the task words are put in front by
//                                                                 embed.js) · image = JPEG or PNG as Base64 · vector =
//                                                                 256 float32 little endian as Base64, length 1
//   release()                    → frees the model's memory
// Model: embeddinggemma-2-740m.litertlm (text, pictures, sound, video; ≈ 485 MB) from Hugging Face, the file Google's
//        guide names (litert-community/embeddinggemma-2-740m-litert-lm). Not pinned by a hash yet: SHA256 below is
//        empty until a person writes in the hash the first phone names (sign-debug.txt 'embed loaded … hash'); until
//        then the hash of the file this phone fetched is kept beside it and goes into the label – vectors of another
//        file never mix with these. It lies in the app's own files (files/embed/), never in the repo or the APK.
// Limits: one picture or text at a time (one thread) · ≈ 485 MB once on the phone, ≥ 700 MB free asked before
//         fetching · Google names ≈ 70 ms (iPhone 18 Pro, GPU) … 175 ms (S26 Ultra, CPU) for a picture with text –
//         not measured on our phones · arm64 only (the APK carries no other ABI) · GPU through OpenCL where the phone
//         has it (manifest: uses-native-library, not required), else the CPU with ≤ 4 threads.
package org.signclip.signapp;

import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.ai.edge.litertlm.Backend;
import com.google.ai.edge.litertlm.EmbeddingEngine;
import com.google.ai.edge.litertlm.EmbeddingEngineConfig;
import com.google.ai.edge.litertlm.EmbeddingOptions;
import com.google.ai.edge.litertlm.InputData;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileReader;
import java.io.FileWriter;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;

@CapacitorPlugin(name = "Embed")
public class EmbedPlugin extends Plugin {
    static final String FILE = "embeddinggemma-2-740m.litertlm";
    static final String URL = "https://huggingface.co/litert-community/embeddinggemma-2-740m-litert-lm/resolve/main/" + FILE;
    static final String SHA256 = ""; // a person writes it in, once, from the hash the first phone names (see above)
    static final int SIZE = 256; // the first 256 of the model's 768 numbers: made to stand alone, the size the index keeps
    static final long FREE = 700L << 20;

    private final ExecutorService one = Executors.newSingleThreadExecutor(); // one at a time, never on the UI thread
    private EmbeddingEngine engine = null;
    private String hash = null, backend = null;

    static String abiMissing() {
        String abi = android.os.Build.SUPPORTED_ABIS.length > 0 ? android.os.Build.SUPPORTED_ABIS[0] : "";
        return abi.equals("arm64-v8a") ? null : "not arm64 (" + abi + ")";
    }

    @PluginMethod
    public void available(PluginCall call) {
        String why = abiMissing();
        JSObject out = new JSObject();
        out.put("ok", why == null);
        if (why != null) out.put("why", why);
        out.put("cores", Runtime.getRuntime().availableProcessors());
        call.resolve(out);
    }

    @PluginMethod
    public void load(PluginCall call) {
        String why = abiMissing();
        if (why != null) { call.reject(why); return; }
        boolean gpu = call.getBoolean("gpu", true);
        one.execute(() -> {
            long began = System.currentTimeMillis();
            try {
                if (engine == null) {
                    File model = fetched();
                    String cache = getContext().getCacheDir().getAbsolutePath();
                    int threads = Math.max(1, Math.min(4, Runtime.getRuntime().availableProcessors()));
                    Backend cpu = new Backend.CPU(threads, null);
                    if (gpu) {
                        try { engine = started(model, new Backend.GPU(), cache); backend = "gpu"; }
                        catch (Throwable t) { engine = null; } // no OpenCL, or the GPU refused the model: the CPU
                    }
                    if (engine == null) { engine = started(model, cpu, cache); backend = "cpu " + threads; }
                }
                JSObject out = new JSObject();
                out.put("label", "embeddinggemma 2 " + SIZE + " " + hash.substring(0, 8).toUpperCase());
                out.put("hash", hash);
                out.put("backend", backend);
                out.put("ms", System.currentTimeMillis() - began);
                call.resolve(out);
            } catch (Throwable e) { call.reject(String.valueOf(e.getMessage())); }
        });
    }

    private static EmbeddingEngine started(File model, Backend b, String cache) {
        EmbeddingEngine e = new EmbeddingEngine(new EmbeddingEngineConfig(model.getAbsolutePath(), b, b, null, cache));
        try { e.initialize(); return e; }
        catch (Throwable t) { try { e.close(); } catch (Throwable ignored) { } throw t; }
    }

    /** The model in files/embed/: fetched once; its SHA-256 kept beside it (FILE.sha256), checked against SHA256 when set. */
    private File fetched() throws Exception {
        File dir = new File(getContext().getFilesDir(), "embed");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new Exception("no folder for the model");
        File model = new File(dir, FILE), kept = new File(dir, FILE + ".sha256"), part = new File(dir, FILE + ".part");
        if (model.isFile() && kept.isFile()) {
            String k = read(kept);
            if (SHA256.isEmpty() || SHA256.equals(k)) { hash = k; return model; }
            model.delete(); kept.delete(); // another file than the one now named: fetched anew
        }
        if (dir.getUsableSpace() < FREE) throw new Exception("model: " + (dir.getUsableSpace() >> 20) + " MB free, " + (FREE >> 20) + " MB needed");
        OkHttpClient client = new OkHttpClient.Builder().connectTimeout(30, TimeUnit.SECONDS).readTimeout(120, TimeUnit.SECONDS).build();
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (Response r = client.newCall(new Request.Builder().url(URL).build()).execute()) {
            if (!r.isSuccessful() || r.body() == null) throw new Exception("model: HTTP " + r.code());
            long total = r.body().contentLength(), loaded = 0, shown = 0;
            try (InputStream in = r.body().byteStream(); OutputStream out = new FileOutputStream(part)) {
                byte[] buf = new byte[1 << 16];
                for (int n; (n = in.read(buf)) > 0; ) {
                    out.write(buf, 0, n); md.update(buf, 0, n); loaded += n;
                    if (loaded - shown > (4 << 20)) { // every 4 MB
                        shown = loaded;
                        JSObject p = new JSObject(); p.put("loaded", loaded); p.put("total", total);
                        notifyListeners("progress", p);
                    }
                }
            }
        }
        String got = hex(md.digest());
        if (!SHA256.isEmpty() && !SHA256.equals(got)) { part.delete(); throw new Exception("model is not the file expected (" + got.substring(0, 12) + ")"); }
        if (!part.renameTo(model)) throw new Exception("model could not be kept");
        try (FileWriter w = new FileWriter(kept)) { w.write(got); }
        hash = got;
        return model;
    }

    private static String read(File f) throws Exception {
        try (BufferedReader r = new BufferedReader(new FileReader(f))) { String s = r.readLine(); return s == null ? "" : s.trim(); }
    }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x));
        return s.toString();
    }

    @PluginMethod
    public void embed(PluginCall call) {
        if (engine == null) { call.reject("embed not loaded"); return; }
        String text = call.getString("text", null), image = call.getString("image", null);
        if ((text == null) == (image == null)) { call.reject("embed: either text or image"); return; }
        one.execute(() -> {
            long began = System.currentTimeMillis();
            try {
                InputData in = text != null ? new InputData.Text(text) : new InputData.Image(Base64.decode(image, Base64.NO_WRAP));
                float[] v = engine.computeEmbedding(Collections.singletonList(in), new EmbeddingOptions(true, null, SIZE, null)).getEmbedding();
                if (v.length != SIZE) throw new Exception("embed: " + v.length + " numbers came back, " + SIZE + " were asked for");
                ByteBuffer bytes = ByteBuffer.allocate(4 * v.length).order(ByteOrder.LITTLE_ENDIAN);
                for (float x : v) bytes.putFloat(x);
                JSObject out = new JSObject();
                out.put("vector", Base64.encodeToString(bytes.array(), Base64.NO_WRAP));
                out.put("ms", System.currentTimeMillis() - began);
                call.resolve(out);
            } catch (Throwable e) { call.reject(String.valueOf(e.getMessage())); }
        });
    }

    @PluginMethod
    public void release(PluginCall call) {
        one.execute(() -> { if (engine != null) { try { engine.close(); } catch (Throwable ignored) { } engine = null; } call.resolve(); });
    }
}
