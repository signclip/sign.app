// WhisperPlugin.java — Whisper on the phone's own cores for the Sign app (30.11., user: „Whisper als natives Plugin“).
// Why: in the web view Whisper (transformers.js) ran as WebAssembly on one thread, mostly without WebGPU: a piece of
// 8 s took longer than 8 s and no word came live. whisper.cpp (native/android/whisper, library signwhisper) uses all
// cores with NEON, dot product and fp16.
// JS: signclip/sign app/5-take/whisper-native.js
//   available()                   → { ok, why?, cores }      the library loads and the CPU has what it was built for
//   load({ threads? })            → { label, hash, ms }      fetches the model once (event "progress" { loaded, total }),
//                                                            checks its SHA-256, then keeps it in memory
//   transcribe({ pcm, language }) → { words, lang, ms }      pcm = mono 16 kHz, 16 bit, Base64; words as in whisper.js
//   release()                     → frees the model's memory
// Model: ggml-small-q8_0.bin from Hugging Face (ggerganov/whisper.cpp at a pinned commit), 264 464 607 bytes, SHA-256
//        below – the same "Whisper small everywhere" (07.11.), only in the format whisper.cpp reads. It lies in the
//        app's own files (files/whisper/), never in the repo.
// Limits: one piece at a time (one thread) · ≈ 260 MB once on the phone, ≈ 400 MB memory while loaded ·
//         only arm64 phones with armv8.2-a (dot product + fp16, about 2018 and newer); others keep the web view's Whisper.
package org.signclip.signapp;

import android.util.Base64;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileReader;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "Whisper")
public class WhisperPlugin extends Plugin {
    static final String COMMIT = "5359861c739e955e79d9a303bcbc70fb988958b1";
    static final String FILE = "ggml-small-q8_0.bin";
    static final String URL = "https://huggingface.co/ggerganov/whisper.cpp/resolve/" + COMMIT + "/" + FILE;
    static final String SHA256 = "49c8fb02b65e6049d5fa6c04f81f53b867b5ec9540406812c643f177317f779f";
    static final long SIZE = 264464607L;
    static final String LABEL = "whisper small q8_0 " + COMMIT.substring(0, 8);

    static native long init(String path, int threads);
    static native byte[] transcribe(long ctx, short[] pcm, String lang, int threads, int audioCtx);
    static native void release(long ctx);
    static native String info();

    private static String loadError = null;
    private static boolean loaded = false;
    private final ExecutorService one = Executors.newSingleThreadExecutor(); // one piece at a time, never on the UI thread
    private long ctx = 0;
    private int threads = 4;

    /** The CPU line of /proc/cpuinfo has the features the library was built for (armv8.2-a+dotprod+fp16). */
    static String cpuMissing() {
        String abi = android.os.Build.SUPPORTED_ABIS.length > 0 ? android.os.Build.SUPPORTED_ABIS[0] : "";
        if (!abi.equals("arm64-v8a")) return "not arm64 (" + abi + ")";
        try (BufferedReader r = new BufferedReader(new FileReader("/proc/cpuinfo"))) {
            String line;
            while ((line = r.readLine()) != null) {
                if (!line.startsWith("Features")) continue;
                if (!line.contains(" asimddp")) return "no dot product (asimddp)";
                if (!line.contains(" asimdhp")) return "no fp16 (asimdhp)";
                return null;
            }
        } catch (Exception e) { return "cpuinfo: " + e.getMessage(); }
        return "cpuinfo: no Features line";
    }

    static synchronized String ready() {
        if (loaded) return null;
        if (loadError != null) return loadError;
        String missing = cpuMissing();
        if (missing != null) return loadError = missing; // never load: an unknown instruction would end the whole app
        try { System.loadLibrary("signwhisper"); loaded = true; return null; }
        catch (Throwable t) { return loadError = "library: " + t.getMessage(); }
    }

    @PluginMethod
    public void available(PluginCall call) {
        String why = ready();
        JSObject out = new JSObject();
        out.put("ok", why == null);
        if (why != null) out.put("why", why);
        out.put("cores", Runtime.getRuntime().availableProcessors());
        if (why == null) out.put("cpu", info());
        call.resolve(out);
    }

