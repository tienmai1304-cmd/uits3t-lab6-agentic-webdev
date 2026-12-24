import { ApiError } from '../../lib/http';
import type { AuthClient } from '../auth';
import { publishPost } from '../media/publishPost';
import type { SendPost } from './flushOutbox';

/** Firebase reports a lost connection while refreshing the token with this code. */
const isTokenNetworkError = (err: unknown) => (err as { code?: unknown } | null)?.code === 'auth/network-request-failed';

/** One attempt with a token and an upload signature that are new every time; neither is ever stored. */
export function createSender(client: Pick<AuthClient, 'getIdToken'>, username: string): SendPost {
  return async (record, { signal, onProgress }) => {
    const token = await client.getIdToken().catch((err: unknown) => {
      throw isTokenNetworkError(err) ? new ApiError(0, 'Your sign-in could not be refreshed. Check your connection.') : err;
    });
    // The account may have changed while the token was fetched: never send under another name.
    signal.throwIfAborted();
    if (!token) throw new Error('Your session expired. Sign in again.');
    return publishPost(
      token,
      { file: record.image, caption: record.caption, username, clientRequestId: record.clientRequestId },
      { signal, deadline: signal, onProgress },
    );
  };
}
