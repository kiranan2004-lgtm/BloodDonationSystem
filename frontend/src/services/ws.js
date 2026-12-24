/**
 * Build a backend WebSocket URL compatible with both local Vite proxy (/api -> /ws)
 * and split production deployments (Vercel frontend + Render HTTPS backend).
 */
export function buildWebSocketUrl(pathWithQuery) {
  const explicitWsBase = import.meta.env.VITE_WS_BASE_URL;
  const apiBase = import.meta.env.VITE_API_BASE_URL || '/api';
  let wsOrigin = '';

  if (explicitWsBase) {
    wsOrigin = explicitWsBase.replace(/\/+$/, '');
  } else if (/^https?:\/\//i.test(apiBase)) {
    const parsed = new URL(apiBase);
    const protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    wsOrigin = `${protocol}//${parsed.host}`;
  } else {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    wsOrigin = `${protocol}//${window.location.host}`;
  }

  const normalizedPath = pathWithQuery.startsWith('/') ? pathWithQuery : `/${pathWithQuery}`;
  return `${wsOrigin}${normalizedPath}`;
}