    @PluginMethod
    public void load(PluginCall call) {
        String why = ready();
        if (why != null) { call.reject(why); return; }
        int cores = Runtime.getRuntime().availableProcessors();
        threads = Math.max(1, Math.min(call.getInt("threads", Math.min(4, cores)), cores));
        one.execute(() -> {
            long began = System.currentTimeMillis();
            try {
                if (ctx == 0) {
                    File model = fetched();
                    ctx = init(model.getAbsolutePath(), threads);
                    if (ctx == 0) { new File(model.getParentFile(), FILE + ".ok").delete(); throw new Exception("model could not be read"); }
                }
                JSObject out = new JSObject();
                out.put("label", LABEL);
                out.put("hash", COMMIT);
                out.put("threads", threads);
                out.put("ms", System.currentTimeMillis() - began);
                call.resolve(out);
            } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
        });
    }

    /** The model in files/whisper/: fetched once, checked against SHA256 once (a marker file says it was). */
    private File fetched() throws Exception {
        File dir = new File(getContext().getFilesDir(), "whisper");
        if (!dir.isDirectory() && !dir.mkdirs()) throw new Exception("no folder for the model");
        File model = new File(dir, FILE), ok = new File(dir, FILE + ".ok"), part = new File(dir, FILE + ".part");
        if (model.length() == SIZE && ok.exists()) return model;
        if (model.length() == SIZE && SHA256.equals(sha256(model))) { ok.createNewFile(); return model; }
        model.delete();
        OkHttpClient client = new OkHttpClient.Builder().connectTimeout(30, TimeUnit.SECONDS).readTimeout(120, TimeUnit.SECONDS).build();
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (Response r = client.newCall(new Request.Builder().url(URL).build()).execute()) {
            if (!r.isSuccessful() || r.body() == null) throw new Exception("model: HTTP " + r.code());
            long total = r.body().contentLength() > 0 ? r.body().contentLength() : SIZE, loaded = 0, shown = 0;
            try (InputStream in = r.body().byteStream(); OutputStream out = new FileOutputStream(part)) {
                byte[] buf = new byte[1 << 16];
                for (int n; (n = in.read(buf)) > 0; ) {
                    out.write(buf, 0, n); md.update(buf, 0, n); loaded += n;
                    if (loaded - shown > (2 << 20) || loaded == total) { // every 2 MB
                        shown = loaded;
                        JSObject p = new JSObject(); p.put("loaded", loaded); p.put("total", total);
                        notifyListeners("progress", p);
                    }
                }
            }
        }
        String got = hex(md.digest());
        if (!SHA256.equals(got)) { part.delete(); throw new Exception("model is not the file expected (" + got.substring(0, 12) + ")"); }
        if (!part.renameTo(model)) throw new Exception("model could not be kept");
        ok.createNewFile();
        return model;
    }

    private static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new java.io.FileInputStream(f)) {
            byte[] buf = new byte[1 << 16];
            for (int n; (n = in.read(buf)) > 0; ) md.update(buf, 0, n);
        }
        return hex(md.digest());
    }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x));
        return s.toString();
    }

    @PluginMethod
    public void transcribe(PluginCall call) {
        if (ctx == 0) { call.reject("whisper not loaded"); return; }
        String data = call.getString("pcm", "");
        String lang = call.getString("language", null);
        one.execute(() -> {
            long began = System.currentTimeMillis();
            try {
                byte[] bytes = Base64.decode(data, Base64.NO_WRAP);
                short[] pcm = new short[bytes.length / 2];
                ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer().get(pcm);
                // the encoder sees only the piece's own length (+ 1 s), not always 30 s: an 8 s piece ≈ 3× faster
                int audioCtx = Math.min(1500, (int) Math.ceil(pcm.length / 16000.0 * 50) + 50);
                byte[] json = transcribe(ctx, pcm, lang, threads, audioCtx);
                if (json == null) throw new Exception("whisper: no answer");
                JSONObject o = new JSONObject(new String(json, StandardCharsets.UTF_8));
                if (o.optInt("rc", 0) != 0) throw new Exception("whisper: rc " + o.optInt("rc"));
                JSONArray w = o.optJSONArray("words");
                JSObject out = new JSObject();
                out.put("words", w == null ? new JSArray() : new JSArray(w.toString()));
                out.put("lang", o.optString("lang", ""));
                out.put("ms", System.currentTimeMillis() - began);
                call.resolve(out);
            } catch (Exception e) { call.reject(String.valueOf(e.getMessage())); }
        });
    }

    @PluginMethod
    public void release(PluginCall call) {
        one.execute(() -> { if (ctx != 0) { release(ctx); ctx = 0; } call.resolve(); });
    }
}
