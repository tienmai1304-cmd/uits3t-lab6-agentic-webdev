import { afterEach, describe, expect, it, vi } from 'vitest';
import { publishPost } from '../media/publishPost';
import { newRecord } from './outboxStore';
import { createSender } from './sendPost';

vi.mock('../media/publishPost', () => ({ publishPost: vi.fn(async () => ({ _id: '1' })) }));
afterEach(() => vi.mocked(publishPost).mockClear());

const record = newRecord('u1', { caption: 'c', file: new File(['x'], 'e.png', { type: 'image/png' }) });
const ctx = () => ({ signal: new AbortController().signal, onProgress: () => {} });

describe('createSender', () => {
  it('asks for a new token on every attempt and always sends the same id', async () => {
    let n = 0;
    const send = createSender({ getIdToken: async () => `token-${++n}` }, 'fan');
    await send(record, ctx());
    await send(record, ctx());
    expect(vi.mocked(publishPost).mock.calls.map((c) => c[0])).toEqual(['token-1', 'token-2']);
    expect(vi.mocked(publishPost).mock.calls.map((c) => c[1].clientRequestId)).toEqual([record.clientRequestId, record.clientRequestId]);
  });

  it('sends nothing when the account changed while the token was fetched', async () => {
    const session = new AbortController();
    const getIdToken = async () => {
      session.abort();
      return 'token-of-the-next-account';
    };
    await expect(createSender({ getIdToken }, 'fan')(record, { ...ctx(), signal: session.signal })).rejects.toThrow();
    expect(publishPost).not.toHaveBeenCalled();
  });

  it('reports a lost connection during the token refresh as "no answer"', async () => {
    const offline = Object.assign(new Error('Firebase: Error'), { code: 'auth/network-request-failed' });
    await expect(createSender({ getIdToken: () => Promise.reject(offline) }, 'fan')(record, ctx())).rejects.toMatchObject({ status: 0 });
    await expect(createSender({ getIdToken: async () => null }, 'fan')(record, ctx())).rejects.toThrow('session expired');
  });
});
