import React, { useState } from 'react';
import { CheckCircle2, XCircle, Camera, AlertTriangle, PackageCheck, UserX, RefreshCw } from 'lucide-react';
import { api } from '../api';

export default function DeliveryPartnerView({
  deliveries,
  loading = false,
  error = null,
  onRetry,
  onRefresh,
  showToast,
}) {
  const [otpInputs, setOtpInputs] = useState({});
  const [bagFeedback, setBagFeedback] = useState({});
  const [busyBag, setBusyBag] = useState(null);

  const handleVerify = async (bagCode) => {
    const otp = (otpInputs[bagCode] || '').trim();
    if (!otp) {
      showToast('Enter the 4-digit OTP read out by the student', 'error');
      return;
    }
    setBusyBag(bagCode);
    try {
      const res = await api.verifyBagOtp(bagCode, otp);
      if (res.ok) {
        setBagFeedback((prev) => ({
          ...prev,
          [bagCode]: { type: 'success', text: `Verified! Handoff photo recorded. +${res.points?.awarded || 10} Piggy Points credited.` },
        }));
        showToast(`Bag ${bagCode} handed over!`, 'success');
      } else {
        setBagFeedback((prev) => ({
          ...prev,
          [bagCode]: { type: 'error', text: res.error },
        }));
        showToast('OTP Rejected — Wrong Bag / Wrong Student', 'error');
      }
      onRefresh();
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setBusyBag(null);
    }
  };

  const handleNoShow = async (bagCode) => {
    setBusyBag(bagCode);
    try {
      const res = await api.markBagNoshow(bagCode);
      setBagFeedback((prev) => ({
        ...prev,
        [bagCode]: { type: 'warning', text: res.message },
      }));
      showToast(`${bagCode} marked Not Collected (No-Show)`, 'info');
      onRefresh();
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setBusyBag(null);
    }
  };

  return (
    <div className="max-w-3xl mx-auto p-4 space-y-4">
      <div className="bg-slate-900 text-white rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div>
          <div className="text-xs uppercase tracking-wider text-orange-400 font-semibold">Swiggy Delivery Partner App</div>
          <h2 className="text-lg font-bold">Gate-Point Sealed Bag Handoff</h2>
          <p className="text-xs text-slate-300 mt-0.5">
            One trip, separate sealed bags. Each bag opens ONLY with that student&apos;s own OTP.
          </p>
        </div>
        <div className="bg-slate-800 px-3 py-2 rounded-xl text-xs border border-slate-700">
          <div className="text-slate-400">Safety Rule</div>
          <div className="font-semibold text-emerald-400">Wrong OTP → Handoff Blocked</div>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <div className="w-6 h-6 border-2 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          <div className="font-semibold text-slate-700">Loading active delivery trips...</div>
        </div>
      ) : error && deliveries.length === 0 ? (
        <div className="bg-rose-50 rounded-2xl border border-rose-200 p-8 text-center space-y-3">
          <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto" />
          <div className="font-bold text-rose-900">Unable to load delivery trips</div>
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
      ) : deliveries.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
          <PackageCheck className="w-10 h-10 text-slate-300 mx-auto mb-2" />
          <div className="font-semibold text-slate-700">No active Piggyback trips out for delivery yet</div>
          <p className="text-xs text-slate-500 mt-1">
            Seeded groups are still OPEN and have not been dispatched. In the Student App tab, accept a Piggybacker, lock the group, confirm all members, and tap &ldquo;Place Order&rdquo; to dispatch a simulated trip here.
          </p>
        </div>
      ) : (
        deliveries.map((trip) => (
          <div key={trip.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="bg-orange-50 border-b border-orange-100 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">{trip.outlet_name}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-orange-600 text-white font-medium">
                    {trip.status}
                  </span>
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  Drop Point: <span className="font-semibold text-slate-900">{trip.drop_point}</span> • Order Ref:{' '}
                  <span className="font-mono">{trip.placed_order_ref || trip.id}</span>
                </div>
              </div>
              <div className="text-right text-xs">
                <div className="text-slate-500">Sealed Bags in Trip</div>
                <div className="font-bold text-slate-900 text-base">{trip.bags.length} bags</div>
              </div>
            </div>

            <div className="p-4 grid gap-3 sm:grid-cols-2">
              {trip.bags.map((bag) => {
                const fb = bagFeedback[bag.bag_code];
                const isDelivered = bag.status === 'delivered';
                const isNoShow = bag.status === 'not_collected';
                return (
                  <div
                    key={bag.bag_code}
                    className={`rounded-xl border p-3.5 transition ${
                      isDelivered
                        ? 'bg-emerald-50/70 border-emerald-300'
                        : isNoShow
                        ? 'bg-amber-50/70 border-amber-300'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-mono text-sm font-bold text-slate-900 bg-slate-100 inline-block px-2 py-0.5 rounded">
                          {bag.bag_code}
                        </div>
                        <div className="font-semibold text-sm text-slate-900 mt-1">{bag.user_name}</div>
                        <div className="text-xs text-slate-500">{bag.hostel}</div>
                      </div>
                      {isDelivered && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-100 px-2 py-1 rounded-full">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Collected
                        </span>
                      )}
                      {isNoShow && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-800 bg-amber-100 px-2 py-1 rounded-full">
                          <AlertTriangle className="w-3.5 h-3.5" /> Not Collected
                        </span>
                      )}
                    </div>

                    <div className="mt-2.5 text-xs text-slate-600 bg-slate-50 rounded-lg p-2 border border-slate-100">
                      {bag.items.map((it, idx) => (
                        <div key={idx} className="flex justify-between">
                          <span>{it.qty}x {it.name}</span>
                          <span>₹{it.price * it.qty}</span>
                        </div>
                      ))}
                    </div>

                    {!isDelivered && !isNoShow && (
                      <div className="mt-3 space-y-2">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            maxLength={4}
                            placeholder="4-digit OTP"
                            value={otpInputs[bag.bag_code] || ''}
                            onChange={(e) => setOtpInputs((p) => ({ ...p, [bag.bag_code]: e.target.value }))}
                            className="flex-1 px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                          />
                          <button
                            onClick={() => handleVerify(bag.bag_code)}
                            disabled={busyBag === bag.bag_code}
                            className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                          >
                            Verify OTP
                          </button>
                        </div>
                        <button
                          onClick={() => handleNoShow(bag.bag_code)}
                          disabled={busyBag === bag.bag_code}
                          className="w-full flex items-center justify-center gap-1 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
                        >
                          <UserX className="w-3.5 h-3.5" /> Mark No-Show (5-min window expired)
                        </button>
                      </div>
                    )}

                    {isDelivered && (
                      <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-emerald-700">
                        <Camera className="w-3.5 h-3.5" />
                        <span>Simulated gate bag photo proof logged • Piggy Points credited</span>
                      </div>
                    )}

                    {fb && fb.type === 'error' && (
                      <div className="mt-2 flex items-start gap-1.5 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2">
                        <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{fb.text}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
