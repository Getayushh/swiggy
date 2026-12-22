import React from 'react';
import { Leaf, IndianRupee, Users, Flame, ShieldAlert, Trophy, Activity, AlertTriangle, RefreshCw, Info } from 'lucide-react';

function formatMcpModeLabel(mcpStatus) {
  if (!mcpStatus) return 'unknown';
  if (mcpStatus.mode === 'live_verified') return 'Live (Verified)';
  if (mcpStatus.mode === 'token_configured_unverified') return 'Token Configured (Unverified)';
  return 'Mock Fallback (Demo Mode)';
}

export default function ImpactDashboard({ impact, mcpStatus, loading = false, error = null, onRetry }) {
  if (loading && !impact) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
          <div className="w-6 h-6 border-2 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <div className="text-sm font-semibold text-slate-700">Loading Swiggy Ops Impact Dashboard...</div>
          <p className="text-xs text-slate-500">Fetching metrics from the backend. Cold starts may take up to 50 seconds.</p>
        </div>
      </div>
    );
  }

  if (error && !impact) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <div className="bg-rose-50 rounded-2xl border border-rose-200 p-8 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto" />
          <div className="text-sm font-bold text-rose-900">Unable to load Impact Dashboard</div>
          <p className="text-xs text-rose-700">{error}</p>
          {onRetry && (
            <button
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!impact) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
          <Activity className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-semibold text-slate-700">No dashboard metrics available yet</div>
          {onRetry && (
            <button
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  const tripsSaved = impact.trips_saved ?? 0;
  const rupeesSaved = impact.rupees_saved ?? 0;
  const fillRate = impact.fill_rate_pct ?? 0;
  const avgFillSec = impact.avg_time_to_fill_sec ?? 0;
  const hotPct = impact.hot_guarantee_pct ?? 0;
  const pointsIssued = impact.points_issued ?? 0;
  const wrongBagIncidents = impact.wrong_bag_incidents ?? 0;
  const wrongOtpBlocks = impact.wrong_otp_blocks ?? 0;
  const leaderboard = Array.isArray(impact.leaderboard) ? impact.leaderboard : [];
  const recentEvents = Array.isArray(impact.recent_events) ? impact.recent_events : [];
  const hasAnyDelivered = (impact.delivered_count ?? 0) > 0;

  const cards = [
    {
      label: 'Delivery Trips Saved',
      value: tripsSaved,
      sub: hasAnyDelivered ? 'From recorded delivered events' : 'No completed deliveries yet',
      Icon: Leaf,
      color: 'text-emerald-600 bg-emerald-50',
    },
    {
      label: 'Student Fees Saved',
      value: `₹${rupeesSaved}`,
      sub: 'Shared fees + Piggy Points (demo)',
      Icon: IndianRupee,
      color: 'text-orange-600 bg-orange-50',
    },
    {
      label: 'Group Fill Rate',
      value: `${fillRate}%`,
      sub: `${impact.filled_piggybacks ?? 0}/${impact.total_piggybacks ?? 0} filled • Avg: ${avgFillSec}s`,
      Icon: Users,
      color: 'text-blue-600 bg-blue-50',
    },
    {
      label: 'Hot Guarantee Met',
      value: hasAnyDelivered ? `${hotPct}%` : '—',
      sub: hasAnyDelivered ? 'Within 25-min freshness budget' : 'No delivered orders recorded',
      Icon: Flame,
      color: 'text-rose-600 bg-rose-50',
    },
    {
      label: 'Piggy Points Issued',
      value: pointsIssued,
      sub: 'OTP-verified deliveries & seeded ledger',
      Icon: Trophy,
      color: 'text-purple-600 bg-purple-50',
    },
    {
      label: 'Wrong-Bag Incidents',
      value: wrongBagIncidents,
      sub: `${wrongOtpBlocks} wrong-OTP attempts blocked (from events)`,
      Icon: ShieldAlert,
      color: 'text-slate-700 bg-slate-100',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-5">
      <div className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-2.5 flex items-start gap-2.5 text-xs text-amber-900">
        <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
        <div>
          <b>Prototype / Demo Data Notice:</b>{' '}
          {impact.disclaimer ||
            'Includes seeded historical demonstration events and simulated session activity — not real Swiggy operational metrics.'}
          {typeof impact.seeded_events_count === 'number' && (
            <span className="ml-1 opacity-80">
              ({impact.seeded_events_count} seeded demo events, {impact.live_events_count ?? 0} session events.)
            </span>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-orange-600">JIIT Noida • Swiggy Ops &amp; Sustainability</div>
          <h2 className="text-lg font-bold text-slate-900">Campus Piggyback Impact Dashboard</h2>
        </div>
        {mcpStatus && (
          <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 max-w-xs">
            <div className="font-semibold text-slate-800">{mcpStatus.mcp_provider}</div>
            <div className="text-slate-600">
              Mode: <span className="font-mono text-orange-700">{formatMcpModeLabel(mcpStatus)}</span>
            </div>
            {mcpStatus.status_label && (
              <div className="text-[11px] text-slate-500 mt-0.5">{mcpStatus.status_label}</div>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {cards.map((c) => {
          const Icon = c.Icon;
          return (
            <div key={c.label} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
              <div className={`w-8 h-8 rounded-xl flex items-center justify-center mb-2 ${c.color}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div className="text-2xl font-bold text-slate-900">{c.value}</div>
              <div className="text-xs font-semibold text-slate-700">{c.label}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{c.sub}</div>
            </div>
          );
        })}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <Trophy className="w-4 h-4 text-orange-600" />
            <h3 className="font-bold text-sm text-slate-900">Hostel Leaderboard (Demo Data)</h3>
          </div>
          {leaderboard.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No hostel leaderboard records yet.</p>
          ) : (
            <div className="space-y-2">
              {leaderboard.map((row, idx) => (
                <div key={row.hostel} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                  <div className="flex items-center gap-2.5">
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center font-bold ${idx === 0 ? 'bg-orange-600 text-white' : 'bg-slate-200 text-slate-700'}`}>
                      {idx + 1}
                    </span>
                    <div>
                      <div className="font-semibold text-slate-900">{row.hostel}</div>
                      <div className="text-[11px] text-slate-500">{row.active_students} students • {row.avg_reliability}% reliability</div>
                    </div>
                  </div>
                  <div className="font-bold text-orange-600">{row.total_points} pts</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <Activity className="w-4 h-4 text-orange-600" />
            <h3 className="font-bold text-sm text-slate-900">Live Audit &amp; MCP Event Log</h3>
          </div>
          {recentEvents.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No audit events recorded yet.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {recentEvents.map((ev) => (
                <div key={ev.id} className="p-2 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                  <div className="flex justify-between font-semibold text-slate-800">
                    <span className={ev.type === 'WRONG_OTP_REJECTED' ? 'text-rose-600' : 'text-slate-800'}>{ev.type}</span>
                    <span className="font-mono text-slate-400">{ev.created_at?.slice(11, 19)}</span>
                  </div>
                  <div className="text-slate-500 truncate mt-0.5 font-mono">{ev.payload}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
