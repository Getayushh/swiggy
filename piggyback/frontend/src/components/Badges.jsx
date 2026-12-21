import React from 'react';
import { Flame, ShieldCheck, Package, Sparkles, Clock } from 'lucide-react';

export function TravelClassBadge({ travelClass }) {
  const map = {
    hot_and_fresh: {
      label: 'Hot & Fresh (Same-Outlet Only)',
      cls: 'bg-orange-100 text-orange-800 border-orange-200',
      Icon: Flame,
    },
    holds_well: {
      label: 'Holds Well (Up to 2 Outlets)',
      cls: 'bg-amber-100 text-amber-800 border-amber-200',
      Icon: Package,
    },
    instamart: {
      label: 'Instamart Pool (Fully Shareable)',
      cls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      Icon: Sparkles,
    },
  };
  const cfg = map[travelClass] || map.hot_and_fresh;
  const Icon = cfg.Icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${cfg.cls}`}>
      <Icon className="w-3 h-3" />
      {cfg.label}
    </span>
  );
}

export function FreshnessBadge({ freshness }) {
  if (!freshness) return null;
  const ok = freshness.stays_hot;
  return (
    <div
      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border ${
        ok
          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
          : 'bg-rose-50 text-rose-800 border-rose-200'
      }`}
    >
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>{freshness.badge}</span>
    </div>
  );
}

export function TierBadge({ tier }) {
  const cls =
    tier === 'Hostel Legend'
      ? 'bg-purple-100 text-purple-800 border-purple-200'
      : tier === 'Regular'
      ? 'bg-blue-100 text-blue-800 border-blue-200'
      : 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${cls}`}>
      <ShieldCheck className="w-3 h-3" />
      {tier}
    </span>
  );
}
