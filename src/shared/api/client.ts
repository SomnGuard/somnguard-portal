import { parseApiError, logApiError } from './errors';
import { getAccessToken, getRefreshToken, setTokens, clearTokens } from './secureStorage';
import { endpoints } from './endpoints';

/**
 * Generic httpRequest utility, equivalent to Frontend-Job/assets/js/Services/api.js.
 * Centralizes fetch, headers, tokens, and error/204 handling.
 * URLs are never hardcoded; they are built in endpoints.ts using VITE_API_URL.
 * Errors are thrown as ApiError values with {status, code, details, traceId}; trace_id is
 * logged for support without exposing technical details to the user.
 * AC-004: supports httpOnly cookies (credentials:include) and automatic silent refresh on 401.
 */

let isRefreshing = false;
let failedQueue: Array<{ resolve: (v: unknown) => void; reject: (e: unknown) => void; url: string; method: string; data: unknown }> = [];

function processQueue(error: unknown): void {
  failedQueue.forEach((p) => {
    if (error) p.reject(error);
    else {
      // Retry the original request with the new token.
      httpRequest(p.url, p.method, p.data).then(p.resolve).catch(p.reject);
    }
  });
  failedQueue = [];
}

async function silentRefresh(): Promise<string | null> {
  if (isRefreshing) return null;
  const refreshToken = getRefreshToken();
  isRefreshing = true;
  try {
    // JavaScript cannot read the refresh token; the browser sends the HttpOnly cookie.
    const body = refreshToken ? { refresh_token: refreshToken } : {};
    const res = await fetch(endpoints.auth.refresh, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`refresh ${res.status}`);
    if (res.status === 204) return null;
    const data = (await res.json().catch(() => ({}))) as { accessToken?: string; access_token?: string; token?: string; refreshToken?: string; refresh_token?: string };
    const newAccess = data.accessToken ?? data.access_token ?? data.token ?? null;
    const newRefresh = data.refreshToken ?? data.refresh_token ?? null;
    if (newAccess || newRefresh) setTokens(newAccess ?? getAccessToken(), newRefresh ?? getRefreshToken());
    return newAccess;
  } catch {
    clearTokens();
    try {
      window.dispatchEvent(new CustomEvent('auth:session-expired'));
    } catch {}
    return null;
  } finally {
    isRefreshing = false;
  }
}

export async function httpRequest<T>(url: string, method: string, data: unknown = null, _retry = true, silentStatuses: number[] = []): Promise<T> {
  const token = getAccessToken();

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };

  const options: RequestInit = {
    method,
    headers,
    credentials: 'include',
  };

  if (data !== null && data !== undefined) {
    options.body = JSON.stringify(data);
  }

  const response = await fetch(url, options);

  if (!response.ok) {
    const errorBody: unknown = await response.json().catch(() => ({}));
    const apiError = parseApiError(response.status, errorBody);
    if (!silentStatuses.includes(apiError.status)) {
      logApiError(`httpRequest ${method} ${url} -> ${response.status}`, apiError);
    }

    // AC-004 silent refresh: for a 401 outside /login and /refresh, refresh and retry once.
    const isAuthUrl = url.includes('/auth/login') || url.includes('/auth/refresh') || url.includes('/auth/register');
    if (apiError.status === 401 && _retry && !isAuthUrl) {
      if (isRefreshing) {
        // Queue the request and wait for the in-progress refresh.
        return new Promise<T>((resolve, reject) => {
          failedQueue.push({ resolve: resolve as (v: unknown) => void, reject, url, method, data });
        });
      }

      const newToken = await silentRefresh();
      if (newToken) {
        processQueue(null);
        // Retry the original request with the new token without entering another refresh loop.
        return httpRequest<T>(url, method, data, false);
      } else {
        processQueue(apiError);
        // Refresh failed: clear the session; the context will redirect to login.
        // Do not retry the request.
      }
    }

    throw apiError;
  }

  if (response.status === 204) {
    return null as T;
  }
  const responseText = await response.text();
  if (!responseText.trim()) return null as T;
  try {
    return JSON.parse(responseText) as T;
  } catch {
    // Some successful operations return plain text or an empty body.
    return responseText as T;
  }
}
