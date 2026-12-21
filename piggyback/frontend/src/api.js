const BASE = '/api';

async function req(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getMcpStatus: () => req('/mcp/status'),
  resetDemo: () => req('/demo/reset', { method: 'POST' }),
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
