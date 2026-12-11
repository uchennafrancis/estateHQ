export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function failure(response: Response): Promise<ApiError> {
  const fallback =
    response.status >= 500
      ? 'The server had a problem. Nothing was saved. Please try again.'
      : 'That did not work. Please check the details and try again.';
  const body: unknown = await response.json().catch(() => null);
  const detail =
    body && typeof body === 'object' && 'detail' in body && typeof body.detail === 'string'
      ? body.detail
      : fallback;
  return new ApiError(detail, response.status);
}

/** Every API call goes through here. Sessions travel in an HttpOnly cookie, never in script. */
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: {
        'X-EHQ-Client': 'web',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' })
      },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
  } catch {
    throw new ApiError('You appear to be offline. Check your connection and try again.', 0);
  }
  if (!response.ok) throw await failure(response);
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

/** Sends a photo straight to storage: Cloudflare R2, or the API's own folder in development. */
export async function putFile(
  url: string,
  headers: Record<string, string>,
  file: Blob
): Promise<void> {
  const isLocal = url.startsWith('/');
  const response = await fetch(url, {
    method: 'PUT',
    headers: isLocal ? { ...headers, 'X-EHQ-Client': 'web' } : headers,
    body: file
  }).catch(() => null);
  if (!response?.ok) throw new ApiError('The photo did not upload. Please try again.', 0);
}

export const receiptUrl = (receiptNo: string): string =>
  `/api/billing/receipts/${encodeURIComponent(receiptNo)}/download`;
