/** A failed request with its HTTP status, so callers can tell a refusal (4xx) from an outage. 0 = no answer at all. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Sends multipart data with the browser's native FormData.
 * Deliberately sets NO Content-Type header: the browser computes
 * `multipart/form-data; boundary=...` itself. (Legacy code imported the
 * Node-only 'form-data' package and hand-wrote the boundary, which breaks Vite bundles.)
 */
export async function postFormData(url: string, body: FormData, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(url, { ...init, method: 'POST', body });
  if (!res.ok) throw new Error(`Request failed with HTTP ${res.status}`);
  return res;
}
