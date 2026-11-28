// sync-write.js — write a file of the device where the browser has no createWritable (Safari before iOS 26, 28.11.).
//
// Purpose:   local.js writes every take with FileSystemFileHandle.createWritable(). Safari on iPhone and iPad has it
//            only since iOS 26 (September 2025); from iOS 15.2 to 18 it writes the browser's private file system only
//            through createSyncAccessHandle(), and that only inside a worker. Without this file an iPhone on iOS 18
//            would take, show "saved" and keep nothing. Two halves, one file, so both are read together:
//              syncWrite / syncOpen   what the worker does, over any directory handle (tests give one in memory):
//                                     folders made, the file made, every byte written where it belongs, flushed, closed;
//                                     a write that breaks removes the file (local.js promises: nothing half is kept)
//              workerWriter           what the page holds: the same two calls as messages to that worker
//                                     (sync-write-worker.js), one answer per message, in order
// Depends:   a directory handle whose files have createSyncAccessHandle (OPFS in a worker: Safari ≥ 15.2, Chrome ≥ 102)
// Test:      tests/storage.test.mjs ("sync write")
// Limits:    one write at a time per file (the browser locks a file while a sync handle is open; a second open waits
//            for the first to close) · a piece is copied once into the worker (moved, not copied, where the bytes
//            are an ArrayBuffer of their own) · the worker is made at the first write and kept: ≈ 0.2 MB of memory.

/** Walk to the folder of path (made where missing) → { dir, name }. */
async function folderOf(root, path) {
  const parts = path.split('/');
  let dir = root;
  for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create: true });
  return { dir, name: parts.at(-1) };
}

/**
 * Open path for writing from its start (the worker's half). → { piece(bytes), close() → size, abort() }.
 * The file is made empty first: what was there before is not kept (local.js has checked that nothing was there).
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

/** Write a whole file (the worker's half). → its size */
export async function syncWrite(root, path, bytes) {
  const w = await syncOpen(root, path);
  try { w.piece(bytes); return w.close(); } catch (err) { await w.abort(); throw err; }
}

/**
 * The page's half: write through a worker. makeWorker() → an object with postMessage and onmessage (a Worker of
 * sync-write-worker.js; tests give one that runs syncWrite in the same thread). → { write(path, bytes), writeFrom(path,
 * pieces, { piece }) } – the same as LocalStore's own, so local.js can hand over without knowing which it is.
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
  const own = (b) => (typeof b === 'string' ? new TextEncoder().encode(b) : b instanceof Uint8Array ? b : new Uint8Array(b));
  const movable = (u) => (u.byteOffset === 0 && u.byteLength === u.buffer.byteLength ? [u.buffer] : []); // only a buffer of its own is moved
  return {
    async write(path, bytes) { const u = own(bytes); return ask({ op: 'write', path, bytes: u }, movable(u)); },
    async writeFrom(path, pieces, { piece = 8 * 2 ** 20 } = {}) {
      const file = await ask({ op: 'open', path });
      try {
        for (let at = 0; at < pieces.size; at += piece) {
          const part = await pieces.slice(at, Math.min(at + piece, pieces.size));
          const u = own(part instanceof Uint8Array || typeof part === 'string' ? part : new Uint8Array(await part.arrayBuffer()));
          await ask({ op: 'piece', file, bytes: u }, movable(u));
        }
        return await ask({ op: 'close', file });
      } catch (err) {
        await ask({ op: 'abort', file }).catch(() => {});
        throw err;
      }
    },
  };
}

/**
 * What the worker answers to one message (sync-write-worker.js calls this; tests too). open files stay in `files`
 * between messages. → the result to send back
 */
export async function answer(root, files, msg) {
  switch (msg.op) {
    case 'write': return syncWrite(root, msg.path, msg.bytes);
    case 'open': { const id = `f${files.size + 1}.${msg.id}`; files.set(id, await syncOpen(root, msg.path)); return id; }
    case 'piece': return files.get(msg.file).piece(msg.bytes);
    case 'close': { const f = files.get(msg.file); files.delete(msg.file); return f.close(); }
    case 'abort': { const f = files.get(msg.file); files.delete(msg.file); await f?.abort(); return true; }
    default: throw new Error(`sync write: no ${msg.op}`);
  }
}
