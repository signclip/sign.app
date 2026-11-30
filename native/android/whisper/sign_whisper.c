// sign_whisper.c — whisper.cpp for the Sign app on Android (30.11., user: „Whisper als natives Plugin“).
// Why: in the web view Whisper ran as WebAssembly on one thread, without WebGPU on many phones: a piece of 8 s took
// longer than 8 s, the words never came live. whisper.cpp on the phone's own cores (NEON, dot product, fp16) is the
// same model family, several times faster.
// Java: WhisperPlugin.java (org.signclip.signapp) calls
//   init(path, threads)                         → a context (0 = could not load the model)
//   transcribe(ctx, pcm16, lang, threads, actx) → JSON as UTF-8 bytes (Java decodes them: a broken byte never crashes)
//                                                 {"rc":0,"lang":"de","words":[{"text":" Hallo","start":0.12,"end":0.48}]}
//                                                 (s, from the start of the piece; pcm16 = mono 16 kHz)
//   release(ctx) · info() → whisper.cpp's system line (which CPU features it uses)
// Limits: one transcribe at a time per context (the plugin keeps one thread) · word times ±0.1–0.3 s.
#include <jni.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include "whisper.h"

#define FN(name) Java_org_signclip_signapp_WhisperPlugin_##name

JNIEXPORT jlong JNICALL FN(init)(JNIEnv *env, jclass cls, jstring jpath, jint threads) {
    (void) cls; (void) threads;
    const char *path = (*env)->GetStringUTFChars(env, jpath, NULL);
    struct whisper_context_params cp = whisper_context_default_params();
    cp.use_gpu = false; // no GPU backend built in: the CPU only
    struct whisper_context *ctx = whisper_init_from_file_with_params(path, cp);
    (*env)->ReleaseStringUTFChars(env, jpath, path);
    return (jlong) (intptr_t) ctx;
}

JNIEXPORT void JNICALL FN(release)(JNIEnv *env, jclass cls, jlong ptr) {
    (void) env; (void) cls;
    if (ptr) whisper_free((struct whisper_context *) (intptr_t) ptr);
}

JNIEXPORT jstring JNICALL FN(info)(JNIEnv *env, jclass cls) {
    (void) cls;
    return (*env)->NewStringUTF(env, whisper_print_system_info());
}

// text into JSON: quotes, backslashes and control characters escaped; UTF-8 passes as it is
static size_t put(char *out, size_t at, size_t cap, const char *s) {
    for (; *s && at + 8 < cap; s++) {
        unsigned char c = (unsigned char) *s;
        if (c == '"' || c == '\\') { out[at++] = '\\'; out[at++] = (char) c; }
        else if (c < 0x20) at += (size_t) snprintf(out + at, cap - at, "\\u%04x", c);
        else out[at++] = (char) c;
    }
    out[at] = 0;
    return at;
}

JNIEXPORT jbyteArray JNICALL FN(transcribe)(JNIEnv *env, jclass cls, jlong ptr, jshortArray jpcm, jstring jlang, jint threads, jint actx) {
    (void) cls;
    struct whisper_context *ctx = (struct whisper_context *) (intptr_t) ptr;
    if (!ctx) return NULL;
    jsize n = (*env)->GetArrayLength(env, jpcm);
    float *pcm = malloc(sizeof(float) * (size_t) (n > 0 ? n : 1));
    if (!pcm) return NULL;
    jshort *raw = (*env)->GetShortArrayElements(env, jpcm, NULL);
    for (jsize i = 0; i < n; i++) pcm[i] = raw[i] / 32768.0f;
    (*env)->ReleaseShortArrayElements(env, jpcm, raw, JNI_ABORT);

    const char *lang = jlang ? (*env)->GetStringUTFChars(env, jlang, NULL) : NULL;
    struct whisper_full_params p = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    p.n_threads = threads > 0 ? threads : 4;
    p.language = (lang && *lang) ? lang : "auto"; // auto = Whisper finds the language
    p.translate = false;
    p.print_progress = false; p.print_realtime = false; p.print_timestamps = false; p.print_special = false;
    p.token_timestamps = true; p.max_len = 1; p.split_on_word = true; // one segment = one word, with its time
    p.suppress_nst = true;  // no [Musik], (lacht) …
    p.no_context = true;    // each piece on its own: the pieces overlap by 1 s, whisper.js joins them
    p.audio_ctx = actx;     // < 1500 = only the piece's own length is encoded (faster); 0 = always 30 s
    int rc = whisper_full(ctx, p, pcm, n);
    free(pcm);

    size_t cap = 256, at = 0;
    int segs = rc == 0 ? whisper_full_n_segments(ctx) : 0;
    for (int i = 0; i < segs; i++) cap += strlen(whisper_full_get_segment_text(ctx, i)) * 6 + 64;
    char *out = malloc(cap);
    if (!out) { if (lang) (*env)->ReleaseStringUTFChars(env, jlang, lang); return NULL; }
    const char *found = rc == 0 ? whisper_lang_str(whisper_full_lang_id(ctx)) : NULL;
    at += (size_t) snprintf(out + at, cap - at, "{\"rc\":%d,\"lang\":\"%s\",\"words\":[", rc, found ? found : "");
    for (int i = 0; i < segs; i++) {
        const char *text = whisper_full_get_segment_text(ctx, i);
        double t0 = whisper_full_get_segment_t0(ctx, i) / 100.0, t1 = whisper_full_get_segment_t1(ctx, i) / 100.0; // 10 ms steps
        at += (size_t) snprintf(out + at, cap - at, "%s{\"text\":\"", i ? "," : "");
        at = put(out, at, cap, text);
        at += (size_t) snprintf(out + at, cap - at, "\",\"start\":%.2f,\"end\":%.2f}", t0, t1);
    }
    snprintf(out + at, cap - at, "]}");
    if (lang) (*env)->ReleaseStringUTFChars(env, jlang, lang);
    size_t len = strlen(out);
    jbyteArray bytes = (*env)->NewByteArray(env, (jsize) len);
    if (bytes) (*env)->SetByteArrayRegion(env, bytes, 0, (jsize) len, (const jbyte *) out);
    free(out);
    return bytes;
}
