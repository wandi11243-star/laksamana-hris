// Thin fetch client for the v1 envelope {data,meta} / {error:{code,message,details}}.
export interface ApiErrorShape {
  code: string;
  message: string;
  details?: Record<string, unknown>;
}

export class ApiError extends Error {
  code: string;
  status: number;
  details?: Record<string, unknown>;

  constructor(status: number, err: ApiErrorShape) {
    super(err.message);
    this.status = status;
    this.code = err.code;
    this.details = err.details;
  }
}

export interface ClientOptions {
  baseUrl: string;
  getToken?: () => string | null | Promise<string | null>;
  /** Called with every failed answer just before it is thrown (the caller still gets the throw). */
  onError?: (e: ApiError) => void;
}

export function createClient(opts: ClientOptions) {
  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await opts.getToken?.();
    const headers = new Headers(init.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const isForm = init.body instanceof FormData;
    if (!isForm && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    const res = await fetch(`${opts.baseUrl}${path}`, { ...init, headers });
    const json = (await res.json().catch(() => null)) as {
      data?: T;
      meta?: Record<string, number | string>;
      error?: ApiErrorShape;
    } | null;
    if (!res.ok || !json || 'error' in (json ?? {})) {
      const shape = json?.error ?? { code: 'unknown', message: `HTTP ${res.status}` };
      const galat = new ApiError(res.status, shape);
      opts.onError?.(galat);
      throw galat;
    }
    return (json as { data: T }).data;
  }

  // Paginated reads: the same envelope, keeping `meta` (totals, pages).
  async function requestHalaman<T, M>(path: string): Promise<{ data: T; meta: M }> {
    const token = await opts.getToken?.();
    const headers = new Headers();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    headers.set('Content-Type', 'application/json');
    const res = await fetch(`${opts.baseUrl}${path}`, { headers });
    const json = (await res.json().catch(() => null)) as {
      data?: T;
      meta?: M;
      error?: ApiErrorShape;
    } | null;
    if (!res.ok || !json || 'error' in (json ?? {})) {
      const shape = json?.error ?? { code: 'unknown', message: `HTTP ${res.status}` };
      throw new ApiError(res.status, shape);
    }

    return { data: (json as { data: T }).data, meta: (json as { meta: M }).meta };
  }

  return {
    get: <T>(path: string) => request<T>(path),
    halaman: <T, M>(path: string) => requestHalaman<T, M>(path),
    post: <T>(path: string, body?: unknown) =>
      request<T>(path, {
        method: 'POST',
        body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
      }),
    patch: <T>(path: string, body?: unknown) =>
      request<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) }),
    put: <T>(path: string, body?: unknown) =>
      request<T>(path, { method: 'PUT', body: JSON.stringify(body ?? {}) }),
    del: <T>(path: string, body?: unknown) => request<T>(path, { method: 'DELETE', body: JSON.stringify(body ?? {}) }),
  };
}

export type ApiClient = ReturnType<typeof createClient>;
