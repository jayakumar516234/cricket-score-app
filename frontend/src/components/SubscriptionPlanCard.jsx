import { useEffect, useState } from 'react';
import {
  Crown,
  ChevronRight,
  CheckCircle2,
  Sparkles,
  ShieldCheck,
  Loader2,
  Gift,
  Tag,
  Trophy,
  MessageCircle,
  XCircle,
  Coins,
  History,
  Calendar,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { invalidateCache, useFetch } from '../useFetch.js';
import { openRazorpayCheckout } from '../utils/razorpay.js';
import { ErrorBox, Modal, fmtDate } from './ui.jsx';

const formatCoinAmt = (val) => {
  const n = Math.max(0, Math.round(Number(val || 0) * 100) / 100);
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0$/, '');
};

export function SubscriptionPlanCard({
  features,
  user,
  compact = false,
  defaultTab = 'all',
  externalOpen,
  onExternalClose,
  onSubscribed,
}) {
  const { updateUser } = useAuth();
  const [internalOpen, setInternalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [razorpayActive, setRazorpayActive] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [useCoinsOnPay, setUseCoinsOnPay] = useState(false);
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const enabled = Boolean(features?.subscriptionEnabled);
  const { data: meData, reload: reloadMe } = useFetch(
    enabled && user ? '/subscriptions/me' : null,
    { poll: 30000, useCache: false }
  );

  const open = externalOpen !== undefined ? externalOpen : internalOpen;
  const setOpen = (v) => {
    if (v) setActiveTab(defaultTab || 'all');
    if (externalOpen !== undefined && !v) onExternalClose?.();
    else setInternalOpen(v);
  };

  useEffect(() => {
    if (open && enabled && user) {
      setActiveTab(defaultTab || 'all');
      reloadMe?.();
    }
    if (!open) {
      setConfirmCancelOpen(false);
      setUseCoinsOnPay(false);
    }
  }, [open, enabled, defaultTab]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!enabled) return null;

  const plans = Array.isArray(meData?.plans) && meData.plans.length
    ? meData.plans
    : (Array.isArray(features?.subscriptionPlans) ? features.subscriptionPlans : []);
  const matchPacks = Array.isArray(meData?.matchPacks) && meData.matchPacks.length
    ? meData.matchPacks
    : (Array.isArray(features?.subscriptionMatchPacks) ? features.subscriptionMatchPacks : []);
  const tournamentPacks = Array.isArray(meData?.tournamentPacks) && meData.tournamentPacks.length
    ? meData.tournamentPacks
    : (Array.isArray(features?.subscriptionTournamentPacks) ? features.subscriptionTournamentPacks : []);
  const sub = meData?.subscription || user?.subscription || {};
  const quota = meData?.quota;
  const trnQuota = meData?.tournamentQuota;
  const usage = meData?.usage || { monthlyMatchesUsed: 0, monthlyTournamentsUsed: 0, totalTournamentsUsed: 0 };
  const history = Array.isArray(meData?.history) ? meData.history : [];

  const monthlyFreeEnabled = (meData?.monthlyFreeMatchesEnabled ?? features?.monthlyFreeMatchesEnabled) !== false;
  const monthlyPlansEnabled = (meData?.monthlyPlansEnabled ?? features?.monthlyPlansEnabled) !== false;
  const matchCreditsEnabled = (meData?.matchCreditsEnabled ?? features?.matchCreditsEnabled) !== false;
  const tournamentPacksEnabled = (meData?.tournamentPacksEnabled ?? features?.tournamentPacksEnabled) !== false;
  const welcomeBonusAvailable = Boolean(sub.welcomeBonusAvailable);
  const welcomeBonusCount = Number(meData?.welcomeFreeMatchesCount ?? sub.welcomeFreeMatchesCount ?? features?.welcomeFreeMatchesCount ?? 5);
  const offerBannerEnabled = Boolean(
    meData?.offerBannerEnabled ??
    (features?.subscriptionOfferBannerEnabled && features?.subscriptionOfferBannerText)
  );
  const offerBannerText = meData?.offerBannerText || features?.subscriptionOfferBannerText || '';

  const rewardCoinsEnabled = (meData?.rewardCoinsEnabled ?? features?.rewardCoinsEnabled) !== false;
  const rewardCoinPercent = Number(meData?.rewardCoinPercent ?? features?.rewardCoinPercent ?? 5);
  const rewardCoins = Math.max(0, Math.round(Number(meData?.rewardCoins ?? sub.rewardCoins ?? 0) * 100) / 100);

  const rawVisiblePlans = monthlyPlansEnabled
    ? plans.filter((p) => p.enabled)
    : plans.filter((p) => p.enabled && p.key === 'free');
  const visiblePacks = matchCreditsEnabled ? matchPacks.filter((p) => p.enabled) : [];
  const visibleTrnPacks = tournamentPacksEnabled ? tournamentPacks.filter((p) => p.enabled) : [];
  const enabledPaidPlans = rawVisiblePlans.filter((p) => p.key !== 'free');
  const freePlan = plans.find((p) => p.key === 'free');
  const defaultPlan = plans.find((p) => p.isDefault) || freePlan;
  const activeKey = sub.isProActive ? sub.planKey : (defaultPlan?.key || 'free');
  const activePlanObj = plans.find((p) => p.key === activeKey);
  const activePlanPrice = Number(sub.isProActive ? (activePlanObj?.price ?? sub.amount ?? 0) : 0);

  // When a paid plan is active, hide Free (₹0) and lower/equal-tier plans; keep only Active Plan + higher upgrades
  const visiblePlans = sub.isProActive
    ? rawVisiblePlans.filter((p) => p.key === activeKey || Number(p.price || 0) > activePlanPrice)
    : rawVisiblePlans;
  const matchCredits = Math.max(0, Number(quota?.matchCredits ?? sub.matchCredits ?? 0));
  const tournamentCredits = Math.max(0, Number(trnQuota?.tournamentCredits ?? sub.tournamentCredits ?? 0));
  const perMatchPrice = Number(meData?.perMatchPrice ?? features?.perMatchPrice ?? sub.perMatchPrice ?? 5);

  const rawMode = meData?.mode || features?.subscriptionMode || 'test';
  const razorpayConfigured = Boolean(meData?.razorpayConfigured ?? features?.razorpayConfigured);
  const razorpayKeyMode = meData?.razorpayKeyMode || features?.razorpayKeyMode || 'unconfigured';
  const mode =
    rawMode === 'admin_only'
      ? 'admin_only'
      : rawMode === 'mock'
      ? 'mock'
      : (rawMode === 'razorpay' || razorpayConfigured)
      ? 'razorpay'
      : 'test';
  const isRazorpayMode = mode === 'razorpay' && razorpayConfigured;
  const isTestMode = mode === 'test' || mode === 'mock';
  const canPayOnline = isTestMode || isRazorpayMode;
  const freeLimit = Number(features?.subscriptionFreeTournamentLimit ?? 1);
  const nextFreeTournamentAt = trnQuota?.nextFreeTournamentAt || usage?.nextFreeTournamentAt || null;
  const yearlyFreeUsed = Math.max(0, Number(trnQuota?.totalCreated ?? usage?.yearlyFreeTournamentsUsed ?? 0));
  const configuredFreeLimit = Number(meData?.monthlyFreeMatchLimit ?? features?.monthlyFreeMatchLimit ?? freePlan?.monthlyMatchLimit ?? 5);
  const monthlyFreeCap = !sub.isProActive && !monthlyFreeEnabled ? 0 : (sub.monthlyMatchLimit ?? configuredFreeLimit);
  const showMatchesSection = visiblePacks.length > 0 && (activeTab === 'all' || activeTab === 'matches');
  const showTournamentsSection = visibleTrnPacks.length > 0 && (activeTab === 'all' || activeTab === 'tournaments');
  const showPlansSection = activeTab === 'all' || activeTab === 'plans';
  const showHistorySection = activeTab === 'history';

  const matchesUsed = usage.monthlyMatchesUsed || 0;
  const matchBarPct = sub.unlimitedMatches
    ? 100
    : monthlyFreeCap > 0
    ? Math.min(100, Math.round((matchesUsed / monthlyFreeCap) * 100))
    : 0;

  const activeMatchLabel = sub.unlimitedMatches
    ? `${matchesUsed} / Unlimited`
    : `${Math.min(matchesUsed, monthlyFreeCap)} / ${monthlyFreeCap} Free`;

  const activeTrnLabel = sub.unlimitedTournaments
    ? `${usage.totalTournamentsUsed || 0} / Unlimited`
    : freeLimit > 0
    ? `${Math.min(yearlyFreeUsed, freeLimit)} / ${freeLimit} Free/Yr`
    : `${tournamentCredits} Credits`;

  const calcEarnedCoins = (paidRupees) => {
    if (!rewardCoinsEnabled || rewardCoinPercent <= 0 || paidRupees <= 0) return 0;
    return Math.round(((paidRupees * rewardCoinPercent) / 100) * 100) / 100;
  };

  const getPricePreview = (basePrice) => {
    const p = Math.max(0, Number(basePrice || 0));
    if (!rewardCoinsEnabled || !useCoinsOnPay || rewardCoins <= 0 || p <= 0) {
      return { payable: p, coinsUsed: 0, fullyFreeByCoins: false };
    }
    if (rewardCoins >= p) {
      return { payable: 0, coinsUsed: p, fullyFreeByCoins: true };
    }
    const maxDiscount = Math.max(0, Math.round((p - 1) * 100) / 100);
    const used = Math.min(rewardCoins, maxDiscount);
    const payable = Math.max(1, Math.round((p - used) * 100) / 100);
    return { payable, coinsUsed: used, fullyFreeByCoins: false };
  };

  const openWithTab = (tab = 'all') => {
    setError('');
    setSuccessMsg('');
    setActiveTab(tab);
    setOpen(true);
  };

  const redeemWithCoins = async ({ purchaseKind, itemKey, busyId }) => {
    setBusyKey(busyId);
    setError('');
    setSuccessMsg('');
    try {
      const res = await api('/subscriptions/redeem-with-coins', {
        method: 'POST',
        body: { purchaseKind, itemKey },
      });
      if (res?.user) updateUser(res.user);
      invalidateCache(['/subscriptions/me', '/matches', '/tournaments', '/stats', '/config/features/public']);
      reloadMe();
      setSuccessMsg(res?.message || 'Activated using Reward Coins!');
      onSubscribed?.(res);
    } catch (err) {
      setError(err.message || 'Could not redeem with coins');
    } finally {
      setBusyKey('');
    }
  };

  const runRazorpayPurchase = async ({ purchaseKind, itemKey, description, busyId, fallbackMsg, applyCoins }) => {
    setBusyKey(busyId);
    setError('');
    setSuccessMsg('');
    try {
      const orderRes = await api('/subscriptions/razorpay/create-order', {
        method: 'POST',
        body: { purchaseKind, itemKey, useCoins: Boolean(applyCoins) },
      });
      setRazorpayActive(true);
      await openRazorpayCheckout({
        keyId: orderRes.keyId,
        orderId: orderRes.orderId,
        amountPaise: orderRes.amountPaise,
        currency: orderRes.currency || 'INR',
        name: 'Cricket Score App',
        description: description || orderRes.itemName,
        prefill: orderRes.prefill || {},
        onSuccess: async (paymentResp) => {
          try {
            const verifyRes = await api('/subscriptions/razorpay/verify', {
              method: 'POST',
              body: {
                razorpay_order_id: paymentResp.razorpay_order_id,
                razorpay_payment_id: paymentResp.razorpay_payment_id,
                razorpay_signature: paymentResp.razorpay_signature,
              },
            });
            if (verifyRes?.user) updateUser(verifyRes.user);
            invalidateCache(['/subscriptions/me', '/matches', '/tournaments', '/stats', '/config/features/public']);
            reloadMe();
            setSuccessMsg(verifyRes?.message || fallbackMsg || 'Payment verified & activated!');
            onSubscribed?.(verifyRes);
          } catch (verifyErr) {
            setError(verifyErr.message || 'Payment verification failed. Contact WhatsApp support with your Payment ID.');
          } finally {
            setRazorpayActive(false);
            setBusyKey('');
          }
        },
        onFailure: (payErr) => {
          setRazorpayActive(false);
          setError(payErr?.message || 'Payment failed or declined. Please try again.');
          setBusyKey('');
        },
        onDismiss: () => {
          setRazorpayActive(false);
          setBusyKey('');
        },
      });
    } catch (err) {
      setRazorpayActive(false);
      setError(err.message || 'Could not start online checkout');
      setBusyKey('');
    }
  };

  const handleCancelPlan = async () => {
    setBusyKey('cancel_plan');
    setError('');
    setSuccessMsg('');
    try {
      const res = await api('/subscriptions/cancel', { method: 'POST', body: {} });
      if (res?.user) updateUser(res.user);
      invalidateCache(['/subscriptions/me', '/matches', '/tournaments', '/stats', '/config/features/public']);
      reloadMe();
      setConfirmCancelOpen(false);
      setSuccessMsg(res?.message || 'Active plan cancelled.');
      onSubscribed?.(res);
    } catch (err) {
      setError(err.message || 'Could not cancel plan');
    } finally {
      setBusyKey('');
    }
  };

  const handleSelectPlan = async (plan) => {
    const planKey = typeof plan === 'string' ? plan : plan.key;
    const planPrice = typeof plan === 'object' ? Number(plan.price || 0) : 0;
    const preview = getPricePreview(planPrice);

    if (useCoinsOnPay && preview.fullyFreeByCoins && planPrice > 0) {
      await redeemWithCoins({ purchaseKind: 'plan', itemKey: planKey, busyId: planKey });
      return;
    }

    if (isRazorpayMode && planPrice > 0) {
      await runRazorpayPurchase({
        purchaseKind: 'plan',
        itemKey: planKey,
        description: `${plan.name || planKey} · ₹${preview.payable}`,
        busyId: planKey,
        fallbackMsg: `${plan.name || 'Plan'} activated!`,
        applyCoins: useCoinsOnPay && preview.coinsUsed > 0,
      });
      return;
    }

    setBusyKey(planKey);
    setError('');
    setSuccessMsg('');
    try {
      const res = await api('/subscriptions/subscribe', {
        method: 'POST',
        body: { planKey },
      });
      if (res?.user) updateUser(res.user);
      invalidateCache(['/subscriptions/me', '/matches', '/tournaments', '/stats', '/config/features/public']);
      reloadMe();
      setSuccessMsg(res?.message || 'Plan updated successfully!');
      onSubscribed?.(res);
    } catch (err) {
      setError(err.message || 'Could not update subscription');
    } finally {
      setBusyKey('');
    }
  };

  const handleClaimWelcome = async () => {
    setBusyKey('welcome_bonus');
    setError('');
    setSuccessMsg('');
    try {
      const res = await api('/subscriptions/claim-welcome', { method: 'POST', body: {} });
      if (res?.user) updateUser(res.user);
      invalidateCache(['/subscriptions/me', '/matches', '/tournaments', '/stats', '/config/features/public']);
      reloadMe();
      setSuccessMsg(res?.message || `${welcomeBonusCount} free welcome matches added!`);
      onSubscribed?.(res);
    } catch (err) {
      setError(err.message || 'Could not claim welcome bonus');
    } finally {
      setBusyKey('');
    }
  };

  const handleBuyPack = async (pack, isTournament = false) => {
    const packKey = typeof pack === 'string' ? pack : pack.key;
    const packPrice = typeof pack === 'object' ? Number(pack.price || 0) : 0;
    const kind = isTournament ? 'tournament_credits' : 'credits';
    const preview = getPricePreview(packPrice);

    if (useCoinsOnPay && preview.fullyFreeByCoins && packPrice > 0) {
      await redeemWithCoins({ purchaseKind: kind, itemKey: packKey, busyId: packKey });
      return;
    }

    if (isRazorpayMode && packPrice > 0) {
      await runRazorpayPurchase({
        purchaseKind: kind,
        itemKey: packKey,
        description: `${pack.name || packKey} · ₹${preview.payable}`,
        busyId: packKey,
        fallbackMsg: 'Credits added!',
        applyCoins: useCoinsOnPay && preview.coinsUsed > 0,
      });
      return;
    }

    setBusyKey(packKey);
    setError('');
    setSuccessMsg('');
    try {
      const res = await api(isTournament ? '/subscriptions/buy-tournament-credits' : '/subscriptions/buy-credits', {
        method: 'POST',
        body: { packKey },
      });
      if (res?.user) updateUser(res.user);
      invalidateCache(['/subscriptions/me', '/matches', '/tournaments', '/stats', '/config/features/public']);
      reloadMe();
      setSuccessMsg(res?.message || 'Credits added!');
      onSubscribed?.(res);
    } catch (err) {
      setError(err.message || 'Could not buy pack');
    } finally {
      setBusyKey('');
    }
  };

  return (
    <>
      {externalOpen === undefined && (
        <section
          className={`relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-navy-900 to-emerald-950 text-white border border-white/10 shadow-lg ${
            compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
          }`}
        >
          <div className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full bg-amber-400/15 blur-2xl" />
          <div className="pointer-events-none absolute -left-8 -bottom-10 h-28 w-28 rounded-full bg-emerald-500/15 blur-2xl" />

          <div className="relative space-y-3.5">
            {/* Top Header Row: Plan Identity + Wallet Coins + Primary CTA */}
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0 flex-1">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-md">
                  <Crown className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm sm:text-base font-black text-white tracking-tight">
                      {sub.isProActive ? sub.planName : `${freePlan?.name || 'Free'} Pass`}
                    </h2>
                    {sub.isProActive ? (
                      <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-0.5 text-[10.5px] font-black text-emerald-300">
                        ACTIVE
                      </span>
                    ) : (
                      <span className="rounded-full bg-white/10 border border-white/15 px-2.5 py-0.5 text-[10.5px] font-black text-slate-200">
                        FREE TIER
                      </span>
                    )}
                    {rewardCoinsEnabled && (
                      <button
                        type="button"
                        onClick={() => openWithTab('all')}
                        className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 border border-amber-300/40 px-2.5 py-0.5 text-[10.5px] font-black text-amber-200 hover:bg-amber-400/30 transition cursor-pointer"
                        title={`Earn ${rewardCoinPercent}% Reward Coins on every payment (1 Coin = ₹1)`}
                      >
                        <Coins className="h-3 w-3 text-amber-300" />
                        <span>{formatCoinAmt(rewardCoins)} Coins</span>
                        <span className="text-amber-300/80 font-bold">· {rewardCoinPercent}% Back</span>
                      </button>
                    )}
                  </div>

                  {/* Active Subscription Start -> Expiry Dates */}
                  {sub.isProActive && (sub.startedAt || sub.expiresAt) ? (
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-semibold text-emerald-200/90">
                      {sub.startedAt && (
                        <span>Started: <strong className="text-white">{new Date(sub.startedAt).toLocaleDateString()}</strong></span>
                      )}
                      {sub.expiresAt && (
                        <span>Valid Until: <strong className="text-amber-300">{new Date(sub.expiresAt).toLocaleDateString()}</strong></span>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 text-[11px] text-slate-300 font-medium">
                      {rewardCoinsEnabled && rewardCoinPercent > 0
                        ? `Pay ₹${perMatchPrice}/match or upgrade & earn ${rewardCoinPercent}% Reward Coins (₹${perMatchPrice} → +${formatCoinAmt(calcEarnedCoins(perMatchPrice))} Coins)`
                        : `Play ${monthlyFreeCap} free matches every month or unlock unlimited access`}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {history.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openWithTab('history')}
                    className="inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-3 py-2 text-xs font-bold text-slate-100 transition cursor-pointer"
                    title="View your past subscription & payment history"
                  >
                    <History className="h-3.5 w-3.5 text-amber-300" />
                    <span>History ({history.length})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openWithTab('all')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 px-3.5 py-2 text-xs sm:text-sm font-black text-white shadow-md transition cursor-pointer"
                >
                  <span>{sub.isProActive ? 'Manage' : 'Buy / Upgrade'}</span>
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Quota + Credits Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-2xl bg-white/8 border border-white/12 p-3 text-xs">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-slate-300">Monthly Free</span>
                  <span className="text-white font-black">{activeMatchLabel}</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-300 transition-all"
                    style={{ width: `${matchBarPct}%` }}
                  />
                </div>
                <div className="text-[10px] text-slate-400">Resets 1st of month</div>
              </div>

              <div className="flex items-center justify-between sm:block rounded-xl bg-white/5 px-3 py-1.5 sm:py-1">
                <div className="text-[10.5px] font-bold text-slate-300">Extra Match Credits</div>
                <div className="text-sm font-black text-emerald-300 mt-0.5">{matchCredits} Matches</div>
              </div>

              <div className="flex items-center justify-between sm:block rounded-xl bg-white/5 px-3 py-1.5 sm:py-1">
                <div className="text-[10.5px] font-bold text-slate-300">Tournaments</div>
                <div className="text-sm font-black text-amber-300 mt-0.5">{activeTrnLabel}</div>
              </div>
            </div>

            {/* Quick Category Pills + Welcome Gift */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {visiblePacks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openWithTab('matches')}
                    className="rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 px-2.5 py-1 text-[11px] font-black text-emerald-200 transition cursor-pointer"
                  >
                    Matches ₹{perMatchPrice}+
                  </button>
                )}
                {visibleTrnPacks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openWithTab('tournaments')}
                    className="rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 px-2.5 py-1 text-[11px] font-black text-amber-200 transition cursor-pointer"
                  >
                    Tournaments ₹{visibleTrnPacks[0]?.price ?? 50}+
                  </button>
                )}
                {!sub.isProActive && enabledPaidPlans.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => openWithTab('plans')}
                    className="rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 px-2.5 py-1 text-[11px] font-black text-sky-200 transition cursor-pointer"
                  >
                    {p.name} ₹{p.price}
                  </button>
                ))}
              </div>

              {welcomeBonusAvailable && (
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={handleClaimWelcome}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 px-3 py-1 text-xs font-black text-slate-950 shadow-sm transition cursor-pointer"
                >
                  {busyKey === 'welcome_bonus' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Gift className="h-3.5 w-3.5" />}
                  <span>Claim {welcomeBonusCount} Welcome Matches</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {razorpayActive && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs text-white text-sm font-bold gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
          <span>Opening Razorpay Checkout...</span>
        </div>
      )}

      <Modal open={open && !razorpayActive} onClose={() => setOpen(false)} title="Subscriptions, Credits & Coins" wide>
        <div className="space-y-3.5 text-xs sm:text-sm">
          {/* Top Wallet + Reward Coin Cashback Banner */}
          <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-navy-900 to-emerald-950 text-white p-3.5 space-y-2.5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <Sparkles className="h-4 w-4 text-amber-400 shrink-0" />
                <span className="text-xs font-black">
                  {isRazorpayMode && razorpayConfigured
                    ? 'UPI, Cards & NetBanking Secured'
                    : isRazorpayMode
                    ? 'Gateway keys awaiting server setup'
                    : isTestMode
                    ? 'Choose a plan or pack below'
                    : 'Contact support to activate'}
                </span>
                {isRazorpayMode && razorpayConfigured && razorpayKeyMode === 'test' && (
                  <span className="rounded-full bg-amber-400/20 border border-amber-300/40 px-2 py-0.5 text-[9.5px] font-black text-amber-200 uppercase">
                    Test Mode
                  </span>
                )}
              </div>
              <div className="text-[11px] font-bold flex flex-wrap items-center gap-2">
                <span className="text-emerald-300">{activeMatchLabel}</span>
                {matchCredits > 0 && <span className="text-emerald-200">+{matchCredits} Cr</span>}
                <span className="text-white/40">·</span>
                <span className="text-amber-300">{activeTrnLabel}</span>
              </div>
            </div>

            {rewardCoinsEnabled && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/10 border border-white/15 px-3 py-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Coins className="h-4 w-4 text-amber-300 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-black text-amber-200">
                      Reward Wallet: {formatCoinAmt(rewardCoins)} Coins (₹{formatCoinAmt(rewardCoins)})
                    </div>
                    <div className="text-[10.5px] text-slate-300">
                      Earn <strong className="text-white">{rewardCoinPercent}%</strong> Coins on every payment (1 Coin = ₹1 discount)
                    </div>
                  </div>
                </div>
                {rewardCoins > 0 && (
                  <button
                    type="button"
                    onClick={() => setUseCoinsOnPay((v) => !v)}
                    className={`rounded-xl px-3 py-1.5 text-[11px] font-black transition cursor-pointer shrink-0 ${
                      useCoinsOnPay
                        ? 'bg-amber-400 text-slate-950 shadow-xs'
                        : 'bg-white/15 text-white hover:bg-white/25 border border-white/20'
                    }`}
                  >
                    {useCoinsOnPay ? '✓ Using Coins' : 'Use Coins'}
                  </button>
                )}
              </div>
            )}
          </div>

          {sub.isProActive && (sub.startedAt || sub.expiresAt) && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] font-bold text-emerald-900 flex flex-wrap items-center justify-between gap-2">
              <span>
                Active: <strong>{sub.planName}</strong>
                {sub.startedAt ? ` · Since ${new Date(sub.startedAt).toLocaleDateString()}` : ''}
                {sub.expiresAt ? ` · Valid Until ${new Date(sub.expiresAt).toLocaleDateString()}` : ''}
              </span>
              {nextFreeTournamentAt && !sub.unlimitedTournaments && (
                <span className="text-amber-700">
                  Next free tournament: {new Date(nextFreeTournamentAt).toLocaleDateString()}
                </span>
              )}
            </div>
          )}
          {!sub.isProActive && nextFreeTournamentAt && (
            <div className="text-[11px] font-bold text-amber-800 px-1">
              Yearly free tournament used · Next free tournament unlocks on {new Date(nextFreeTournamentAt).toLocaleDateString()}
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
          <ErrorBox message={error} />

          {/* Section Filter Tabs inside Modal */}
          <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
            {[
              ['all', 'All'],
              ...(visiblePacks.length > 0 ? [['matches', `Matches (₹${perMatchPrice}+)`]] : []),
              ...(visibleTrnPacks.length > 0 ? [['tournaments', `Tournaments`]] : []),
              ['plans', 'Monthly Plans'],
              ['history', `History${history.length ? ` (${history.length})` : ''}`],
            ].map(([tabKey, tabLabel]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`flex-1 min-w-[72px] rounded-lg px-2 py-1.5 text-[11px] font-black transition cursor-pointer ${
                  activeTab === tabKey
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tabLabel}
              </button>
            ))}
          </div>

          {/* Offer Banner (Super Admin editable) */}
          {!showHistorySection && offerBannerEnabled && offerBannerText && (
            <div className="rounded-xl border border-rose-200 bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 px-3 py-2 text-xs font-black text-white shadow-xs flex items-center gap-2">
              <Tag className="h-4 w-4 shrink-0" />
              <span>{offerBannerText}</span>
            </div>
          )}

          {/* First-Time Login Welcome 5 Free Matches Bonus */}
          {!showHistorySection && welcomeBonusAvailable && (
            <div className="rounded-2xl border-2 border-emerald-400 bg-gradient-to-r from-emerald-50 to-teal-50 p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                  <Gift className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs sm:text-sm font-black text-emerald-950">
                    Welcome Bonus: {welcomeBonusCount} Free Matches!
                  </div>
                  <p className="text-[11px] text-emerald-800">
                    First-time login gift (1-time claim). Valid for matches only; never expires.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={Boolean(busyKey)}
                onClick={handleClaimWelcome}
                className="btn btn-green text-xs font-black !py-2 !px-3.5 shrink-0"
              >
                {busyKey === 'welcome_bonus' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Gift className="h-3.5 w-3.5" />}
                <span>Claim {welcomeBonusCount} Free</span>
              </button>
            </div>
          )}

          {/* Pay-Per-Match Credit Packs (Never Expire) */}
          {showMatchesSection && (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-black text-slate-900">
                    Pay-Per-Match Credits (₹{perMatchPrice}/match)
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    {monthlyFreeEnabled
                      ? `Free ${monthlyFreeCap} matches reset on the 1st of every month. Purchased credits never expire!`
                      : 'Monthly free matches are OFF — buy credits per match or subscribe to Monthly Unlimited.'}
                  </p>
                </div>
                <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[10px] font-black text-white shrink-0">
                  Balance: {matchCredits} Credits
                </span>
              </div>

              <div className={`grid gap-2.5 ${visiblePacks.length === 1 ? 'grid-cols-1' : visiblePacks.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-3'}`}>
                {visiblePacks.map((pack) => {
                  const isBest = pack.matches >= 20;
                  const hasOfferPrice = Number(pack.originalPrice) > Number(pack.price);
                  const savingsPct = hasOfferPrice ? Math.round(((pack.originalPrice - pack.price) / pack.originalPrice) * 100) : 0;
                  const preview = getPricePreview(pack.price);
                  const earnCoins = calcEarnedCoins(preview.payable);
                  return (
                    <div
                      key={pack.key}
                      className={`rounded-xl border p-3 flex items-center justify-between gap-2.5 bg-white ${
                        isBest ? 'border-emerald-400 ring-1 ring-emerald-200' : 'border-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs sm:text-sm font-black text-slate-900">
                            {pack.matches} {pack.matches === 1 ? 'Match' : 'Matches'}
                          </span>
                          {(pack.badge || savingsPct > 0) && (
                            <span className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-black ${
                              isBest ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {pack.badge || `${savingsPct}% OFF`}
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] text-slate-500 mt-0.5">{pack.description}</p>
                        <div className="mt-1 flex items-center gap-2 flex-wrap text-[10.5px]">
                          {hasOfferPrice && (
                            <span className="line-through text-slate-400 font-semibold">MRP ₹{pack.originalPrice}</span>
                          )}
                          {earnCoins > 0 && (
                            <span className="inline-flex items-center gap-0.5 font-black text-amber-700">
                              <Coins className="h-3 w-3 text-amber-500" />
                              +{formatCoinAmt(earnCoins)} Coins
                            </span>
                          )}
                        </div>
                      </div>

                      {canPayOnline ? (
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleBuyPack(pack, false)}
                          className={`btn shrink-0 text-xs font-black !py-2 !px-3 ${
                            preview.fullyFreeByCoins
                              ? 'bg-amber-500 hover:bg-amber-600 text-white'
                              : isBest
                              ? 'btn-green'
                              : 'btn-primary'
                          }`}
                        >
                          {busyKey === pack.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                          <span>
                            {preview.fullyFreeByCoins
                              ? `Use ${formatCoinAmt(preview.coinsUsed)} Coins`
                              : isRazorpayMode
                              ? `Pay ₹${preview.payable}`
                              : `Buy ₹${preview.payable}`}
                          </span>
                        </button>
                      ) : (
                        <span className="font-black text-sm text-emerald-700 shrink-0">₹{pack.price}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Tournament Credit Packs */}
          {showTournamentsSection && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/40 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-black text-slate-900 flex items-center gap-1.5">
                    <Trophy className="h-4 w-4 text-amber-600" />
                    <span>Tournament Passes</span>
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Organize Knockout, League or Open tournaments anytime (welcome bonus matches apply to normal matches only).
                  </p>
                </div>
                <span className="rounded-full bg-amber-600 px-2.5 py-0.5 text-[10px] font-black text-white shrink-0">
                  Balance: {tournamentCredits} Trn
                </span>
              </div>

              <div className={`grid gap-2.5 ${visibleTrnPacks.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
                {visibleTrnPacks.map((pack) => {
                  const isBulk = pack.tournaments >= 10;
                  const hasOfferPrice = Number(pack.originalPrice) > Number(pack.price);
                  const savingsPct = hasOfferPrice ? Math.round(((pack.originalPrice - pack.price) / pack.originalPrice) * 100) : 0;
                  const preview = getPricePreview(pack.price);
                  const earnCoins = calcEarnedCoins(preview.payable);
                  return (
                    <div
                      key={pack.key}
                      className={`rounded-xl border p-3 flex items-center justify-between gap-3 bg-white ${
                        isBulk ? 'border-amber-400 ring-1 ring-amber-200' : 'border-slate-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs sm:text-sm font-black text-slate-900">
                            {pack.tournaments} {pack.tournaments === 1 ? 'Tournament' : 'Tournaments'}
                          </span>
                          {(pack.badge || savingsPct > 0) && (
                            <span className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-black ${
                              isBulk ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'
                            }`}>
                              {pack.badge || `${savingsPct}% OFF`}
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] text-slate-500 mt-0.5">{pack.description}</p>
                        <div className="mt-1 flex items-center gap-2 flex-wrap text-[10.5px]">
                          {hasOfferPrice && (
                            <span className="line-through text-slate-400 font-semibold">MRP ₹{pack.originalPrice}</span>
                          )}
                          {earnCoins > 0 && (
                            <span className="inline-flex items-center gap-0.5 font-black text-amber-700">
                              <Coins className="h-3 w-3 text-amber-500" />
                              +{formatCoinAmt(earnCoins)} Coins
                            </span>
                          )}
                        </div>
                      </div>

                      {canPayOnline ? (
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleBuyPack(pack, true)}
                          className={`btn shrink-0 text-xs font-black !py-2 !px-3 ${
                            preview.fullyFreeByCoins || isBulk
                              ? 'bg-amber-500 hover:bg-amber-600 text-white'
                              : 'btn-outline'
                          }`}
                        >
                          {busyKey === pack.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                          <span>
                            {preview.fullyFreeByCoins
                              ? `Use ${formatCoinAmt(preview.coinsUsed)} Coins`
                              : isRazorpayMode
                              ? `Pay ₹${preview.payable}`
                              : `Buy ₹${preview.payable}`}
                          </span>
                        </button>
                      ) : (
                        <span className="font-black text-sm text-amber-700 shrink-0">₹{pack.price}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Monthly Plans */}
          {showPlansSection && (visiblePlans.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs font-semibold text-slate-600">
              No subscription plans are currently enabled. Unsubscribed accounts continue with standard limits.
            </div>
          ) : (
            <div
              className={`grid gap-3 ${
                visiblePlans.length === 1
                  ? 'grid-cols-1 max-w-md mx-auto'
                  : visiblePlans.length === 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-1 sm:grid-cols-3'
              }`}
            >
              {visiblePlans.map((plan) => {
                const isCurrent = activeKey === plan.key;
                const isPro = plan.key === 'tournament_pro';
                const isAdFree = plan.key === 'ad_free';
                const preview = getPricePreview(plan.price);
                const earnCoins = calcEarnedCoins(preview.payable);
                const matchPerk = plan.unlimitedMatches
                  ? 'Unlimited monthly matches (date-to-date)'
                  : `${!monthlyFreeEnabled && plan.key === 'free' ? 0 : (plan.monthlyMatchLimit ?? 5)} free matches / month (resets 1st)`;
                const trnPerk = plan.unlimitedTournaments
                  ? 'Unlimited tournaments'
                  : freeLimit > 0
                  ? `${freeLimit} free tournament / year · then ₹50+ packs`
                  : 'Use Tournament Packs (₹50 / ₹500)';

                return (
                  <div
                    key={plan.key}
                    className={`rounded-2xl border p-3.5 flex flex-col justify-between gap-3 transition ${
                      isCurrent
                        ? 'border-2 border-emerald-500 bg-emerald-50/40 shadow-sm'
                        : isPro
                        ? 'border-amber-300 bg-gradient-to-b from-amber-50/60 to-white shadow-xs'
                        : isAdFree
                        ? 'border-sky-200 bg-sky-50/30'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-black text-slate-900 text-sm">{plan.name}</span>
                        <div className="flex items-center gap-1">
                          {plan.isDefault && !isCurrent && (
                            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[9.5px] font-black text-slate-700 uppercase">
                              Default
                            </span>
                          )}
                          {isCurrent && (
                            <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[9.5px] font-black text-white uppercase">
                              Current
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="text-2xl font-black text-slate-900">
                          ₹{!isCurrent && plan.price > 0 ? preview.payable : plan.price}
                        </span>
                        {!isCurrent && preview.coinsUsed > 0 && (
                          <span className="line-through text-xs text-slate-400 font-bold">₹{plan.price}</span>
                        )}
                        <span className="text-[11px] text-slate-500">
                          {plan.price > 0 ? `/ ${plan.periodDays} days` : 'Free'}
                        </span>
                      </div>

                      {!isCurrent && earnCoins > 0 && (
                        <div className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[10px] font-black text-amber-800">
                          <Coins className="h-3 w-3 text-amber-600" />
                          <span>Earn +{formatCoinAmt(earnCoins)} Coins ({rewardCoinPercent}%)</span>
                        </div>
                      )}

                      <p className="text-[11px] text-slate-600 leading-snug">{plan.description}</p>

                      <ul className="space-y-1 pt-1 text-[11px] text-slate-700">
                        <li className="flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                          <span className={plan.unlimitedMatches ? 'font-bold text-slate-900' : ''}>{matchPerk}</span>
                        </li>
                        <li className="flex items-center gap-1.5">
                          <CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${plan.adFree ? 'text-emerald-600' : 'text-slate-300'}`} />
                          <span className={plan.adFree ? 'font-semibold text-slate-900' : 'text-slate-400'}>
                            {plan.adFree ? '100% Ad-Free App' : 'Standard Ads'}
                          </span>
                        </li>
                        <li className="flex items-center gap-1.5">
                          <CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${plan.allowTournaments ? 'text-emerald-600' : 'text-slate-300'}`} />
                          <span className={plan.unlimitedTournaments ? 'font-bold text-slate-900' : plan.allowTournaments ? 'text-slate-700' : 'text-slate-400'}>
                            {trnPerk}
                          </span>
                        </li>
                      </ul>
                    </div>

                    {isCurrent ? (
                      <div className="space-y-1.5">
                        <div className="rounded-xl bg-emerald-100 text-emerald-800 font-bold text-xs py-2 text-center flex items-center justify-center gap-1">
                          <ShieldCheck className="h-3.5 w-3.5" /> Active Plan
                        </div>
                        {sub.isProActive && (
                          confirmCancelOpen ? (
                            <div className="rounded-xl border border-rose-200 bg-rose-50 p-2 space-y-1.5 text-center">
                              <p className="text-[10.5px] font-bold text-rose-800">Cancel {sub.planName} &amp; switch to Free?</p>
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  disabled={Boolean(busyKey)}
                                  onClick={handleCancelPlan}
                                  className="btn btn-danger flex-1 text-[11px] !py-1 !px-2 font-black"
                                >
                                  {busyKey === 'cancel_plan' ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
                                  <span>Yes, Cancel</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={Boolean(busyKey)}
                                  onClick={() => setConfirmCancelOpen(false)}
                                  className="btn btn-outline flex-1 text-[11px] !py-1 !px-2 font-bold"
                                >
                                  Keep
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmCancelOpen(true)}
                              className="w-full inline-flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 py-1.5 text-[11px] font-bold text-rose-600 transition cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              <span>Cancel Plan</span>
                            </button>
                          )
                        )}
                      </div>
                    ) : canPayOnline && plan.price > 0 ? (
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => handleSelectPlan(plan)}
                        className={`btn w-full text-xs font-black !py-2 ${
                          preview.fullyFreeByCoins || isPro
                            ? 'bg-amber-500 hover:bg-amber-600 text-white'
                            : isAdFree || plan.price > 0
                            ? 'btn-primary'
                            : 'btn-outline'
                        }`}
                      >
                        {busyKey === plan.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                        <span>
                          {preview.fullyFreeByCoins
                            ? `Use ${formatCoinAmt(preview.coinsUsed)} Coins`
                            : sub.isProActive
                            ? `Upgrade ₹${preview.payable}`
                            : isRazorpayMode
                            ? `Pay ₹${preview.payable}`
                            : `Activate ₹${preview.payable}`}
                        </span>
                      </button>
                    ) : plan.price === 0 ? null : (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 py-2 px-2 text-center text-[11px] font-semibold text-slate-600">
                        Contact Support to Activate
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ))}

          {/* User Subscription & Payment History (Multi-Month Timeline) */}
          {showHistorySection && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <h3 className="text-xs sm:text-sm font-black text-slate-900 flex items-center gap-1.5">
                  <History className="h-4 w-4 text-emerald-600" />
                  <span>My Subscriptions &amp; Payments ({history.length})</span>
                </h3>
                {rewardCoinsEnabled && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[10px] font-black text-amber-800">
                    <Coins className="h-3 w-3 text-amber-600" />
                    {formatCoinAmt(rewardCoins)} Coins
                  </span>
                )}
              </div>

              {history.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  No subscription or credit pack purchases yet. Any plan or credit pack you buy will appear here with dates and Reward Coins earned.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  {history.map((item) => {
                    const statusClass =
                      item.status === 'active'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : item.status === 'expired'
                        ? 'bg-amber-100 text-amber-800 border-amber-200'
                        : 'bg-rose-100 text-rose-700 border-rose-200';
                    return (
                      <div key={item.id} className="p-3 flex flex-wrap items-start justify-between gap-2.5">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-black text-xs sm:text-sm text-slate-900">
                              {item.planName}
                            </span>
                            {item.creditsAdded > 0 && (
                              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                                +{item.creditsAdded} {item.purchaseType === 'tournament_credits' ? 'Trn' : 'Matches'}
                              </span>
                            )}
                            <span className={`rounded-full border px-2 py-0.5 text-[9.5px] font-black uppercase ${statusClass}`}>
                              {item.status}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-600 uppercase">
                              {item.source}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3 text-slate-400" />
                              Started: <strong className="text-slate-700">{fmtDate(item.subscribedAt)}</strong>
                            </span>
                            {item.expiresAt && (
                              <span>
                                Valid Until: <strong className="text-slate-700">{fmtDate(item.expiresAt)}</strong>
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400 font-mono">
                            <span>Ref: {item.paymentRef}</span>
                            {item.coinsEarned > 0 && (
                              <span className="font-sans font-black text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                                🪙 +{formatCoinAmt(item.coinsEarned)} Coins Earned
                              </span>
                            )}
                            {item.coinsUsed > 0 && (
                              <span className="font-sans font-black text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                                🪙 -{formatCoinAmt(item.coinsUsed)} Coins Used
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-sm sm:text-base font-black text-emerald-700">₹{item.amount}</div>
                          {item.originalAmount > item.amount && (
                            <div className="text-[10px] text-slate-400 line-through font-semibold">₹{item.originalAmount}</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Trust & Fast WhatsApp Support Bar */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
              <span className="text-[11px] font-bold text-emerald-950">
                {isRazorpayMode && razorpayConfigured
                  ? 'Razorpay UPI / Card secured · Credits never expire'
                  : 'Instant activation · Match & tournament credits never expire'}
              </span>
            </div>
            <a
              href={`https://wa.me/91${String(meData?.supportWhatsApp || features?.supportWhatsApp || '9363639612').replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(
                `Hi Support, I need help with Subscription / Match Credits${user?.username ? ` (@${user.username})` : ''}.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2.5 py-1 text-[11px] font-black text-white shadow-2xs shrink-0"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>WhatsApp Help</span>
            </a>
          </div>
        </div>
      </Modal>
    </>
  );
}
