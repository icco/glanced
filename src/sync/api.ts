import type { Card, Line } from '../cards/model';

export const DEFAULT_API_BASE_URL = 'https://glanced.timeclimbers.com';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: string,
  ) {
    super(`api error ${status}: ${body}`);
    this.name = 'ApiError';
  }
}

export class UnauthorizedError extends Error {
  constructor() {
    super('unauthorized');
    this.name = 'UnauthorizedError';
  }
}

export interface PullPage {
  cards: Card[];
  lines: Line[];
  cursor: number;
  more: boolean;
}

export interface Api {
  login(email: string, password: string): Promise<string>;
  logout(token: string): Promise<void>;
  push(
    token: string,
    body: { device_id: string; cards: Card[]; lines: Line[] },
  ): Promise<{ accepted: number }>;
  pull(token: string, cursor: number, limit: number): Promise<PullPage>;
}

export function createApi(baseUrl: string, fetchFn: typeof fetch = fetch): Api {
  const root = baseUrl.replace(/\/+$/, '');

  async function call<T>(
    path: string,
    init: { method: string; token?: string; body?: unknown },
  ): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (init.token) {
      headers.Authorization = `Bearer ${init.token}`;
    }
    const res = await fetchFn(root + path, {
      method: init.method,
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    if (res.status === 401 && init.token) {
      throw new UnauthorizedError();
    }
    if (!res.ok) {
      throw new ApiError(res.status, await res.text());
    }
    return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
  }

  return {
    login: async (email, password) =>
      (
        await call<{ token: string }>('/v1/auth/login', {
          method: 'POST',
          body: { email, password },
        })
      ).token,
    logout: token => call<void>('/v1/auth/logout', { method: 'POST', token }),
    push: (token, body) =>
      call('/v1/sync/push', { method: 'POST', token, body }),
    pull: (token, cursor, limit) =>
      call(`/v1/sync/pull?cursor=${cursor}&limit=${limit}`, {
        method: 'GET',
        token,
      }),
  };
}
