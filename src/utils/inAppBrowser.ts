const IN_APP_UA_RE = /(Zalo|FBAN|FBAV|FB_IAB|Instagram|\bLine\b|;\s*wv\))/i;
const SESSION_INTERSTITIAL_KEY = 'mm_inapp_interstitial_dismissed';

export interface InAppBrowserInfo {
  isInApp: boolean;
  appName: string | null;
  isAndroid: boolean;
  isIOS: boolean;
}

export function detectInAppBrowser(userAgent?: string): InAppBrowserInfo {
  const ua =
    userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent || '' : '');

  const isAndroid = /Android/i.test(ua);
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isInApp = IN_APP_UA_RE.test(ua);

  let appName: string | null = null;
  if (isInApp) {
    if (/Zalo/i.test(ua)) {
      appName = 'Zalo';
    } else if (/FBAN|FBAV|FB_IAB/i.test(ua)) {
      appName = 'Facebook / Messenger';
    } else if (/Instagram/i.test(ua)) {
      appName = 'Instagram';
    } else if (/\bLine\b/i.test(ua)) {
      appName = 'Line';
    } else {
      appName = 'ứng dụng';
    }
  }

  return {
    isInApp,
    appName,
    isAndroid,
    isIOS,
  };
}

export function isHttpWebUrl(protocol?: string): boolean {
  const proto =
    protocol ??
    (typeof window !== 'undefined' ? window.location.protocol : '');
  return proto === 'http:' || proto === 'https:';
}

export function detectEmbeddedInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function shouldShowInAppBrowserPrompt(params?: {
  userAgent?: string;
  protocol?: string;
  inIframe?: boolean;
  scormActive?: boolean;
}): boolean {
  const info = detectInAppBrowser(params?.userAgent);
  if (!info.isInApp) return false;
  if (!isHttpWebUrl(params?.protocol)) return false;
  const inIframe = params?.inIframe ?? detectEmbeddedInIframe();
  if (inIframe) return false;
  if (params?.scormActive) return false;
  return true;
}

export function buildAndroidChromeIntentUrl(
  pageUrl: string,
  options?: { includeFallback?: boolean },
): string {
  const trimmed = pageUrl.trim();
  if (!trimmed) return '';

  let scheme = 'https';
  try {
    const parsed = new URL(trimmed);
    const proto = parsed.protocol.replace(':', '').toLowerCase();
    if (proto === 'http' || proto === 'https') {
      scheme = proto;
    }
  } catch {
    if (/^http:\/\//i.test(trimmed)) {
      scheme = 'http';
    }
  }

  const withoutScheme = trimmed.replace(/^https?:\/\//i, '');
  if (options?.includeFallback) {
    return `intent://${withoutScheme}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(trimmed)};end`;
  }
  return `intent://${withoutScheme}#Intent;scheme=${scheme};package=com.android.chrome;end`;
}

export function isInAppInterstitialDismissedForSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(SESSION_INTERSTITIAL_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissInAppInterstitialForSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_INTERSTITIAL_KEY, '1');
  } catch {
    // Ignore storage access errors in restricted webviews
  }
}
