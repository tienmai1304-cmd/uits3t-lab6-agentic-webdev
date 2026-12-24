import { z } from 'zod';
import { ALLOWED_MIME, MAX_BYTES } from '../media/mediaApi';

/**
 * One post that still has to reach the server. Strict on purpose: a token or a signed URL
 * must never be stored, both are fetched again at the moment of sending.
 */
export const OutboxRecordSchema = z.strictObject({
  /** Made once per user action and sent with every attempt, so the server stores one post at most. */
  clientRequestId: z.uuid(),
  /** Only this account may send, see or discard the record. */
  uid: z.string().min(1),
  caption: z.string().min(1).max(280),
  image: z
    .instanceof(Blob)
    .refine((b) => b.size > 0 && b.size <= MAX_BYTES)
    .refine((b) => (ALLOWED_MIME as readonly string[]).includes(b.type)),
  createdAt: z.iso.datetime(),
  /** queued: sent as soon as possible. failed: waits for Retry or Discard. */
  status: z.enum(['queued', 'failed']),
  error: z.string().optional(),
});
export type OutboxRecord = z.infer<typeof OutboxRecordSchema>;

export interface OutboxStore {
  add(record: OutboxRecord): Promise<void>;
  /** Records of one account, oldest first. */
  list(uid: string): Promise<OutboxRecord[]>;
  /** Does nothing when the record is gone, so a post discarded in another tab does not come back. */
  setStatus(id: string, status: OutboxRecord['status'], error?: string): Promise<void>;
  remove(id: string): Promise<void>;
}

const DB_NAME = 's3t-outbox';
const STORE = 'posts';
const BY_UID = 'uid';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'clientRequestId' }).createIndex(BY_UID, 'uid');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB could not be opened'));
  });
}

/** Runs `work` in one transaction. Resolves only when the data is really stored, not when the request succeeded. */
async function transact<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore, done: (value: T) => void) => void): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let result: T | undefined;
      tx.oncomplete = () => resolve(result);
      tx.onabort = tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
      work(tx.objectStore(STORE), (value) => (result = value));
    });
  } finally {
    db.close();
  }
}

/** Plain IndexedDB. A connection per operation, so an idle tab never blocks an upgrade in another one. */
export const indexedDbOutbox: OutboxStore = {
  async add(record) {
    const valid = OutboxRecordSchema.parse(record);
    await transact('readwrite', (store) => void store.add(valid));
  },
  async list(uid) {
    const rows = await transact<unknown[]>('readonly', (store, done) => {
      const req = store.index(BY_UID).getAll(uid);
      req.onsuccess = () => done(req.result);
    });
    // Anything on disk is untrusted input: an unreadable row is left alone, never sent.
    return (rows ?? [])
      .flatMap((row) => {
        const parsed = OutboxRecordSchema.safeParse(row);
        return parsed.success ? [parsed.data] : [];
      })
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },
  async setStatus(id, status, error) {
    await transact('readwrite', (store) => {
      const req = store.get(id);
      req.onsuccess = () => {
        const parsed = OutboxRecordSchema.safeParse(req.result);
        if (!parsed.success) return;
        const next: OutboxRecord = { ...parsed.data, status };
        delete next.error;
        store.put(error ? { ...next, error } : next);
      };
    });
  },
  async remove(id) {
    await transact('readwrite', (store) => void store.delete(id));
  },
};

export function newRecord(uid: string, draft: { caption: string; file: File }): OutboxRecord {
  return {
    clientRequestId: crypto.randomUUID(),
    uid,
    caption: draft.caption,
    // A plain Blob: the file name is not needed and may say something about its owner.
    image: new Blob([draft.file], { type: draft.file.type }),
    createdAt: new Date().toISOString(),
    status: 'queued',
  };
}
