import type { PackFiles } from '../art/packs.js';
import { fresh, readPractice, type Practice } from './session.js';

export function database() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('qows-local', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('practice');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('blocked'));
  });
}

function read<T>(db: IDBDatabase, key: string) {
  return new Promise<T | undefined>((resolve, reject) => {
    const req = db.transaction('practice').objectStore('practice').get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// A single transaction compares the previous sequence and writes the entire
// settled snapshot, including the pending reply. Packs live under a separate key.
function compareAndSwap(db: IDBDatabase, next: Practice, pack?: PackFiles | null) {
  return new Promise<Practice>((resolve, reject) => {
    const tx = db.transaction('practice', 'readwrite');
    const store = tx.objectStore('practice');
    const get = store.get('current');
    let saved = next;
    get.onsuccess = () => {
      if ((get.result?.sequence ?? 0) !== next.sequence - 1) {
        saved = get.result;
        return;
      }
      store.put(next, 'current');
      if (pack) store.put(pack, 'pack');
      if (pack === null) store.delete('pack');
    };
    tx.oncomplete = () => resolve(saved);
    tx.onabort = () => reject(tx.error);
  });
}

export class LocalSession {
  private channel: BroadcastChannel | undefined;
  private listeners = new Set<() => void>();
  private queue = Promise.resolve();
  private constructor(
    private db: IDBDatabase | null,
    private data: Practice,
  ) {
    if (db && typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel('qows-practice');
      this.channel.onmessage = () => void this.refresh();
    }
  }
  static async open() {
    try {
      const db = await database();
      const raw = await read<Practice>(db, 'current');
      if (raw) return new LocalSession(db, readPractice(raw));
      const s = fresh();
      s.settings = {
        ...s.settings,
        reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      };
      return new LocalSession(db, await compareAndSwap(db, { ...s, sequence: 1 }));
    } catch {
      return new LocalSession(null, fresh());
    }
  }
  snapshot = () => this.data;
  get temporary() {
    return !this.db;
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  private notify(value: Practice) {
    this.data = value;
    this.listeners.forEach((fn) => fn());
  }
  private fallback() {
    this.db?.close();
    this.db = null;
    this.channel?.close();
    this.channel = undefined;
  }
  pack() {
    return this.db ? read<PackFiles>(this.db, 'pack') : Promise.resolve(undefined);
  }
  async refresh() {
    if (!this.db) return;
    try {
      const latest = await read<Practice>(this.db, 'current');
      if (latest && latest.sequence > this.data.sequence) this.notify(readPractice(latest));
    } catch {
      this.fallback();
      this.notify({ ...this.data });
    }
  }
  // Draft edits and completed actions use the same serial writer. A stale
  // command is discarded on conflict, never replayed on the incoming turn.
  commit(
    change: (current: Practice) => Practice | null,
    pack?: PackFiles | null,
  ): Promise<boolean> {
    let success = false;
    const task = this.queue.then(async () => {
      const updated = change(this.data);
      if (!updated) return;
      const next = { ...updated, sequence: this.data.sequence + 1 };
      let saved = next;
      if (this.db) {
        try {
          saved = await compareAndSwap(this.db, next, pack);
        } catch {
          this.fallback();
        }
      }
      success = saved === next;
      if (saved.sequence >= this.data.sequence) this.notify(success ? next : readPractice(saved));
      if (success) this.channel?.postMessage(next.sequence);
    });
    this.queue = task.catch(() => {});
    return task.then(() => success);
  }
}
