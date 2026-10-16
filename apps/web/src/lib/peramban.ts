// Best-effort in-app browser sniffing (WhatsApp, Instagram, Facebook,
// Line, TikTok): those webviews break camera and install, so we ask the
// user to open the page in Chrome or Safari instead.
const POLA = [/wv|webview/i, /whatsapp/i, /instagram/i, /fbav|fban|fbios|facebook/i, /line/i, /tiktok|musically|bytedance/i];

export function perambanAplikasi(ua?: string): boolean {
  return POLA.some((p) => p.test(ua ?? navigator.userAgent));
}
