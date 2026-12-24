// @vitest-environment node
// Node's structuredClone copies its own Blob; jsdom's Blob would be stored as an empty object.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { indexedDbOutbox as outbox, newRecord, type OutboxRecord } from './outboxStore';

const png = () => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'my-holiday.png', { type: 'image/png' });
const record = (over: Partial<OutboxRecord> = {}): OutboxRecord => ({ ...newRecord('u1', { caption: 'round 12', file: png() }), ...over });

/** Writes a row the way an older version or another script could have left it. */
function putRaw(row: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('s3t-outbox', 1);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const tx = req.result.transaction('posts', 'readwrite');
      tx.objectStore('posts').put(row);
      tx.oncomplete = () => {
        req.result.close();
        resolve();
      };
    };
  });
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe('indexedDbOutbox', () => {
  it('gives back what was stored, image bytes included', async () => {
    const r = record();
    await outbox.add(r);
    const [stored] = await outbox.list('u1');
    expect(stored).toEqual(r);
    expect(stored?.image.type).toBe('image/png');
    expect([...new Uint8Array(await stored!.image.arrayBuffer())]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  it('lists only the records of the asked account, oldest first', async () => {
    const late = record({ createdAt: '2026-12-25T10:00:02.000Z' });
    const early = record({ createdAt: '2026-12-25T10:00:01.000Z' });
    await outbox.add(late);
    await outbox.add(early);
    await outbox.add(record({ uid: 'u2' }));
    expect((await outbox.list('u1')).map((r) => r.clientRequestId)).toEqual([early.clientRequestId, late.clientRequestId]);
    expect(await outbox.list('nobody')).toEqual([]);
  });

  it('stores no token, signed URL or file name', async () => {
    expect(Object.keys(record()).sort()).toEqual(['caption', 'clientRequestId', 'createdAt', 'image', 'status', 'uid']);
    const leaky = { ...record(), token: 'secret' } as OutboxRecord;
    await expect(outbox.add(leaky)).rejects.toThrow();
    expect(await outbox.list('u1')).toEqual([]);
  });

  it('ignores rows that do not match the schema', async () => {
    const good = record();
    await outbox.add(good);
    await putRaw({ ...record(), caption: 42 });
    await putRaw({ ...record(), image: new Blob(['<svg/>'], { type: 'image/svg+xml' }) });
    await putRaw({ ...record(), uploadUrl: 'https://bucket/put?signature=1' });
    expect((await outbox.list('u1')).map((r) => r.clientRequestId)).toEqual([good.clientRequestId]);
  });

  it('changes the status, clears an old error and refuses a second record with the same id', async () => {
    const r = record();
    await outbox.add(r);
    await outbox.setStatus(r.clientRequestId, 'failed', 'Refused');
    expect(await outbox.list('u1')).toMatchObject([{ status: 'failed', error: 'Refused' }]);
    await outbox.setStatus(r.clientRequestId, 'queued');
    expect(await outbox.list('u1')).toEqual([r]);
    await expect(outbox.add(r)).rejects.toThrow();
  });

  it('a status change does not bring a removed record back', async () => {
    const r = record();
    await outbox.add(r);
    await outbox.remove(r.clientRequestId);
    await outbox.setStatus(r.clientRequestId, 'failed', 'late');
    expect(await outbox.list('u1')).toEqual([]);
  });
});
