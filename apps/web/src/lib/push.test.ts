import { afterEach, describe, expect, it, vi } from 'vitest';
import { izinPush, langganan } from './push';

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

function pasangBrowser(permission: NotificationPermission, sub: unknown = null) {
  const subscribe = vi.fn(async () => ({ toJSON: () => ({ endpoint: 'https://push.example/baru', keys: {} }) }));
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', { permission });
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { ready: Promise.resolve({ pushManager: { getSubscription: async () => sub, subscribe } }) },
  });
  return subscribe;
}

describe('push', () => {
  it('membaca izin browser', () => {
    pasangBrowser('default');
    expect(izinPush()).toBe('belum');
    pasangBrowser('granted');
    expect(izinPush()).toBe('diizinkan');
  });

  it('berlangganan dengan kunci VAPID lalu mendaftarkannya dengan token akun', async () => {
    localStorage.setItem('hris_token', 'tok-1');
    const subscribe = pasangBrowser('granted');
    const fetchMock = vi.fn(async (url: string) =>
      url === '/push/vapid' ? new Response(JSON.stringify({ key: 'AQAB' })) : new Response('{"ok":true}'),
    );
    vi.stubGlobal('fetch', fetchMock);

    await langganan();

    expect(subscribe).toHaveBeenCalledWith(expect.objectContaining({ userVisibleOnly: true }));
    const [url, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toBe('/push/subscribe');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer tok-1');
    expect(JSON.parse(init.body as string)).toEqual({ subscription: { endpoint: 'https://push.example/baru', keys: {} } });
  });
});
