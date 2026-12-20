const TOKEN_KEY = 'libraverse_jwt_v2';
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (!token) {
      localStorage.removeItem(TOKEN_KEY);
    } else {
      localStorage.setItem(TOKEN_KEY, token);
    }
  } catch {
    // Ignore storage errors
  }
}

const TRANSIENT_GATEWAY_STATUSES = new Set([502, 503, 504]);

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getAuthToken();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res: Response | null = null;
  let lastNetworkError: unknown = null;

  // Retry transient Vite proxy / backend restart glitches (502/503/504/ECONNREFUSED)
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const targetUrl = path.startsWith('http') ? path : `${API_BASE}${path}`;
      res = await fetch(targetUrl, {
        ...options,
        headers,
      });
      if (!TRANSIENT_GATEWAY_STATUSES.has(res.status) || attempt === 2) {
        break;
      }
    } catch (err) {
      lastNetworkError = err;
      if (attempt === 2) break;
    }
    await delay(450 * (attempt + 1));
  }

  if (!res) {
    throw new Error(
      lastNetworkError instanceof Error
        ? `Unable to reach backend server (${lastNetworkError.message}). Please try again.`
        : 'Unable to reach backend server. Please try again.'
    );
  }

  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }

  if (!res.ok) {
    if (TRANSIENT_GATEWAY_STATUSES.has(res.status)) {
      throw new Error(
        `Backend server is temporarily unavailable (HTTP ${res.status}). Please retry in a moment.`
      );
    }
    throw new Error(
      String(data.error || `Request failed with status ${res.status}`)
    );
  }
  return data as T;
}
