import { useCallback, useEffect, useState } from 'react';
import { TOKEN_KEY } from './konfig';

/*
 * Web Push through the laksamana-push service, mounted on this site at /push/*
 * (same origin, so no CORS). The service maps a subscription to whoever the
 * Bearer token belongs to (staff or `dw:<id>`); the API sends with app 'hris'.
 */

const BASIS = '/push';

export type IzinPush = 'tidak-didukung' | 'belum' | 'diizinkan' | 'ditolak';

/** iOS only offers push to an installed (home screen) app; there PushManager is missing in the browser. */
export function pushDidukung(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export function izinPush(): IzinPush {
  if (!pushDidukung()) return 'tidak-didukung';
  const p = Notification.permission;
  return p === 'granted' ? 'diizinkan' : p === 'denied' ? 'ditolak' : 'belum';
}

function kunciVapid(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function kirim(path: string, body: unknown): Promise<void> {
  const token = localStorage.getItem(TOKEN_KEY);
  if (!token) throw new Error('belum masuk');
  const r = await fetch(BASIS + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`push ${path} ${r.status}`);
}

/**
 * Subscribe this device for the signed-in account. Reuses an existing
 * subscription, so calling it on every start keeps the account mapping fresh
 * (a shared phone moves to whoever signed in last).
 */
export async function langganan(): Promise<void> {
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const r = await fetch(`${BASIS}/vapid`);
    if (!r.ok) throw new Error(`push vapid ${r.status}`);
    const { key } = (await r.json()) as { key: string };
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: kunciVapid(key) });
  }
  await kirim('/subscribe', { subscription: sub.toJSON() });
}

/** Ask the browser, then subscribe. Resolves with the permission the person chose. */
export async function mintaIzin(): Promise<IzinPush> {
  if (!pushDidukung()) return 'tidak-didukung';
  const p = await Notification.requestPermission();
  if (p === 'granted') {
    try {
      await langganan();
    } catch {
      // Permission is kept; the next start subscribes again.
    }
  }
  return izinPush();
}

/** On sign-out: this device stops getting this account's notifications. Best effort, never throws. */
export async function berhentiLangganan(): Promise<void> {
  if (!pushDidukung()) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await kirim('/unsubscribe', { endpoint: sub.endpoint }).catch(() => undefined);
    await sub.unsubscribe();
  } catch {
    // Signing out never waits on push.
  }
}

/** Current permission, refreshed after the person answers; also re-subscribes once when already allowed. */
export function useIzinPush(aktif: boolean) {
  const [izin, setIzin] = useState<IzinPush>(izinPush);

  useEffect(() => {
    if (!aktif || izin !== 'diizinkan') return;
    langganan().catch(() => undefined);
  }, [aktif, izin]);

  const minta = useCallback(async () => {
    setIzin(await mintaIzin());
  }, []);

  return { izin, minta };
}
