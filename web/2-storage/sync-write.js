// sync-write.js — write a wavelet of the device where the browser has no createWritable (Safari before iOS 26, 28.11.).
//
// Purpose:   local-storage.js writes every take with FileSystemFileHandle.createWritable(). Safari on iPhone and iPad has it
//            only since iOS 26 (September 2025); from iOS 15.2 to 18 it writes the browser's private wavelet system only
//            through createSyncAccessHandle(), and that only inside a worker. Without this wavelet an iPhone on iOS 18
//            would take, show "saved" and keep nothing. Two halves, one wavelet, so both are read together:
//              syncWrite / syncOpen   what the worker does, over any directory handle (tests give one in memory):
//                                     folders made, the wavelet made, every byte written where it belongs, flushed, closed;
//                                     a write that breaks removes the wavelet (local-storage.js promises: nothing half is kept)
//              workerWriter           what the page holds: the same two calls as messages to that worker
//                                     (sync-write-worker.js), one answer per message, in order
// Depends:   a directory handle whose wavelets have createSyncAccessHandle (OPFS in a worker: Safari ≥ 15.2, Chrome ≥ 102)
// Test:      tests/storage.test.mjs ("sync write")
// Limits:    one write at a time per wavelet (the browser locks a wavelet while a sync handle is open; a second open waits
//            for the first to close) · bytes given by the caller are copied into the worker (they may go on to other
//            sharing points), a piece read from a Blob here is moved · the worker is made at the first write and kept:
//            ≈ 0.2 MB of memory.

/** Walk to the folder of path (made where missing) → { dir, name }. */
async function folderOf(root, path) {
  const parts = path.split('/');
  let dir = root;
  for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
  return { dir, name: parts.at(-1) };
}

/**
 * Open path for writing from its start (the worker's half). → { piece(bytes), close() → size, abort() }.
 * The wavelet is made empty first: what was there before is not kept (local-storage.js has checked that nothing was there).
 */
export async function syncOpen(root, path) {
  const { dir, name } = await folderOf(root, path);
  const handle = await (await dir.getFileHandle(name, { create: true })).createSyncAccessHandle();
  let at = 0, open = true;
  handle.truncate(0);
  return {
    piece(bytes) {
      const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      let done = 0;
      while (done < data.length) done += handle.write(data.subarray(done), { at: at + done }); // a write may take fewer bytes than given
      at += data.length;
      return at;
    },
    close() { if (open) { handle.flush(); handle.close(); open = false; } return at; },
    async abort() {
      if (open) { try { handle.close(); } catch { /* closed already */ } open = false; }
      try { await dir.removeEntry(name); } catch { /* gone already */ }
    },
  };
}

/** Write a whole wavelet (the worker's half). → its size */
export async function syncWrite(root, path, bytes) {
  const w = await syncOpen(root, path);
  try { w.piece(bytes); return w.close(); } catch (err) { await w.abort(); throw err; }
}

/**
 * The page's half: write through a worker. makeWorker() → an object with postMessage and onmessage (a Worker of
 * sync-write-worker.js; tests give one that runs syncWrite in the same thread). → { write(path, bytes), writeFrom(path,
 * pieces, { piece }) } – the same as LocalStorage's own, so local-storage.js can hand over without knowing which it is.
 */
export function workerWriter(makeWorker) {
  let worker = null, n = 0;
  const waiting = new Map();
  const ask = (msg, move = []) => new Promise((ok, no) => {
    if (!worker) {
      worker = makeWorker();
      worker.onmessage = ({ data }) => { const w = waiting.get(data.id); if (!w) return; waiting.delete(data.id); if (data.error) w.no(new Error(data.error)); else w.ok(data.result); };
      worker.onerror = (e) => { for (const w of waiting.values()) w.no(new Error(`sync write: ${e?.message || 'the worker failed'}`)); waiting.clear(); worker = null; };
    }
    const id = ++n;
    waiting.set(id, { ok, no });
    worker.postMessage({ ...msg, id }, move);
  });
  const asBytes = (b) => (typeof b === 'string' ? new TextEncoder().encode(b) : b instanceof Uint8Array ? b : new Uint8Array(b));
  return {
    // the caller's bytes are copied into the worker, never moved: they may still be written to other sharing points
    async write(path, bytes) { return ask({ op: 'write', path, bytes: asBytes(bytes) }); },
    async writeFrom(path, pieces, { piece = 8 * 2 ** 20 } = {}) {
      const wavelet = await ask({ op: 'open', path });
      try {
        for (let at = 0; at < pieces.size; at += piece) {
          const part = await pieces.slice(at, Math.min(at + piece, pieces.size));
          if (part instanceof Uint8Array || typeof part === 'string') { await ask({ op: 'piece', file: wavelet, bytes: asBytes(part) }); continue; } // a view of the caller's bytes: copied
          const u = new Uint8Array(await part.arrayBuffer()); // read here for this piece alone: moved, not copied
          await ask({ op: 'piece', file: wavelet, bytes: u }, [u.buffer]);
        }
        return await ask({ op: 'close', file: wavelet });
      } catch (err) {
        await ask({ op: 'abort', file: wavelet }).catch(() => {});
        throw err;
      }
    },
  };
}

/**
 * What the worker answers to one message (sync-write-worker.js calls this; tests too). open wavelets stay in `wavelets`
 * between messages. → the result to send back
 */
export async function answer(root, wavelets, msg) {
  switch (msg.op) {
    case 'write': return syncWrite(root, msg.path, msg.bytes);
    case 'open': { const id = `f${wavelets.size + 1}.${msg.id}`; wavelets.set(id, await syncOpen(root, msg.path)); return id; }
    case 'piece': return wavelets.get(msg.file).piece(msg.bytes);
    case 'close': { const f = wavelets.get(msg.file); wavelets.delete(msg.file); return f.close(); }
    case 'abort': { const f = wavelets.get(msg.file); wavelets.delete(msg.file); await f?.abort(); return true; }
    default: throw new Error(`sync write: no ${msg.op}`);
  }
}
