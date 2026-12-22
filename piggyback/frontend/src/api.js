// Direct dot access (no optional chaining) is required so Vite statically inlines VITE_API_BASE_URL at build time.
const BUILD_TIME_API_BASE_URL = import.meta.env.VITE_API_BASE_URL;

export function resolveApiBase(rawBase = BUILD_TIME_API_BASE_URL) {
  const trimmed = (rawBase || '').trim().replace(/\/+$/, '');
  if (!trimmed) {
    return '/api';
  }
  if (trimmed === '/api' || trimmed.endsWith('/api')) {
    return trimmed;
  }
  return `${trimmed}/api`;
}

export const API_BASE_URL = resolveApiBase();
const DEFAULT_TIMEOUT_MS = 25000;

function normalizePath(path) {
  const withSlash = path.startsWith('/') ? path : `/${path}`;
  if (withSlash === '/api') return '';
  if (withSlash.startsWith('/api/')) return withSlash.slice(4);
  return withSlash;
}

async function req(path, options = {}) {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, headers = {}, ...fetchOptions } = options;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const url = `${API_BASE_URL}${normalizePath(path)}`;

  try {
    const res = await fetch(url, {
      ...fetchOptions,
      headers: { 'Content-Type': 'application/json', ...headers },
      signal: controller.signal,
    });

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const data = isJson ? await res.json().catch(() => null) : null;

    if (!res.ok) {
      const message =
        data?.detail ||
        data?.error ||
        (res.status === 404 && !isJson
          ? `API endpoint not found at ${url}. Check VITE_API_BASE_URL configuration.`
          : `Request failed (${res.status})`);
      const err = new Error(message);
      err.status = res.status;
      err.url = url;
      throw err;
    }

    if (!isJson || data === null) {
      const err = new Error(
        `Unexpected non-JSON response from ${url}. Check VITE_API_BASE_URL points to the FastAPI backend.`
      );
      err.status = res.status;
      err.url = url;
      throw err;
    }

    return data;
  } catch (error) {
    if (error?.name === 'AbortError') {
      const err = new Error(
        `Request timed out contacting backend (${API_BASE_URL}). Render free-tier services may be waking up — please retry.`
      );
      err.isTimeout = true;
      throw err;
    }
    if (error instanceof TypeError) {
      const err = new Error(
        `Unable to reach backend (${API_BASE_URL}). Verify the backend is live and CORS allows this origin.`
      );
      err.isNetworkError = true;
      throw err;
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export const api = {
  getMcpStatus: () => req('/mcp/status'),
  getDemoStatus: () => req('/demo/status'),
  resetDemo: (resetToken) => {
    const headers = resetToken ? { 'X-Demo-Reset-Token': resetToken } : {};
    return req('/demo/reset', { method: 'POST', headers });
  },
  getUsers: () => req('/users'),
  getOutlets: () => req('/outlets'),
  getMenu: (outletId) => req(`/outlets/${outletId}/menu`),
  getOutletPiggybacks: (outletId, viewerId) =>
    req(`/outlets/${outletId}/piggybacks?viewer_id=${encodeURIComponent(viewerId || '')}`),
  getPiggyback: (id, viewerId) =>
    req(`/piggybacks/${id}?viewer_id=${encodeURIComponent(viewerId || '')}`),
  createPiggyback: (body) => req('/piggybacks', { method: 'POST', body: JSON.stringify(body) }),
  joinPiggyback: (id, body) => req(`/piggybacks/${id}/requests`, { method: 'POST', body: JSON.stringify(body) }),
  decideRequest: (id, targetUid, body) =>
    req(`/piggybacks/${id}/requests/${targetUid}`, { method: 'POST', body: JSON.stringify(body) }),
  lockPiggyback: (id, userId) =>
    req(`/piggybacks/${id}/lock`, { method: 'POST', body: JSON.stringify({ user_id: userId }) }),
  confirmShare: (id, userId) =>
    req(`/piggybacks/${id}/confirm`, { method: 'POST', body: JSON.stringify({ user_id: userId }) }),
  placeOrder: (id, userId) =>
    req(`/piggybacks/${id}/place`, { method: 'POST', body: JSON.stringify({ user_id: userId }) }),
  redeemPoints: (piggybackId, userId, points = 100) =>
    req('/points/redeem', {
      method: 'POST',
      body: JSON.stringify({ piggyback_id: piggybackId, user_id: userId, points }),
    }),
  getFreshnessPreview: (outletId, memberCount, extraStops = 0) =>
    req(`/freshness/preview?outlet_id=${outletId}&member_count=${memberCount}&extra_stops=${extraStops}`),
  getCravings: () => req('/cravings'),
  createCraving: (body) => req('/cravings', { method: 'POST', body: JSON.stringify(body) }),
  getFeed: (userId) => req(`/feed?user_id=${encodeURIComponent(userId)}`),
  getPartnerDeliveries: () => req('/partner/deliveries'),
  verifyBagOtp: (bagCode, otp) =>
    req(`/partner/bags/${encodeURIComponent(bagCode)}/verify`, { method: 'POST', body: JSON.stringify({ otp }) }),
  markBagNoshow: (bagCode) =>
    req(`/partner/bags/${encodeURIComponent(bagCode)}/no-show`, { method: 'POST' }),
  getImpactDashboard: () => req('/dashboard/impact'),
};
