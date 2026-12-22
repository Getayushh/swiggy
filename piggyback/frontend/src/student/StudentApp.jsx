import React, { useCallback, useEffect, useState } from 'react';
import {
  MapPin,
  Sparkles,
  CheckCircle2,
  Lock,
  Coins,
  Award,
  Plus,
  Minus,
  AlertTriangle,
  Heart,
  RefreshCw,
} from 'lucide-react';
import { api } from '../api';
import { FreshnessBadge, TierBadge, TravelClassBadge } from '../components/Badges';

const GATES = ['Gate 1 (Main)', 'Gate 2 (Hostel Zone)', 'Gate 3 (Academic)'];
const POLL_INTERVAL_MS = 8000;

export default function StudentApp({
  currentUser,
  outlets,
  loading = false,
  loadError = null,
  onRetry,
  onRefreshAll,
  showToast,
  mcpStatus = null,
}) {
  const [subTab, setSubTab] = useState('outlet'); // outlet | group | cravings | points
  const [selectedOutletId, setSelectedOutletId] = useState('outlet-haldiram');
  const [menuData, setMenuData] = useState({ items: [], source: 'mock_fallback', tool: 'get_restaurant_menu' });
  const [menuLoading, setMenuLoading] = useState(false);
  const [menuError, setMenuError] = useState(null);
  const [outletPbs, setOutletPbs] = useState([]);
  const [activePbId, setActivePbId] = useState('pb-seed-1');
  const [activePb, setActivePb] = useState(null);
  const [cart, setCart] = useState({});
  const [offerMode, setOfferMode] = useState(false);
  const [windowMin, setWindowMin] = useState(10);
  const [maxMembers, setMaxMembers] = useState(4);
  const [dropPoint, setDropPoint] = useState('Gate 2 (Hostel Zone)');
  const [feed, setFeed] = useState({ ranked_groups: [], craving_nudges: [] });
  const [cravings, setCravings] = useState([]);
  const [feedLoading, setFeedLoading] = useState(false);
  const [feedError, setFeedError] = useState(null);
  const [hotWarning, setHotWarning] = useState(null);
  const [countdownSec, setCountdownSec] = useState(600);

  const selectedOutlet = outlets.find((o) => o.id === selectedOutletId) || outlets[0] || null;
  const effectiveOutletId = selectedOutlet?.id || selectedOutletId;
  const currentUserId = currentUser?.id || null;

  const loadOutletData = useCallback(async ({ showSpinner = false } = {}) => {
    if (!effectiveOutletId || !currentUserId) return;
    if (showSpinner) setMenuLoading(true);

    try {
      const [menuRes, pbsRes] = await Promise.allSettled([
        api.getMenu(effectiveOutletId),
        api.getOutletPiggybacks(effectiveOutletId, currentUserId),
      ]);

      if (menuRes.status === 'fulfilled') {
        setMenuData(menuRes.value);
        setMenuError(null);
      } else {
        setMenuError(menuRes.reason?.message || 'Failed to load restaurant menu');
      }

      if (pbsRes.status === 'fulfilled') {
        const pbs = Array.isArray(pbsRes.value) ? pbsRes.value : [];
        setOutletPbs(pbs);
        setActivePb((prev) => {
          const matched = pbs.find((p) => p.id === activePbId);
          if (matched) return matched;
          if (pbs.length > 0 && (!prev || prev.outlet_id !== effectiveOutletId || !pbs.some((p) => p.id === prev.id))) {
            setActivePbId(pbs[0].id);
            return pbs[0];
          }
          return pbs.length === 0 ? null : prev;
        });
      } else {
        setMenuError((prev) => prev || pbsRes.reason?.message || 'Failed to load active piggybacks');
      }
    } finally {
      if (showSpinner) setMenuLoading(false);
    }
  }, [effectiveOutletId, currentUserId, activePbId]);

  const loadFeedAndCravings = useCallback(async ({ showSpinner = false } = {}) => {
    if (!currentUserId) return;
    if (showSpinner) setFeedLoading(true);
    try {
      const [feedRes, cravingsRes] = await Promise.allSettled([
        api.getFeed(currentUserId),
        api.getCravings(),
      ]);

      let errMsg = null;
      if (feedRes.status === 'fulfilled') {
        setFeed(feedRes.value || { ranked_groups: [], craving_nudges: [] });
      } else {
        errMsg = feedRes.reason?.message || 'Failed to load Piggyback feed';
      }

      if (cravingsRes.status === 'fulfilled') {
        setCravings(Array.isArray(cravingsRes.value) ? cravingsRes.value : []);
      } else {
        errMsg = errMsg || cravingsRes.reason?.message || 'Failed to load cravings';
      }
      setFeedError(errMsg);
    } finally {
      if (showSpinner) setFeedLoading(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      loadOutletData({ showSpinner: true });
      loadFeedAndCravings({ showSpinner: true });
    }, 0);
    return () => clearTimeout(initialTimer);
  }, [effectiveOutletId, currentUserId, loadOutletData, loadFeedAndCravings]);

  // Reasonable polling interval (paused when tab is hidden)
  useEffect(() => {
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadOutletData();
      if (subTab === 'cravings') loadFeedAndCravings();
    }, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [loadOutletData, loadFeedAndCravings, subTab]);

  // Countdown tick
  useEffect(() => {
    if (!activePb?.window_end) return;
    const updateTick = () => {
      const diff = Math.max(0, Math.floor((new Date(activePb.window_end).getTime() - Date.now()) / 1000));
      setCountdownSec(diff);
    };
    updateTick();
    const t = setInterval(updateTick, 1000);
    return () => clearInterval(t);
  }, [activePb?.window_end]);

  const cartItemsList = Object.values(cart).filter((i) => i.qty > 0);
  const cartTotal = cartItemsList.reduce((sum, i) => sum + i.price * i.qty, 0);

  const adjustCart = (item, delta) => {
    setCart((prev) => {
      const existing = prev[item.item_ref] || { ...item, qty: 0 };
      const nextQty = Math.max(0, existing.qty + delta);
      if (nextQty === 0) {
        const copy = { ...prev };
        delete copy[item.item_ref];
        return copy;
      }
      return { ...prev, [item.item_ref]: { ...item, qty: nextQty } };
    });
  };

  const handleOpenPiggyback = async () => {
    if (cartItemsList.length === 0) {
      showToast('Add at least 1 item to your cart first', 'error');
      return;
    }
    try {
      const created = await api.createPiggyback({
        host_id: currentUser.id,
        outlet_id: selectedOutletId,
        window_minutes: windowMin,
        max_members: maxMembers,
        drop_point: dropPoint,
        items: cartItemsList,
      });
      setCart({});
      setOfferMode(false);
      setActivePbId(created.id);
      setActivePb(created);
      setSubTab('group');
      showToast('Piggyback opened! Other campus students can now join.', 'success');
      onRefreshAll();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const handleJoinPiggyback = async (pbId) => {
    if (cartItemsList.length === 0) {
      showToast('Add at least 1 item from the menu first to Piggyback', 'error');
      return;
    }
    try {
      const updated = await api.joinPiggyback(pbId, {
        user_id: currentUser.id,
        items: cartItemsList,
      });
      setCart({});
      setActivePbId(updated.id);
      setActivePb(updated);
      setSubTab('group');
      showToast('Join request sent to host!', 'success');
      onRefreshAll();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const handleDecision = async (targetUid, decision) => {
    try {
      const updated = await api.decideRequest(activePb.id, targetUid, {
        host_id: currentUser.id,
        decision,
      });
      setActivePb(updated);
      showToast(decision === 'accept' ? 'Student accepted into group!' : 'Request declined', 'info');
      onRefreshAll();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const handleLock = async () => {
    try {
      const updated = await api.lockPiggyback(activePb.id, currentUser.id);
      setActivePb(updated);
      showToast('Group locked! Each member must confirm their own share.', 'success');
      onRefreshAll();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const handleRedeemPoints = async () => {
    try {
      const updated = await api.redeemPoints(activePb.id, currentUser.id, 100);
      setActivePb(updated);
      showToast('100 Piggy Points applied — your delivery share is now ₹0!', 'success');
      onRefreshAll();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const handleConfirm = async () => {
    try {
      const updated = await api.confirmShare(activePb.id, currentUser.id);
      setActivePb(updated);
      showToast('Your share is confirmed!', 'success');
      onRefreshAll();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const handlePlaceOrder = async () => {
    try {
      const updated = await api.placeOrder(activePb.id, currentUser.id);
      setActivePb(updated);
      showToast(`Order placed via Swiggy MCP (${updated.placed_order_ref})!`, 'success');
      onRefreshAll();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const handleSimulateHotWarning = async () => {
    try {
      const res = await api.getFreshnessPreview(selectedOutletId, 4, 1);
      setHotWarning(res);
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const handleSaveCraving = async (item) => {
    try {
      await api.createCraving({
        user_id: currentUser.id,
        item_ref: item.item_ref,
        item_name: item.name,
        item_price: item.price,
        outlet_id: selectedOutletId,
        time_window: 'Tonight 9:30 - 10:30 PM',
        drop_point: dropPoint,
        piggyback_mode: true,
      });
      showToast(`Saved "${item.name}" to Cravings (Piggyback Mode ON)`, 'success');
      loadFeedAndCravings();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const openPbForOutlet = outletPbs.find((p) => p.status === 'OPEN');
  const myMembership = activePb?.members?.find((m) => m.user_id === currentUser?.id);
  const isHost = activePb?.host_id === currentUser?.id;
  const mins = Math.floor(countdownSec / 60);
  const secs = String(countdownSec % 60).padStart(2, '0');

  return (
    <div className="max-w-md mx-auto bg-white min-h-[calc(100vh-64px)] border-x border-slate-200 shadow-sm flex flex-col">
      {/* Mobile Header */}
      <div className="bg-gradient-to-r from-orange-600 to-orange-500 text-white px-4 pt-3 pb-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1 text-xs text-orange-100">
              <MapPin className="w-3.5 h-3.5" />
              <span>JIIT Noida Campus{currentUser?.hostel ? ` • ${currentUser.hostel.split(' (')[0]}` : ''}</span>
            </div>
            <div className="font-extrabold text-lg tracking-tight flex items-center gap-1.5">
              <span>Swiggy Piggyback</span>
              <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full font-semibold">CAMPUS</span>
            </div>
          </div>
          <button
            onClick={() => setSubTab('points')}
            className="bg-white/15 hover:bg-white/25 px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Coins className="w-3.5 h-3.5 text-amber-200" />
            <span>{currentUser?.points ?? 0} pts</span>
          </button>
        </div>

        {/* Sub-navigation */}
        <div className="grid grid-cols-4 gap-1 mt-3 bg-black/15 p-1 rounded-xl text-xs font-medium">
          {[
            { id: 'outlet', label: 'Outlet' },
            { id: 'group', label: `Group${activePb ? ` (${activePb.active_count})` : ''}` },
            { id: 'cravings', label: 'Cravings' },
            { id: 'points', label: 'Points' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`py-1.5 rounded-lg transition cursor-pointer ${
                subTab === t.id ? 'bg-white text-orange-600 font-bold shadow-xs' : 'text-white/90 hover:bg-white/10'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 bg-slate-50">
        {mcpStatus && mcpStatus.is_simulated && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-[11px] text-amber-900">
            <b>Prototype / Demo Mode:</b> Using mock fallback catalog. Payment shares, order placement, OTPs, and Piggy Points are simulated.
          </div>
        )}

        {subTab === 'outlet' && !selectedOutlet && (
          loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-2">
              <div className="w-6 h-6 border-2 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto" />
              <div className="text-sm font-semibold text-slate-700">Loading JIIT Noida campus outlets...</div>
              <p className="text-xs text-slate-500">Connecting to the Piggyback backend. Free-tier cold starts can take up to 50 seconds.</p>
            </div>
          ) : loadError ? (
            <div className="bg-rose-50 rounded-2xl border border-rose-200 p-6 text-center space-y-3">
              <AlertTriangle className="w-7 h-7 text-rose-600 mx-auto" />
              <div className="text-sm font-bold text-rose-900">Unable to load Student App data</div>
              <p className="text-xs text-rose-700">{loadError}</p>
              {onRetry && (
                <button
                  onClick={onRetry}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Retry
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-2">
              <div className="text-sm font-semibold text-slate-700">No campus outlets available yet</div>
              <p className="text-xs text-slate-500">Check that the backend database has been seeded.</p>
              {onRetry && (
                <button
                  onClick={onRetry}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </button>
              )}
            </div>
          )
        )}

        {subTab === 'outlet' && selectedOutlet && (
          <>
            {/* Outlet Picker */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {outlets.map((o) => (
                <button
                  key={o.id}
                  onClick={() => setSelectedOutletId(o.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    o.id === selectedOutletId
                      ? 'bg-orange-600 text-white border-orange-600 shadow-xs'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-orange-300'
                  }`}
                >
                  {o.name}
                  {o.open_piggybacks_count > 0 && (
                    <span className={`ml-1.5 px-1.5 py-0.2 rounded-full text-[10px] ${o.id === selectedOutletId ? 'bg-white/25' : 'bg-orange-100 text-orange-700'}`}>
                      {o.open_piggybacks_count} live
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Outlet Info Card */}
            <div className="bg-white rounded-2xl p-3.5 border border-slate-200 shadow-2xs space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-bold text-base text-slate-900">{selectedOutlet.name}</h2>
                  <p className="text-xs text-slate-500">{selectedOutlet.cuisine}</p>
                </div>
                <span className="text-xs font-bold bg-emerald-600 text-white px-2 py-0.5 rounded-lg">
                  ★ {selectedOutlet.rating}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <TravelClassBadge travelClass={selectedOutlet.travel_class} />
                <span className="text-[11px] text-slate-500">
                  Min order ₹{selectedOutlet.min_order_value} • Solo fee ₹{selectedOutlet.delivery_fee + selectedOutlet.platform_fee}
                </span>
              </div>
              <div className="text-[10px] text-slate-400 font-mono">
                Menu via Swiggy MCP ({menuData.tool} • {menuData.source})
              </div>
            </div>

            {/* Live Piggyback Banner */}
            {openPbForOutlet ? (
              <div className="bg-gradient-to-br from-orange-50 to-amber-50 border-2 border-orange-300 rounded-2xl p-3.5 space-y-2.5 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-orange-700 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" /> Live Campus Piggyback
                    </div>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">
                      {openPbForOutlet.active_count} {openPbForOutlet.active_count === 1 ? 'person' : 'people'} from your campus ordering here
                    </p>
                    <p className="text-xs text-slate-600">
                      Drop: <span className="font-semibold">{openPbForOutlet.drop_point}</span> • Closing in{' '}
                      <span className="font-mono font-bold text-orange-700">{mins}:{secs}</span>
                    </p>
                  </div>
                  <FreshnessBadge freshness={openPbForOutlet.freshness} />
                </div>

                {/* Min-order / Free-delivery progress */}
                <div>
                  <div className="flex justify-between text-[11px] font-medium text-slate-700 mb-1">
                    <span>Group Cart: ₹{openPbForOutlet.split.total_items}</span>
                    <span>
                      {openPbForOutlet.split.free_delivery_unlocked
                        ? 'Free delivery unlocked!'
                        : `₹${openPbForOutlet.split.away_from_free_delivery} away from free delivery`}
                    </span>
                  </div>
                  <div className="h-2 bg-white rounded-full overflow-hidden border border-orange-200">
                    <div
                      className="h-full bg-orange-600 transition-all"
                      style={{ width: `${openPbForOutlet.split.progress_pct}%` }}
                    />
                  </div>
                </div>

                <div className="flex gap-2">
                  {openPbForOutlet.host_id !== currentUser.id ? (
                    <button
                      onClick={() => handleJoinPiggyback(openPbForOutlet.id)}
                      className="flex-1 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl cursor-pointer shadow-xs"
                    >
                      Piggyback on this Order ({cartItemsList.length} items)
                    </button>
                  ) : null}
                  <button
                    onClick={() => {
                      setActivePbId(openPbForOutlet.id);
                      setActivePb(openPbForOutlet);
                      setSubTab('group');
                    }}
                    className="px-3 py-2 bg-white hover:bg-orange-100 text-orange-700 border border-orange-300 text-xs font-bold rounded-xl cursor-pointer"
                  >
                    View Group
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-3 text-xs text-slate-600 text-center">
                No open Piggyback at {selectedOutlet.name} yet. Add items below and toggle <b>Offer a Piggyback</b>!
              </div>
            )}

            {/* Menu List */}
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">Menu</div>
              {menuError && (
                <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800 flex items-center justify-between gap-2">
                  <span>{menuError}</span>
                  <button
                    onClick={() => loadOutletData({ showSpinner: true })}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-rose-300 rounded-lg font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" /> Retry
                  </button>
                </div>
              )}
              {menuLoading && menuData.items.length === 0 ? (
                <div className="bg-white rounded-xl p-4 border border-slate-200 text-center text-xs text-slate-500">
                  Loading menu items...
                </div>
              ) : menuData.items.length === 0 && !menuError ? (
                <div className="bg-white rounded-xl p-4 border border-slate-200 text-center text-xs text-slate-500">
                  No menu items returned for {selectedOutlet.name}.
                </div>
              ) : null}
              {menuData.items.map((item) => {
                const qty = cart[item.item_ref]?.qty || 0;
                return (
                  <div key={item.item_ref} className="bg-white rounded-xl p-3 border border-slate-200 flex items-center justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="w-3 h-3 rounded-xs border border-emerald-600 flex items-center justify-center">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                        </span>
                        <span className="font-semibold text-sm text-slate-900">{item.name}</span>
                      </div>
                      <div className="text-xs text-slate-600 mt-0.5">₹{item.price} • {item.category}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleSaveCraving(item)}
                        title="Save to Cravings"
                        className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg hover:bg-rose-50 cursor-pointer"
                      >
                        <Heart className="w-4 h-4" />
                      </button>
                      {qty === 0 ? (
                        <button
                          onClick={() => adjustCart(item, 1)}
                          className="px-3 py-1 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-300 rounded-lg text-xs font-bold cursor-pointer"
                        >
                          ADD
                        </button>
                      ) : (
                        <div className="flex items-center gap-2 bg-orange-600 text-white rounded-lg px-2 py-1 text-xs font-bold">
                          <button onClick={() => adjustCart(item, -1)} className="cursor-pointer"><Minus className="w-3.5 h-3.5" /></button>
                          <span>{qty}</span>
                          <button onClick={() => adjustCart(item, 1)} className="cursor-pointer"><Plus className="w-3.5 h-3.5" /></button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Host Toggle: Offer a Piggyback */}
            {cartItemsList.length > 0 && (
              <div className="bg-white rounded-2xl p-3.5 border-2 border-slate-900 space-y-3 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-bold text-sm text-slate-900">Your Cart: ₹{cartTotal}</div>
                    <div className="text-[11px] text-slate-500">{cartItemsList.length} item(s) selected</div>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-bold text-orange-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={offerMode}
                      onChange={(e) => setOfferMode(e.target.checked)}
                      className="accent-orange-600 w-4 h-4"
                    />
                    Offer a Piggyback
                  </label>
                </div>

                {offerMode && (
                  <div className="space-y-2.5 pt-2 border-t border-slate-100 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-slate-500 block mb-1">Cutoff Window</label>
                        <select
                          value={windowMin}
                          onChange={(e) => setWindowMin(Number(e.target.value))}
                          className="w-full border border-slate-300 rounded-lg px-2 py-1.5"
                        >
                          <option value={10}>10 minutes</option>
                          <option value={15}>15 minutes</option>
                          <option value={20}>20 minutes</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-slate-500 block mb-1">Max Members</label>
                        <select
                          value={maxMembers}
                          onChange={(e) => setMaxMembers(Number(e.target.value))}
                          className="w-full border border-slate-300 rounded-lg px-2 py-1.5"
                        >
                          {[2, 3, 4, 5].map((n) => (
                            <option key={n} value={n}>{n} students</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="text-slate-500 block mb-1">Gate Drop Point</label>
                      <select
                        value={dropPoint}
                        onChange={(e) => setDropPoint(e.target.value)}
                        className="w-full border border-slate-300 rounded-lg px-2 py-1.5"
                      >
                        {GATES.map((g) => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                    </div>
                    <button
                      onClick={handleOpenPiggyback}
                      className="w-full py-2.5 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-xl cursor-pointer"
                    >
                      Open Piggyback at {selectedOutlet.name}
                    </button>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {subTab === 'group' && (
          <>
            {!activePb ? (
              <div className="bg-white rounded-2xl p-6 text-center text-sm text-slate-500 border border-slate-200">
                Select or open a Piggyback from the Outlet tab.
              </div>
            ) : (
              <div className="space-y-3">
                {/* Group Header & State */}
                <div className="bg-white rounded-2xl p-3.5 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs text-slate-500">{activePb.outlet_name} • {activePb.drop_point}</div>
                      <h3 className="font-bold text-base text-slate-900">Piggyback Group</h3>
                    </div>
                    <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-900 text-white">
                      {activePb.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <FreshnessBadge freshness={activePb.freshness} />
                    <button
                      onClick={handleSimulateHotWarning}
                      className="text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2 py-1 rounded-lg cursor-pointer"
                    >
                      Test 35-min Hot Check
                    </button>
                  </div>

                  {hotWarning && !hotWarning.stays_hot && (
                    <div className="bg-rose-50 border border-rose-200 rounded-xl p-2.5 text-xs text-rose-800 space-y-1">
                      <div className="font-bold flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" /> {hotWarning.badge}
                      </div>
                      <p>{hotWarning.message}</p>
                    </div>
                  )}

                  {/* Min-cart & Free delivery bar */}
                  <div className="pt-1">
                    <div className="flex justify-between text-[11px] font-medium text-slate-700 mb-1">
                      <span>Combined Cart: ₹{activePb.split.total_items}</span>
                      <span>
                        {activePb.split.free_delivery_unlocked
                          ? 'Free delivery unlocked!'
                          : `₹${activePb.split.away_from_free_delivery} to free delivery`}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-500 transition-all" style={{ width: `${activePb.split.progress_pct}%` }} />
                    </div>
                    {activePb.split.optimizer_suggestion && (
                      <div className="mt-2 bg-blue-50 border border-blue-200 rounded-xl p-2 text-[11px] text-blue-800">
                        <b>Cart Optimizer:</b> {activePb.split.optimizer_suggestion.reason}
                      </div>
                    )}
                  </div>
                </div>

                {/* Host Consent Queue */}
                {isHost && activePb.status === 'OPEN' && (
                  <div className="bg-white rounded-2xl p-3.5 border border-slate-200 space-y-2.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Host Controls • Join Requests
                    </div>
                    {activePb.members.filter((m) => m.status === 'requested').length === 0 ? (
                      <p className="text-xs text-slate-500">No pending requests. Switch user at the top to send a Piggyback request!</p>
                    ) : (
                      activePb.members
                        .filter((m) => m.status === 'requested')
                        .map((req) => (
                          <div key={req.id} className="p-2.5 rounded-xl bg-orange-50 border border-orange-200 space-y-2">
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="font-bold text-sm text-slate-900">{req.name.split(' ')[0]}</div>
                                <div className="text-[11px] text-slate-600">{req.hostel} • {req.reliability}% reliable</div>
                              </div>
                              <TierBadge tier={req.tier} />
                            </div>
                            <div className="text-xs text-slate-700">
                              Items: {req.items.map((i) => `${i.qty}x ${i.name}`).join(', ')} (₹{req.items_total})
                            </div>
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleDecision(req.user_id, 'accept')}
                                className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                              >
                                Accept
                              </button>
                              <button
                                onClick={() => handleDecision(req.user_id, 'reject')}
                                className="flex-1 py-1.5 bg-white hover:bg-rose-50 text-rose-700 border border-rose-300 text-xs font-bold rounded-lg cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          </div>
                        ))
                    )}

                    <button
                      onClick={handleLock}
                      className="w-full py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Lock className="w-3.5 h-3.5" /> Lock Group &amp; Review Split
                    </button>
                  </div>
                )}

                {/* Per-Member Split & Confirm Gate */}
                <div className="bg-white rounded-2xl p-3.5 border border-slate-200 space-y-2.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Per-Member Split (Your Bag, Your Share)
                  </div>
                  {activePb.split.members.map((m) => (
                    <div
                      key={m.member_id}
                      className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                        m.user_id === currentUser.id ? 'bg-orange-50/60 border-orange-300' : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-900">
                          {m.name} {m.role === 'host' && '(Host)'} {m.user_id === currentUser.id && '• YOU'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            m.status === 'confirmed' || m.status === 'delivered'
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {m.status.toUpperCase()}
                        </span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Items: ₹{m.items_total}</span>
                        <span>
                          Fee: <s className="text-slate-400">₹{m.solo_fee}</s> →{' '}
                          <b className="text-emerald-700">₹{m.net_fee}</b>
                        </span>
                      </div>
                      <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-200/70">
                        <span>Your Total</span>
                        <span>₹{m.net_total} (saved ₹{m.saved_vs_solo})</span>
                      </div>
                    </div>
                  ))}

                  {/* Member actions when LOCKED or OPEN */}
                  {myMembership && ['accepted', 'confirmed'].includes(myMembership.status) && ['OPEN', 'LOCKED'].includes(activePb.status) && (
                    <div className="space-y-2 pt-1">
                      {currentUser.points >= 100 && myMembership.points_applied === 0 && (
                        <button
                          onClick={handleRedeemPoints}
                          className="w-full py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Coins className="w-3.5 h-3.5" /> Apply 100 Piggy Points (Drop Fee to ₹0)
                        </button>
                      )}
                      {myMembership.status !== 'confirmed' && (
                        <button
                          onClick={handleConfirm}
                          className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-4 h-4" /> Confirm My Share
                        </button>
                      )}
                    </div>
                  )}

                  {isHost && activePb.status === 'LOCKED' && (
                    <button
                      onClick={handlePlaceOrder}
                      className="w-full py-2.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl cursor-pointer shadow-xs"
                    >
                      Place Combined Order via Swiggy MCP
                    </button>
                  )}
                </div>

                {/* Live Tracking & Personal Sealed Bag OTP */}
                {['OUT_FOR_DELIVERY', 'DELIVERED'].includes(activePb.status) && myMembership && (
                  <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-2.5 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-orange-400">
                        {activePb.status === 'DELIVERED' ? 'Delivered' : `ETA ${activePb.eta_minutes} min`}
                      </span>
                      <span className="text-xs font-mono text-slate-300">{activePb.placed_order_ref}</span>
                    </div>
                    <div className="text-base font-bold">Be at {activePb.drop_point}</div>
                    <p className="text-xs text-slate-300">
                      Show your sealed bag code and read out ONLY your personal OTP to the Swiggy delivery partner.
                    </p>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div className="bg-slate-800 rounded-xl p-2.5 border border-slate-700">
                        <div className="text-[10px] text-slate-400 uppercase">Your Sealed Bag</div>
                        <div className="font-mono font-bold text-sm text-white mt-0.5">{myMembership.bag_code}</div>
                      </div>
                      <div className="bg-orange-600 rounded-xl p-2.5">
                        <div className="text-[10px] text-orange-100 uppercase">Your Personal OTP</div>
                        <div className="font-mono font-extrabold text-lg text-white mt-0.5">{myMembership.otp_code}</div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {subTab === 'cravings' && (
          <div className="space-y-3">
            {feedError && (
              <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800 flex items-center justify-between gap-2">
                <span>{feedError}</span>
                <button
                  onClick={() => loadFeedAndCravings({ showSpinner: true })}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-rose-300 rounded-lg font-semibold cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" /> Retry
                </button>
              </div>
            )}
            {feedLoading && feed.ranked_groups.length === 0 && cravings.length === 0 && (
              <div className="bg-white rounded-xl p-4 border border-slate-200 text-center text-xs text-slate-500">
                Loading campus feed and cravings...
              </div>
            )}
            {feed.craving_nudges.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 space-y-1.5">
                <div className="text-xs font-bold text-amber-900 flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" /> Craving-Timing Nudges
                </div>
                {feed.craving_nudges.map((n, i) => (
                  <div key={i} className="text-xs text-amber-800">{n.message}</div>
                ))}
              </div>
            )}

            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1">
              Piggyback Feed (Ranked for {currentUser?.name.split(' ')[0]})
            </div>
            {feed.ranked_groups.map((g) => (
              <div key={g.piggyback_id} className="bg-white rounded-2xl p-3.5 border border-slate-200 space-y-2 shadow-2xs">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{g.outlet_name}</div>
                    <div className="text-xs text-slate-500">{g.drop_point} • {g.active_count}/{g.max_members} joined</div>
                  </div>
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg">
                    Save ₹{g.savings}
                  </span>
                </div>
                <div className="text-xs bg-orange-50 text-orange-900 rounded-xl p-2 border border-orange-100">
                  {g.explanation}
                </div>
                <button
                  onClick={() => {
                    setSelectedOutletId(g.outlet_id);
                    setActivePbId(g.piggyback_id);
                    setSubTab('outlet');
                  }}
                  className="w-full py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Open Outlet &amp; Piggyback
                </button>
              </div>
            ))}

            <div className="text-xs font-bold uppercase tracking-wider text-slate-500 px-1 pt-2">
              Campus Cravings Wishlist
            </div>
            {cravings.map((c) => (
              <div key={c.id} className="bg-white rounded-xl p-3 border border-slate-200 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{c.item_name} — {c.outlet_name}</div>
                  <div className="text-slate-500">{c.user_name.split(' ')[0]} ({c.hostel.split(' (')[0]}) • {c.time_window}</div>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-700 font-semibold text-[10px]">
                  {c.status}
                </span>
              </div>
            ))}
          </div>
        )}

        {subTab === 'points' && currentUser && (
          <div className="space-y-3">
            <div className="bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs text-slate-400">Piggy Points Balance</div>
                  <div className="text-3xl font-extrabold text-orange-400">{currentUser.points}</div>
                </div>
                <TierBadge tier={currentUser.tier} />
              </div>
              <div className="text-xs text-slate-300 flex justify-between pt-1 border-t border-slate-700">
                <span>Reliability: <b>{currentUser.reliability}%</b></span>
                <span>Streak: <b>{currentUser.streak_weeks}w ({currentUser.streak_weeks >= 3 ? '1.5x!' : '1x'})</b></span>
              </div>
            </div>

            <div className="bg-white rounded-2xl p-3.5 border border-slate-200 space-y-2">
              <div className="flex items-center gap-1.5 font-bold text-sm text-slate-900">
                <Award className="w-4 h-4 text-orange-600" /> Taste Passport ({currentUser.passport_stamps_list?.length || 0}/5 Stamps)
              </div>
              <p className="text-xs text-slate-500">
                Try new campus restaurants via Piggyback to earn +15 bonus points per stamp.
              </p>
              <div className="grid grid-cols-5 gap-2 pt-1">
                {[0, 1, 2, 3, 4].map((idx) => {
                  const earned = idx < (currentUser.passport_stamps_list?.length || 0);
                  return (
                    <div
                      key={idx}
                      className={`h-10 rounded-xl flex items-center justify-center text-xs font-bold border ${
                        earned ? 'bg-orange-100 border-orange-300 text-orange-700' : 'bg-slate-50 border-dashed border-slate-300 text-slate-400'
                      }`}
                    >
                      {earned ? '★' : idx + 1}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-2xl p-3.5 border border-slate-200 space-y-2 text-xs">
              <div className="font-bold text-sm text-slate-900">How Piggy Points Work</div>
              <div className="flex justify-between text-slate-600"><span>OTP-confirmed delivery</span><b className="text-emerald-700">+10 pts</b></div>
              <div className="flex justify-between text-slate-600"><span>Host reaches min order</span><b className="text-emerald-700">+20 pts</b></div>
              <div className="flex justify-between text-slate-600"><span>New Taste Passport stamp</span><b className="text-emerald-700">+15 pts</b></div>
              <div className="flex justify-between text-slate-600"><span>100 pts redemption</span><b className="text-purple-700">Free delivery share</b></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
