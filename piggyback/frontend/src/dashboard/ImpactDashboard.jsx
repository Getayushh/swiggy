import React from 'react';
import { Leaf, IndianRupee, Users, Flame, ShieldAlert, Trophy, Activity } from 'lucide-react';

export default function ImpactDashboard({ impact, mcpStatus }) {
  if (!impact) {
    return <div className="p-6 text-center text-sm text-slate-500">Loading Swiggy Ops Impact Dashboard...</div>;
  }

  const cards = [
    { label: 'Delivery Trips Saved', value: impact.trips_saved, sub: 'Consolidated campus rides', Icon: Leaf, color: 'text-emerald-600 bg-emerald-50' },
    { label: 'Student Fees Saved', value: `₹${impact.rupees_saved}`, sub: 'Shared fees + Piggy Points', Icon: IndianRupee, color: 'text-orange-600 bg-orange-50' },
    { label: 'Group Fill Rate', value: `${impact.fill_rate_pct}%`, sub: `Avg fill: ${impact.avg_time_to_fill_sec}s`, Icon: Users, color: 'text-blue-600 bg-blue-50' },
    { label: 'Hot Guarantee Met', value: `${impact.hot_guarantee_pct}%`, sub: 'Within 25-min freshness budget', Icon: Flame, color: 'text-rose-600 bg-rose-50' },
    { label: 'Piggy Points Issued', value: impact.points_issued, sub: 'OTP-verified deliveries only', Icon: Trophy, color: 'text-purple-600 bg-purple-50' },
    { label: 'Wrong-Bag Incidents', value: impact.wrong_bag_incidents, sub: `${impact.wrong_otp_blocks} wrong-OTP attempts blocked`, Icon: ShieldAlert, color: 'text-slate-700 bg-slate-100' },
  ];

  return (
    <div className="max-w-4xl mx-auto p-4 space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-orange-600">Swiggy Ops & Sustainability</div>
          <h2 className="text-lg font-bold text-slate-900">Campus Piggyback Impact Dashboard</h2>
        </div>
        {mcpStatus && (
          <div className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
            <div className="font-semibold text-slate-800">{mcpStatus.mcp_provider}</div>
            <div className="text-slate-500">
              Mode: <span className="font-mono text-orange-600">{mcpStatus.mode}</span> • Food (20 tools) &amp; Instamart (16 tools)
            </div>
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
            <h3 className="font-bold text-sm text-slate-900">Hostel Leaderboard (Monthly)</h3>
          </div>
          <div className="space-y-2">
            {impact.leaderboard.map((row, idx) => (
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
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center gap-2 mb-3">
            <Activity className="w-4 h-4 text-orange-600" />
            <h3 className="font-bold text-sm text-slate-900">Live Audit &amp; MCP Event Log</h3>
          </div>
          <div className="space-y-2 max-h-64 overflow-y-auto">
            {impact.recent_events.map((ev) => (
              <div key={ev.id} className="p-2 rounded-lg bg-slate-50 border border-slate-100 text-[11px]">
                <div className="flex justify-between font-semibold text-slate-800">
                  <span className={ev.type === 'WRONG_OTP_REJECTED' ? 'text-rose-600' : 'text-slate-800'}>{ev.type}</span>
                  <span className="font-mono text-slate-400">{ev.created_at?.slice(11, 19)}</span>
                </div>
                <div className="text-slate-500 truncate mt-0.5 font-mono">{ev.payload}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
