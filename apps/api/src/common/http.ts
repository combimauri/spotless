export class HttpStatusError extends Error {
  constructor(
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(`Upstream HTTP ${status}`);
    this.name = 'HttpStatusError';
  }
}

export interface FetchJsonOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  headers?: Record<string, string>;
}

const USER_AGENT = 'SpotlessWrapped/1.0 (+https://github.com/)';

/** GET a JSON document with a timeout. Throws HttpStatusError on non-2xx (body parsed when possible). */
export async function fetchJson<T = unknown>(url: string, options: FetchJsonOptions = {}): Promise<T> {
  const timeout = AbortSignal.timeout(options.timeoutMs ?? 10_000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  const res = await fetch(url, {
    signal,
    headers: { accept: 'application/json', 'user-agent': USER_AGENT, ...options.headers },
  });
  const text = await res.text();
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : undefined;
  } catch {
    body = text;
  }
  if (!res.ok) throw new HttpStatusError(res.status, body);
  return body as T;
}
