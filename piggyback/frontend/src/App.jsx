import React, { useEffect, useState } from 'react';
import { Smartphone, Truck, BarChart3, RotateCcw, Server } from 'lucide-react';
import { api } from './api';
import StudentApp from './student/StudentApp';
import DeliveryPartnerView from './delivery-partner/DeliveryPartnerView';
import ImpactDashboard from './dashboard/ImpactDashboard';

export default function App() {
  const [view, setView] = useState('student'); // student | partner | dashboard
  const [users, setUsers] = useState([]);
  const [currentUserId, setCurrentUserId] = useState('user-b');
  const [outlets, setOutlets] = useState([]);
  const [deliveries, setDeliveries] = useState([]);
  const [impact, setImpact] = useState(null);
  const [mcpStatus, setMcpStatus] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = (text, type = 'info') => {
    setToast({ text, type });
    setTimeout(() => setToast(null), 3500);
  };

  const refreshAll = async () => {
    try {
      const [u, o, d, imp, mcp] = await Promise.all([
        api.getUsers(),
        api.getOutlets(),
        api.getPartnerDeliveries(),
        api.getImpactDashboard(),
        api.getMcpStatus(),
      ]);
      setUsers(u);
      setOutlets(o);
      setDeliveries(d);
      setImpact(imp);
      setMcpStatus(mcp);
    } catch {
      // ignore transient startup errors
    }
  };

  useEffect(() => {
    refreshAll();
    const id = setInterval(refreshAll, 2500);
    return () => clearInterval(id);
  }, []);

  const handleReset = async () => {
    await api.resetDemo();
    await refreshAll();
    showToast('Demo data reset!', 'info');
  };

  const currentUser = users.find((u) => u.id === currentUserId) || users[0];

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
            {mcpStatus && (
              <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                <Server className="w-3 h-3 text-orange-600" />
                Swiggy MCP: <b className="text-orange-700">{mcpStatus.mode}</b>
              </span>
            )}

            {view === 'student' && users.length > 0 && (
              <select
                value={currentUserId}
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
              onClick={handleReset}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              title="Reset demo database"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>
      </header>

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

      {/* Active View */}
      <main className="flex-1">
        {view === 'student' && (
          <StudentApp
            currentUser={currentUser}
            outlets={outlets}
            onRefreshAll={refreshAll}
            showToast={showToast}
          />
        )}
        {view === 'partner' && (
          <DeliveryPartnerView
            deliveries={deliveries}
            onRefresh={refreshAll}
            showToast={showToast}
          />
        )}
        {view === 'dashboard' && (
          <ImpactDashboard impact={impact} mcpStatus={mcpStatus} />
        )}
      </main>
    </div>
  );
}
