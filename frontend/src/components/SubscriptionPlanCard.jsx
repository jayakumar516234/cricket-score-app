import { useEffect, useState } from 'react';
import {
  Crown,
  ChevronRight,
  ChevronLeft,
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
  Zap,
  X,
  Check,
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
  defaultTab = 'matches',
  externalOpen,
  onExternalClose,
  onSubscribed,
}) {
  const { updateUser } = useAuth();
  const [internalOpen, setInternalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(defaultTab === 'all' || defaultTab === 'history' ? 'matches' : defaultTab);
  const [showHistoryView, setShowHistoryView] = useState(defaultTab === 'history');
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

  const plans = Array.isArray(meData?.plans) && meData.plans.length
    ? meData.plans
    : (Array.isArray(features?.subscriptionPlans) ? features.subscriptionPlans : []);
  const matchPacks = Array.isArray(meData?.matchPacks) && meData.matchPacks.length
    ? meData.matchPacks
    : (Array.isArray(features?.subscriptionMatchPacks) ? features.subscriptionMatchPacks : []);
  const tournamentPacks = Array.isArray(meData?.tournamentPacks) && meData.tournamentPacks.length
    ? meData.tournamentPacks
    : (Array.isArray(features?.subscriptionTournamentPacks) ? features.subscriptionTournamentPacks : []);

  const monthlyFreeEnabled = (meData?.monthlyFreeMatchesEnabled ?? features?.monthlyFreeMatchesEnabled) !== false;
  const monthlyPlansEnabled = (meData?.monthlyPlansEnabled ?? features?.monthlyPlansEnabled) !== false;
  const matchCreditsEnabled = (meData?.matchCreditsEnabled ?? features?.matchCreditsEnabled) !== false;
  const tournamentPacksEnabled = (meData?.tournamentPacksEnabled ?? features?.tournamentPacksEnabled) !== false;

  const visiblePacks = matchCreditsEnabled ? matchPacks.filter((p) => p.enabled) : [];
  const visibleTrnPacks = tournamentPacksEnabled ? tournamentPacks.filter((p) => p.enabled) : [];

  const resolveBestDefaultTab = (requested) => {
    if (requested && requested !== 'all' && requested !== 'history') return requested;
    if (visiblePacks.length > 0) return 'matches';
    if (visibleTrnPacks.length > 0) return 'tournaments';
    return 'plans';
  };

  const open = externalOpen !== undefined ? externalOpen : internalOpen;
  const setOpen = (v, forceHistory) => {
    if (v) {
      const nextHistory = forceHistory !== undefined ? forceHistory : defaultTab === 'history';
      setShowHistoryView(nextHistory);
      setActiveTab(resolveBestDefaultTab(defaultTab));
    }
    if (externalOpen !== undefined && !v) onExternalClose?.();
    else setInternalOpen(v);
  };

  useEffect(() => {
    if (!enabled) {
      setInternalOpen(false);
      setConfirmCancelOpen(false);
      setUseCoinsOnPay(false);
      setShowHistoryView(false);
      return;
    }
    if (open && enabled && user) {
      setShowHistoryView(defaultTab === 'history');
      setActiveTab(resolveBestDefaultTab(defaultTab));
      reloadMe?.();
    }
    if (!open) {
      setConfirmCancelOpen(false);
      setUseCoinsOnPay(false);
      setShowHistoryView(false);
    }
  }, [open, enabled, defaultTab]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!enabled) return null;

  const sub = meData?.subscription || user?.subscription || {};
  const quota = meData?.quota;
  const trnQuota = meData?.tournamentQuota;
  const usage = meData?.usage || { monthlyMatchesUsed: 0, monthlyTournamentsUsed: 0, totalTournamentsUsed: 0 };
  const history = Array.isArray(meData?.history) ? meData.history : [];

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

  const matchesUsed = usage.monthlyMatchesUsed || 0;
  const activeMatchLabel = sub.unlimitedMatches
    ? `${matchesUsed} / Unlimited`
    : `${Math.min(matchesUsed, monthlyFreeCap)}/${monthlyFreeCap} Free`;
  const matchUsagePct = sub.unlimitedMatches
    ? 100
    : monthlyFreeCap > 0
    ? Math.min(100, Math.round((Math.min(matchesUsed, monthlyFreeCap) / monthlyFreeCap) * 100))
    : 0;

  const activeTrnLabel = sub.unlimitedTournaments
    ? 'Unlimited Trn'
    : freeLimit > 0
    ? `${Math.min(yearlyFreeUsed, freeLimit)}/${freeLimit} Free/Yr`
    : `${tournamentCredits} Trn Cr`;
  const trnPriceHint = visibleTrnPacks[0]?.price ?? 50;

  const filterTabs = [
    ...(visiblePacks.length > 0 ? [{ key: 'matches', label: 'Matches', badge: `₹${perMatchPrice}+`, icon: Zap }] : []),
    ...(visibleTrnPacks.length > 0 ? [{ key: 'tournaments', label: 'Tournaments', badge: `₹${visibleTrnPacks[0]?.price ?? 50}+`, icon: Trophy }] : []),
    { key: 'plans', label: 'Plans', badge: sub.isProActive ? 'Active' : null, icon: Crown },
  ];
  const currentTab = filterTabs.some((t) => t.key === activeTab) ? activeTab : (filterTabs[0]?.key || 'plans');
  const tabGridCols =
    filterTabs.length === 1 ? 'grid-cols-1' : filterTabs.length === 2 ? 'grid-cols-2' : 'grid-cols-3';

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

  const openWithTab = (tab = 'matches') => {
    setError('');
    setSuccessMsg('');
    if (tab === 'history') {
      setShowHistoryView(true);
      setOpen(true, true);
      return;
    }
    setShowHistoryView(false);
    setActiveTab(resolveBestDefaultTab(tab));
    setOpen(true, false);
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

  const renderCreditPackCard = (pack, isTournament = false) => {
    const count = isTournament ? pack.tournaments : pack.matches;
    const isHighlight = isTournament ? count >= 10 : count >= 20;
    const hasOfferPrice = Number(pack.originalPrice) > Number(pack.price);
    const savingsPct = hasOfferPrice ? Math.round(((pack.originalPrice - pack.price) / pack.originalPrice) * 100) : 0;
    const preview = getPricePreview(pack.price);
    const earnCoins = calcEarnedCoins(preview.payable);
    const unitLabel = isTournament
      ? (count === 1 ? 'Tournament' : 'Tournaments')
      : (count === 1 ? 'Match' : 'Matches');

    return (
      <div
        key={pack.key}
        className={`rounded-2xl border p-3.5 transition-shadow bg-white shadow-2xs space-y-2.5 ${
          isHighlight
            ? isTournament
              ? 'border-amber-400 bg-gradient-to-br from-amber-50/70 via-white to-white ring-1 ring-amber-400/20'
              : 'border-emerald-400 bg-gradient-to-br from-emerald-50/70 via-white to-white ring-1 ring-emerald-400/20'
            : 'border-slate-200 hover:border-slate-300'
        }`}
      >
        {/* Top Row: Pack Count + Offer Badge on Left, Bold Price on Right */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm sm:text-base font-black text-slate-900">
                {count} {unitLabel}
              </span>
              {(pack.badge || savingsPct > 0) && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wide ${
                    isHighlight
                      ? isTournament
                        ? 'bg-amber-100 text-amber-900'
                        : 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {pack.badge || `${savingsPct}% OFF`}
                </span>
              )}
            </div>
            {pack.description && (
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">{pack.description}</p>
            )}
          </div>

          <div className="text-right shrink-0">
            <div className={`text-base sm:text-lg font-black ${isTournament ? 'text-amber-700' : 'text-emerald-700'}`}>
              ₹{preview.payable}
            </div>
            {(hasOfferPrice || preview.coinsUsed > 0) && (
              <div className="text-[11px] text-slate-400 line-through font-semibold">
                ₹{preview.coinsUsed > 0 ? pack.price : pack.originalPrice}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Row: Coins / Validity Pill + Responsive Action Button */}
        <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5 flex-wrap min-w-0">
            {earnCoins > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100/90 border border-amber-200 px-2.5 py-0.5 text-[11px] font-black text-amber-800">
                <Coins className="h-3 w-3 text-amber-600 shrink-0" />
                <span>+{formatCoinAmt(earnCoins)} Coins</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                <span>Credits never expire</span>
              </span>
            )}
          </div>

          {canPayOnline ? (
            <button
              type="button"
              disabled={Boolean(busyKey)}
              onClick={() => handleBuyPack(pack, isTournament)}
              className={`btn shrink-0 !min-h-[38px] !py-1.5 !px-4 text-xs sm:text-sm font-black rounded-xl ${
                preview.fullyFreeByCoins
                  ? 'bg-amber-500 hover:bg-amber-600 text-white'
                  : isHighlight
                  ? isTournament
                    ? 'bg-amber-500 hover:bg-amber-600 text-white'
                    : 'btn-green'
                  : isTournament
                  ? 'bg-slate-900 hover:bg-slate-800 text-white'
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
            <span className="text-xs font-bold text-slate-500 shrink-0">Contact Support</span>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* ─── Responsive User Subscription Card (Mobile-First 2-Tile Layout) ─── */}
      {externalOpen === undefined && (
        <section
          className={`relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 text-white border border-white/10 shadow-lg ${
            compact ? 'p-3.5 sm:p-4' : 'p-4 sm:p-5'
          }`}
        >
          <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-amber-400/15 blur-2xl" />
          <div className="pointer-events-none absolute -left-10 -bottom-12 h-28 w-28 rounded-full bg-emerald-400/15 blur-2xl" />

          <div className="relative space-y-3">
            {/* Header Row: Crown + Plan Name on Left, Coins & History on Right */}
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 via-amber-400 to-orange-500 text-slate-950 shadow-sm">
                  <Crown className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h2 className="text-sm sm:text-base font-black text-white truncate">
                      {sub.isProActive ? sub.planName : `${freePlan?.name || 'Free'} Pass`}
                    </h2>
                    {sub.isProActive && (
                      <span className="rounded-full bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[10px] font-black text-emerald-300 uppercase">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] sm:text-xs text-slate-300 font-medium truncate mt-0.5">
                    {sub.isProActive && sub.expiresAt
                      ? `Valid until ${new Date(sub.expiresAt).toLocaleDateString()}`
                      : sub.isProActive && sub.startedAt
                      ? `Started ${new Date(sub.startedAt).toLocaleDateString()}`
                      : 'Monthly quota & pay-per-match credits'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {rewardCoinsEnabled && (
                  <button
                    type="button"
                    onClick={() => openWithTab('matches')}
                    className="inline-flex items-center gap-1 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-300/35 px-2.5 py-1.5 text-[11px] sm:text-xs font-black text-amber-200 transition cursor-pointer"
                    title="Reward Coins balance"
                  >
                    <Coins className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                    <span>{formatCoinAmt(rewardCoins)}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openWithTab('history')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 px-2.5 py-1.5 text-[11px] sm:text-xs font-bold text-white transition cursor-pointer"
                  title="View subscription & payment history"
                >
                  <History className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                  <span className="hidden xs:inline sm:inline">History</span>
                  {history.length > 0 && (
                    <span className="rounded-full bg-amber-400/25 px-1.5 text-[10px] font-black text-amber-200">
                      {history.length}
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* 2-Column Glassmorphic Quota Tiles (Balanced on Mobile & Desktop) */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => openWithTab('matches')}
                className="text-left rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 p-2.5 sm:p-3 transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300">Matches</span>
                  {matchCredits > 0 && (
                    <span className="rounded-full bg-emerald-400/20 px-1.5 py-0.2 text-[10px] font-black text-emerald-300">
                      +{matchCredits} Cr
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs sm:text-sm font-black text-white truncate">
                  {activeMatchLabel}
                </div>
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      sub.unlimitedMatches ? 'bg-emerald-400 w-full' : 'bg-emerald-400'
                    }`}
                    style={sub.unlimitedMatches ? undefined : { width: `${matchUsagePct}%` }}
                  />
                </div>
              </button>

              <button
                type="button"
                onClick={() => openWithTab(visibleTrnPacks.length > 0 ? 'tournaments' : 'plans')}
                className="text-left rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 p-2.5 sm:p-3 transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300/90">Tournaments</span>
                  {tournamentCredits > 0 && (
                    <span className="rounded-full bg-amber-400/20 px-1.5 py-0.2 text-[10px] font-black text-amber-200">
                      +{tournamentCredits} Cr
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs sm:text-sm font-black text-white truncate">
                  {activeTrnLabel}
                </div>
                <div className="mt-1 text-[10.5px] text-slate-300 truncate">
                  {sub.unlimitedTournaments
                    ? 'Pro Pass active'
                    : nextFreeTournamentAt
                    ? `Free on ${new Date(nextFreeTournamentAt).toLocaleDateString()}`
                    : freeLimit > 0
                    ? `${freeLimit} Free / Year`
                    : 'Credit passes'}
                </div>
              </button>
            </div>

            {/* Welcome Gift Banner (if eligible) */}
            {welcomeBonusAvailable && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 px-3 py-2 text-slate-950">
                <div className="flex items-center gap-2 min-w-0">
                  <Gift className="h-4 w-4 shrink-0" />
                  <span className="text-xs font-black truncate">
                    Welcome Gift: +{welcomeBonusCount} Free Matches
                  </span>
                </div>
                <button
                  type="button"
                  disabled={Boolean(busyKey)}
                  onClick={handleClaimWelcome}
                  className="rounded-lg bg-slate-950 hover:bg-slate-800 px-2.5 py-1 text-[11px] font-black text-white shrink-0 transition cursor-pointer"
                >
                  {busyKey === 'welcome_bonus' ? 'Claiming...' : 'Claim Free'}
                </button>
              </div>
            )}

            {/* Quick Category Pills + Primary CTA (Zero Jagged Wrapping on Mobile) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 flex-1">
                {visiblePacks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openWithTab('matches')}
                    className="inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 px-3 py-2 text-xs font-bold text-emerald-200 transition cursor-pointer"
                  >
                    <Zap className="h-3.5 w-3.5 text-emerald-300 shrink-0" />
                    <span className="truncate">Matches ₹{perMatchPrice}+</span>
                  </button>
                )}
                {visibleTrnPacks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => openWithTab('tournaments')}
                    className="inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 px-3 py-2 text-xs font-bold text-amber-200 transition cursor-pointer"
                  >
                    <Trophy className="h-3.5 w-3.5 text-amber-300 shrink-0" />
                    <span className="truncate">Tournaments ₹{trnPriceHint}+</span>
                  </button>
                )}
                {!sub.isProActive && visiblePacks.length === 0 && enabledPaidPlans.slice(0, 1).map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    onClick={() => openWithTab('plans')}
                    className="inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 px-3 py-2 text-xs font-bold text-sky-200 transition cursor-pointer"
                  >
                    <Crown className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                    <span className="truncate">{p.name} ₹{p.price}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => openWithTab('matches')}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 px-4 py-2.5 text-xs sm:text-sm font-black text-white shadow-sm transition cursor-pointer shrink-0"
              >
                <span>{sub.isProActive ? 'Manage Plan & Credits' : 'Upgrade & Buy Credits'}</span>
                <ChevronRight className="h-4 w-4" />
              </button>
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

      {/* ─── Responsive Mobile Bottom Sheet / Desktop Medium Modal ─── */}
      <Modal
        open={open && !razorpayActive}
        onClose={() => setOpen(false)}
        title={showHistoryView ? 'Subscription & Payment History' : 'Plans, Credits & Coins'}
        medium
        sheetMobile
        flush
      >
        {/* Pinned Dark Gradient Header */}
        <div className="shrink-0 bg-gradient-to-r from-slate-950 via-slate-900 to-emerald-950 text-white px-4 pt-2.5 pb-3.5 sm:px-5 sm:pt-4 sm:pb-4 border-b border-white/10">
          <div className="mx-auto mb-2.5 h-1 w-10 rounded-full bg-white/25 sm:hidden" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-orange-500 text-slate-950">
                {showHistoryView ? <History className="h-4 w-4" /> : <Crown className="h-4 w-4" />}
              </div>
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-black text-white truncate">
                  {showHistoryView ? 'Payment History' : 'Plans, Credits & Coins'}
                </h2>
                <p className="text-[11px] text-slate-300 truncate">
                  {showHistoryView
                    ? `${history.length} ${history.length === 1 ? 'record' : 'records'} on your account`
                    : `${activeMatchLabel}${matchCredits > 0 ? ` (+${matchCredits} Cr)` : ''} · ${activeTrnLabel}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {showHistoryView ? (
                <button
                  type="button"
                  onClick={() => setShowHistoryView(false)}
                  className="inline-flex items-center gap-1 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 px-2.5 py-1.5 text-xs font-black text-white transition cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Plans</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowHistoryView(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 px-2.5 py-1.5 text-xs font-black text-white transition cursor-pointer"
                >
                  <History className="h-3.5 w-3.5 text-amber-300" />
                  <span>History</span>
                  {history.length > 0 && (
                    <span className="rounded-full bg-amber-400/30 px-1.5 text-[10px] text-amber-200">
                      {history.length}
                    </span>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 transition cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Coins Wallet Bar inside Pinned Header (Main View Only) */}
          {!showHistoryView && rewardCoinsEnabled && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-white/10 border border-white/10 px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <Coins className="h-4 w-4 text-amber-300 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-black text-amber-200 truncate">
                    {formatCoinAmt(rewardCoins)} Coins (₹{formatCoinAmt(rewardCoins)})
                  </div>
                  <div className="text-[10.5px] text-slate-300 truncate">
                    Earn {rewardCoinPercent}% cashback on every payment
                  </div>
                </div>
              </div>
              {rewardCoins > 0 ? (
                <button
                  type="button"
                  role="switch"
                  aria-checked={useCoinsOnPay}
                  onClick={() => setUseCoinsOnPay((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-black transition cursor-pointer shrink-0 ${
                    useCoinsOnPay
                      ? 'bg-amber-400 text-slate-950 shadow-xs'
                      : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                >
                  {useCoinsOnPay ? <Check className="h-3.5 w-3.5" /> : null}
                  <span>{useCoinsOnPay ? 'Using Coins' : 'Use Coins'}</span>
                </button>
              ) : (
                isRazorpayMode && razorpayConfigured && razorpayKeyMode === 'test' && (
                  <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-200 uppercase shrink-0">
                    Test UPI
                  </span>
                )
              )}
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain bg-slate-50/70 p-3.5 sm:p-5 space-y-3 text-xs sm:text-sm">
          {showHistoryView ? (
            /* ─── Dedicated Separate History View ─── */
            <div className="space-y-3">
              {rewardCoinsEnabled && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-black text-amber-900">
                    <Coins className="h-4 w-4 text-amber-600" />
                    Current Wallet: {formatCoinAmt(rewardCoins)} Coins (₹{formatCoinAmt(rewardCoins)})
                  </span>
                  <span className="text-[11px] font-semibold text-amber-800">+{rewardCoinPercent}% per order</span>
                </div>
              )}

              {history.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center space-y-2">
                  <History className="h-8 w-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-800">No subscription or credit purchases yet.</p>
                  <p className="text-xs text-slate-500">
                    Your plan activations, match packs, tournament passes, and reward coins will appear here.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowHistoryView(false)}
                    className="btn btn-primary text-xs font-black mt-2"
                  >
                    Browse Matches & Plans
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {history.map((item) => {
                    const statusClass =
                      item.status === 'active'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : item.status === 'expired'
                        ? 'bg-amber-100 text-amber-800 border-amber-200'
                        : 'bg-rose-100 text-rose-700 border-rose-200';
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-black text-sm text-slate-900">{item.planName}</span>
                              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-black uppercase ${statusClass}`}>
                                {item.status}
                              </span>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-sm sm:text-base font-black text-emerald-700">₹{item.amount}</div>
                            {item.originalAmount > item.amount && (
                              <div className="text-[11px] text-slate-400 line-through">₹{item.originalAmount}</div>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-xl bg-slate-50 border border-slate-100 px-3 py-2 text-[11.5px] text-slate-600">
                          <div className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            <span>Paid: <strong className="text-slate-800">{fmtDate(item.subscribedAt)}</strong></span>
                          </div>
                          {item.expiresAt ? (
                            <div className="flex items-center gap-1.5">
                              <Sparkles className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                              <span>Valid till: <strong className="text-slate-800">{new Date(item.expiresAt).toLocaleDateString()}</strong></span>
                            </div>
                          ) : null}
                        </div>

                        {(item.coinsEarned > 0 || item.coinsUsed > 0 || item.paymentRef) && (
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {item.coinsEarned > 0 && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 font-black text-amber-800">
                                  🪙 +{formatCoinAmt(item.coinsEarned)} earned
                                </span>
                              )}
                              {item.coinsUsed > 0 && (
                                <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-black text-emerald-800">
                                  🪙 -{formatCoinAmt(item.coinsUsed)} redeemed
                                </span>
                              )}
                            </div>
                            {item.paymentRef && (
                              <span className="font-mono text-[10.5px] text-slate-400 break-all">
                                Ref: {item.paymentRef}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <>
              {sub.isProActive && (sub.startedAt || sub.expiresAt) && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900 flex flex-wrap items-center justify-between gap-1.5">
                  <span>
                    Active: <strong>{sub.planName}</strong>
                    {sub.startedAt ? ` · Since ${new Date(sub.startedAt).toLocaleDateString()}` : ''}
                    {sub.expiresAt ? ` · Valid until ${new Date(sub.expiresAt).toLocaleDateString()}` : ''}
                  </span>
                </div>
              )}

              {successMsg && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}
              <ErrorBox message={error} />

              {/* Clean 3-Tab Filter ONLY: Matches | Tournaments | Plans (Mobile-Safe Stacked Labels) */}
              <div className={`grid ${tabGridCols} gap-1.5 rounded-2xl bg-slate-200/80 p-1.5`}>
                {filterTabs.map(({ key, label, badge, icon: TabIcon }) => {
                  const active = currentTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveTab(key)}
                      className={`flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 rounded-xl px-1.5 py-2 text-xs font-black transition cursor-pointer ${
                        active
                          ? 'bg-slate-900 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-white/80 hover:text-slate-900'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 min-w-0">
                        <TabIcon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-emerald-400' : 'text-slate-500'}`} />
                        <span className="truncate">{label}</span>
                      </span>
                      {badge && (
                        <span
                          className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold leading-tight ${
                            active ? 'bg-amber-400/20 text-amber-300' : 'bg-white/80 text-slate-600'
                          }`}
                        >
                          {badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Offer Banner */}
              {offerBannerEnabled && offerBannerText && (
                <div className="rounded-xl bg-gradient-to-r from-rose-500 to-amber-500 px-3 py-2 text-xs font-black text-white flex items-center gap-2 shadow-xs">
                  <Tag className="h-3.5 w-3.5 shrink-0" />
                  <span>{offerBannerText}</span>
                </div>
              )}

              {/* TAB 1: Pay-Per-Match Credit Packs */}
              {currentTab === 'matches' && (
                <div className="space-y-2.5 anim-tab-content">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-0.5">
                    <span className="font-bold text-slate-600">
                      {monthlyFreeEnabled
                        ? `${monthlyFreeCap} Free/month (resets on 1st)`
                        : 'Pay-per-match credits'}
                    </span>
                    <span className="rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-xs font-black text-emerald-800">
                      Balance: {matchCredits} Matches
                    </span>
                  </div>

                  {welcomeBonusAvailable && (
                    <div className="rounded-2xl border border-amber-300 bg-gradient-to-r from-amber-50 to-emerald-50 p-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-black text-slate-900">
                          Welcome Gift: {welcomeBonusCount} Free Matches
                        </div>
                        <div className="text-xs text-slate-600">1st-time login bonus · Valid for matches</div>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={handleClaimWelcome}
                        className="btn btn-green text-xs font-black !min-h-[38px] !py-1.5 !px-3.5 rounded-xl shrink-0"
                      >
                        {busyKey === 'welcome_bonus' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                        <span>Claim</span>
                      </button>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {visiblePacks.map((pack) => renderCreditPackCard(pack, false))}
                  </div>
                </div>
              )}

              {/* TAB 2: Tournament Credit Packs */}
              {currentTab === 'tournaments' && (
                <div className="space-y-2.5 anim-tab-content">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-0.5">
                    <span className="font-bold text-slate-600">
                      {nextFreeTournamentAt
                        ? `Next free tournament on ${new Date(nextFreeTournamentAt).toLocaleDateString()}`
                        : freeLimit > 0
                        ? `${freeLimit} Free Tournament / Year`
                        : 'Tournament pass credits'}
                    </span>
                    <span className="rounded-full bg-amber-100 border border-amber-200 px-2.5 py-0.5 text-xs font-black text-amber-900">
                      Balance: {tournamentCredits} Trn
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {visibleTrnPacks.map((pack) => renderCreditPackCard(pack, true))}
                  </div>
                </div>
              )}

              {/* TAB 3: Monthly Plans */}
              {currentTab === 'plans' && (
                <div className="anim-tab-content">
                  {visiblePlans.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center text-xs font-semibold text-slate-600">
                      No subscription plans are currently enabled.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {visiblePlans.map((plan) => {
                        const isCurrent = activeKey === plan.key;
                        const isPro = plan.key === 'tournament_pro';
                        const preview = getPricePreview(plan.price);
                        const earnCoins = calcEarnedCoins(preview.payable);
                        const matchPerk = plan.unlimitedMatches
                          ? 'Unlimited matches (date-to-date)'
                          : `${!monthlyFreeEnabled && plan.key === 'free' ? 0 : (plan.monthlyMatchLimit ?? 5)} free matches / month`;
                        const trnPerk = plan.unlimitedTournaments
                          ? 'Unlimited tournaments'
                          : freeLimit > 0
                          ? `${freeLimit} free tournament / year`
                          : 'Tournament Credit Packs';

                        return (
                          <div
                            key={plan.key}
                            className={`rounded-2xl border p-3.5 sm:p-4 bg-white shadow-2xs space-y-3 ${
                              isCurrent
                                ? 'border-2 border-emerald-500 bg-gradient-to-br from-emerald-50/60 via-white to-white'
                                : isPro
                                ? 'border-amber-300 bg-gradient-to-br from-amber-50/60 via-white to-white'
                                : 'border-slate-200'
                            }`}
                          >
                            {/* Tier Header: Plan Name + Active Badge on Left, Price on Right */}
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="font-black text-slate-900 text-sm sm:text-base">{plan.name}</span>
                                  {isCurrent && (
                                    <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-black text-white uppercase">
                                      Active
                                    </span>
                                  )}
                                  {!isCurrent && isPro && (
                                    <span className="rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-[10px] font-black uppercase">
                                      Pro Tier
                                    </span>
                                  )}
                                </div>
                                {plan.description && (
                                  <p className="mt-0.5 text-xs text-slate-500">{plan.description}</p>
                                )}
                              </div>

                              <div className="text-right shrink-0">
                                <div className="text-base sm:text-lg font-black text-emerald-700">
                                  ₹{!isCurrent && plan.price > 0 ? preview.payable : plan.price}
                                </div>
                                <div className="text-[11px] text-slate-500 font-semibold">
                                  {plan.price > 0 ? `per ${plan.periodDays} days` : 'Free Forever'}
                                </div>
                                {!isCurrent && preview.coinsUsed > 0 && (
                                  <div className="text-[11px] text-slate-400 line-through">₹{plan.price}</div>
                                )}
                              </div>
                            </div>

                            {/* Responsive Feature Checklist Grid */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-xl bg-slate-50/90 border border-slate-100 p-2.5 text-xs text-slate-700 font-medium">
                              <div className="flex items-center gap-1.5">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                <span>{matchPerk}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                <span>{plan.adFree ? 'Ad-Free experience' : 'Standard ads'}</span>
                              </div>
                              <div className="flex items-center gap-1.5 sm:col-span-2">
                                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                <span>{trnPerk}</span>
                              </div>
                            </div>

                            {/* Footer: Reward Cashback + Responsive Full-Width-on-Mobile Button */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-0.5">
                              <div>
                                {!isCurrent && earnCoins > 0 ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 border border-amber-200 px-2.5 py-0.5 text-[11px] font-black text-amber-800">
                                    <Coins className="h-3 w-3 text-amber-600" />
                                    <span>Earn +{formatCoinAmt(earnCoins)} Coins</span>
                                  </span>
                                ) : null}
                              </div>

                              <div className="w-full sm:w-auto">
                                {isCurrent ? (
                                  sub.isProActive ? (
                                    confirmCancelOpen ? (
                                      <div className="flex items-center gap-2 w-full sm:w-auto">
                                        <button
                                          type="button"
                                          disabled={Boolean(busyKey)}
                                          onClick={handleCancelPlan}
                                          className="btn btn-danger flex-1 sm:flex-none text-xs !min-h-[38px] !py-1.5 !px-3 font-black rounded-xl"
                                        >
                                          {busyKey === 'cancel_plan' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                                          <span>Confirm Cancel</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmCancelOpen(false)}
                                          className="btn btn-outline flex-1 sm:flex-none text-xs !min-h-[38px] !py-1.5 !px-3 font-bold rounded-xl"
                                        >
                                          Keep
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmCancelOpen(true)}
                                        className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-600 cursor-pointer"
                                      >
                                        <XCircle className="h-3.5 w-3.5" />
                                        <span>Cancel Plan</span>
                                      </button>
                                    )
                                  ) : (
                                    <span className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-emerald-100 px-3.5 py-2 text-xs font-bold text-emerald-800">
                                      <ShieldCheck className="h-3.5 w-3.5" /> Current Plan
                                    </span>
                                  )
                                ) : canPayOnline && plan.price > 0 ? (
                                  <button
                                    type="button"
                                    disabled={Boolean(busyKey)}
                                    onClick={() => handleSelectPlan(plan)}
                                    className={`btn w-full sm:w-auto text-xs sm:text-sm font-black !min-h-[40px] !py-2 !px-4 rounded-xl ${
                                      preview.fullyFreeByCoins || isPro
                                        ? 'bg-amber-500 hover:bg-amber-600 text-white'
                                        : 'btn-primary'
                                    }`}
                                  >
                                    {busyKey === plan.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                                    <span>
                                      {preview.fullyFreeByCoins
                                        ? `Use ${formatCoinAmt(preview.coinsUsed)} Coins`
                                        : sub.isProActive
                                        ? `Upgrade for ₹${preview.payable}`
                                        : isRazorpayMode
                                        ? `Pay ₹${preview.payable}`
                                        : `Activate ₹${preview.payable}`}
                                    </span>
                                  </button>
                                ) : plan.price === 0 ? null : (
                                  <span className="text-xs font-semibold text-slate-500">Contact Support</span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {/* Support Footer */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-emerald-950 flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
              <span>
                {isRazorpayMode && razorpayConfigured
                  ? 'Razorpay UPI / Card · Credits never expire'
                  : 'Purchased credits never expire'}
              </span>
            </span>
            <a
              href={`https://wa.me/91${String(meData?.supportWhatsApp || features?.supportWhatsApp || '9363639612').replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(
                `Hi Support, I need help with Subscription / Match Credits${user?.username ? ` (@${user.username})` : ''}.`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-black text-white shrink-0 transition"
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
