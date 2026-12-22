import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Smartphone, Truck, BarChart3, RotateCcw, Server, AlertTriangle, RefreshCw, KeyRound, X } from 'lucide-react';
import { api, API_BASE_URL } from './api';
import StudentApp from './student/StudentApp';
import DeliveryPartnerView from './delivery-partner/DeliveryPartnerView';
import ImpactDashboard from './dashboard/ImpactDashboard';

const POLL_INTERVAL_MS = 8000;

function formatMcpShortLabel(mcpStatus) {
  if (!mcpStatus) return 'unknown';
  if (mcpStatus.mode === 'live_verified') return 'live (verified)';
  if (mcpStatus.mode === 'token_configured_unverified') return 'token set (unverified)';
  return 'demo / mock';
}

export default function App() {
  const [view, setView] = useState('student'); // student | partner | dashboard
  const [users, setUsers] = useState([]);
  const [currentUserId, setCurrentUserId] = useState('user-b');
  const [outlets, setOutlets] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [impact, setImpact] = useState(null);
  const [mcpStatus, setMcpStatus] = useState(null);
  const [demoStatus, setDemoStatus] = useState(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('connecting'); // connecting | connected | degraded | offline
  const [errors, setErrors] = useState({
    users: null,
    outlets: null,
    deliveries: null,
    impact: null,
    mcp: null,
  });
  const [toast, setToast] = useState(null);
  const [showResetModal, setShowResetModal] = useState(false);
  const [resetTokenInput, setResetTokenInput] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState(null);
  const inFlightRef = useRef(false);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((text, type = 'info') => {
    setToast({ text, type });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const refreshAll = useCallback(async ({ manual = false } = {}) => {
    if (inFlightRef.current && !manual) return;
    inFlightRef.current = true;
    if (manual) setIsRefreshing(true);

    try {
      const results = await Promise.allSettled([
        api.getUsers(),
        api.getOutlets(),
        api.getPartnerDeliveries(),
        api.getImpactDashboard(),
        api.getMcpStatus(),
        api.getDemoStatus(),
      ]);

      const [usersRes, outletsRes, deliveriesRes, impactRes, mcpRes, demoRes] = results;
      const nextErrors = {
        users: null,
        outlets: null,
        deliveries: null,
        impact: null,
        mcp: null,
      };

      if (usersRes.status === 'fulfilled') {
        setUsers(Array.isArray(usersRes.value) ? usersRes.value : []);
      } else {
        nextErrors.users = usersRes.reason?.message || 'Failed to load campus students';
      }

      if (outletsRes.status === 'fulfilled') {
        setOutlets(Array.isArray(outletsRes.value) ? outletsRes.value : []);
      } else {
        nextErrors.outlets = outletsRes.reason?.message || 'Failed to load outlets';
      }

      if (deliveriesRes.status === 'fulfilled') {
        setDeliveries(Array.isArray(deliveriesRes.value) ? deliveriesRes.value : []);
      } else {
        nextErrors.deliveries = deliveriesRes.reason?.message || 'Failed to load deliveries';
      }

      if (impactRes.status === 'fulfilled') {
        setImpact(impactRes.value);
      } else {
        nextErrors.impact = impactRes.reason?.message || 'Failed to load impact metrics';
      }

      if (mcpRes.status === 'fulfilled') {
        setMcpStatus(mcpRes.value);
      } else {
        nextErrors.mcp = mcpRes.reason?.message || 'Failed to check MCP status';
      }

      if (demoRes.status === 'fulfilled') {
        setDemoStatus(demoRes.value);
      }

      setErrors(nextErrors);

      const coreResults = [usersRes, outletsRes, deliveriesRes, impactRes, mcpRes];
      const successCount = coreResults.filter((r) => r.status === 'fulfilled').length;
      if (successCount === coreResults.length) {
        setConnectionStatus('connected');
      } else if (successCount === 0) {
        setConnectionStatus('offline');
      } else {
        setConnectionStatus('degraded');
      }
    } finally {
      setInitialLoading(false);
      setIsRefreshing(false);
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      refreshAll();
    }, 0);
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      refreshAll();
    }, POLL_INTERVAL_MS);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(id);
    };
  }, [refreshAll]);

  const executeReset = async (token) => {
    setResetBusy(true);
    setResetError(null);
    try {
      await api.resetDemo(token);
      setShowResetModal(false);
      setResetTokenInput('');
      await refreshAll({ manual: true });
      showToast('Demo data reset to initial JIIT Noida state!', 'success');
    } catch (err) {
      const msg = err?.message || 'Failed to reset demo database';
      if (err?.status === 403 && !token && demoStatus?.reset_mode !== 'disabled_production') {
        setShowResetModal(true);
        setResetError(msg);
      } else if (showResetModal) {
        setResetError(msg);
      } else {
        showToast(msg, 'error');
      }
    } finally {
      setResetBusy(false);
    }
  };

  const handleResetClick = () => {
    if (demoStatus?.reset_mode === 'token_required') {
      setResetError(null);
      setShowResetModal(true);
      return;
    }
    if (demoStatus?.reset_mode === 'disabled_production') {
      showToast('Demo reset is disabled in production (configure DEMO_RESET_TOKEN on Render).', 'error');
      return;
    }
    executeReset();
  };

  const currentUser = users.find((u) => u.id === currentUserId) || users[0] || null;
  const firstError = errors.outlets || errors.users || errors.impact || errors.deliveries || errors.mcp;

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Unified Demo Control Bar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {[
              { id: 'student', label: 'Student App', Icon: Smartphone },
              { id: 'partner', label: 'Delivery Partner', Icon: Truck },
              { id: 'dashboard', label: 'Impact Dashboard', Icon: BarChart3 },
            ].map((v) => {
              const Icon = v.Icon;
              return (
                <button
                  key={v.id}
                  onClick={() => setView(v.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    view === v.id
                      ? 'bg-orange-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{v.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold border ${
                connectionStatus === 'connected'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : connectionStatus === 'connecting'
                  ? 'bg-slate-50 text-slate-600 border-slate-200'
                  : connectionStatus === 'degraded'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : 'bg-rose-50 text-rose-700 border-rose-200'
              }`}
              title={`API base: ${API_BASE_URL}`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  connectionStatus === 'connected'
                    ? 'bg-emerald-500'
                    : connectionStatus === 'connecting'
                    ? 'bg-slate-400 animate-pulse'
                    : connectionStatus === 'degraded'
                    ? 'bg-amber-500'
                    : 'bg-rose-500'
                }`}
              />
              {connectionStatus === 'connected'
                ? 'API Online'
                : connectionStatus === 'connecting'
                ? 'Connecting...'
                : connectionStatus === 'degraded'
                ? 'API Degraded'
                : 'API Offline'}
            </span>

            {mcpStatus && (
              <span
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200"
                title={mcpStatus.status_label || ''}
              >
                <Server className="w-3 h-3 text-orange-600" />
                Swiggy MCP: <b className="text-orange-700">{formatMcpShortLabel(mcpStatus)}</b>
              </span>
            )}

            {view === 'student' && users.length > 0 && (
              <select
                value={currentUser?.id || currentUserId}
                onChange={(e) => setCurrentUserId(e.target.value)}
                className="text-xs font-semibold border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white cursor-pointer"
                title="Switch active student for multi-user demo"
              >
                {users.slice(0, 3).map((u, idx) => (
                  <option key={u.id} value={u.id}>
                    {idx === 0 ? 'Host' : idx === 1 ? 'Piggybacker' : 'Student C'}: {u.name.split(' ')[0]} ({u.points} pts)
                  </option>
                ))}
              </select>
            )}

            <button
              onClick={handleResetClick}
              disabled={resetBusy}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer disabled:opacity-50"
              title="Reset demo database (requires authorization token in production)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>
      </header>

      {/* Connection Status Banner */}
      {(connectionStatus === 'offline' || connectionStatus === 'degraded') && (
        <div
          className={`border-b px-3 py-2 text-xs ${
            connectionStatus === 'offline'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                <b>{connectionStatus === 'offline' ? 'Backend unreachable:' : 'Some API requests failed:'}</b>{' '}
                {firstError}
                <span className="hidden sm:inline opacity-80"> ({API_BASE_URL})</span>
              </span>
            </div>
            <button
              onClick={() => refreshAll({ manual: true })}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-current/25 font-semibold hover:bg-white/70 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              {isRefreshing ? 'Retrying...' : 'Retry'}
            </button>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50">
          <div
            className={`px-4 py-2.5 rounded-xl text-xs font-bold shadow-lg text-white ${
              toast.type === 'error'
                ? 'bg-rose-600'
                : toast.type === 'success'
                ? 'bg-emerald-600'
                : 'bg-slate-900'
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}

      {/* Authorized Demo Reset Modal */}
      {showResetModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
                <KeyRound className="w-4 h-4 text-orange-600" />
                Authorized Demo Reset
              </div>
              <button
                onClick={() => setShowResetModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Enter the server-configured <code className="bg-slate-100 px-1 rounded">DEMO_RESET_TOKEN</code> to reset
              the database back to the initial JIIT Noida demo seed. The token is not stored in the browser.
            </p>
            <input
              type="password"
              value={resetTokenInput}
              onChange={(e) => setResetTokenInput(e.target.value)}
              placeholder="Demo reset token"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
            {resetError && (
              <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2">
                {resetError}
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setShowResetModal(false)}
                className="flex-1 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => executeReset(resetTokenInput.trim())}
                disabled={resetBusy || !resetTokenInput.trim()}
                className="flex-1 py-2 text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white rounded-xl cursor-pointer disabled:opacity-50"
              >
                {resetBusy ? 'Resetting...' : 'Reset Demo Data'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active View */}
      <main className="flex-1">
        {view === 'student' && (
          <StudentApp
            currentUser={currentUser}
            outlets={outlets}
            loading={initialLoading}
            loadError={errors.outlets || errors.users}
            onRetry={() => refreshAll({ manual: true })}
            onRefreshAll={refreshAll}
            showToast={showToast}
            mcpStatus={mcpStatus}
          />
        )}
        {view === 'partner' && (
          <DeliveryPartnerView
            deliveries={deliveries}
            loading={initialLoading && deliveries.length === 0 && !errors.deliveries}
            error={errors.deliveries}
            onRetry={() => refreshAll({ manual: true })}
            onRefresh={refreshAll}
            showToast={showToast}
          />
        )}
        {view === 'dashboard' && (
          <ImpactDashboard
            impact={impact}
            mcpStatus={mcpStatus}
            loading={initialLoading && !impact && !errors.impact}
            error={errors.impact}
            onRetry={() => refreshAll({ manual: true })}
          />
        )}
      </main>
    </div>
  );
}
