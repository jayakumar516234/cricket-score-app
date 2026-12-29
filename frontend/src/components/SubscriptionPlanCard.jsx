import { useEffect, useState } from 'react';
import { Crown, ChevronRight, CheckCircle2, Sparkles, ShieldCheck, Loader2, Gift, Tag, Trophy, MessageCircle, XCircle } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { invalidateCache, useFetch } from '../useFetch.js';
import { openRazorpayCheckout } from '../utils/razorpay.js';
import { ErrorBox, Modal, fmtDate } from './ui.jsx';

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

  const activeMatchLabel = sub.unlimitedMatches
    ? `${usage.monthlyMatchesUsed || 0} / Unlimited`
    : `${Math.min(usage.monthlyMatchesUsed || 0, monthlyFreeCap)} / ${monthlyFreeCap} Free`;

  const openWithTab = (tab = 'all') => {
    setError('');
    setSuccessMsg('');
    setActiveTab(tab);
    setOpen(true);
  };

  const activeTrnLabel = sub.unlimitedTournaments
    ? `${usage.totalTournamentsUsed || 0} / Unlimited`
    : freeLimit > 0
    ? `${Math.min(yearlyFreeUsed, freeLimit)} / ${freeLimit} Free/Yr`
    : `${tournamentCredits} Credits`;

  const runRazorpayPurchase = async ({ purchaseKind, itemKey, description, busyId, fallbackMsg }) => {
    setBusyKey(busyId);
    setError('');
    setSuccessMsg('');
    try {
      const orderRes = await api('/subscriptions/razorpay/create-order', {
        method: 'POST',
        body: { purchaseKind, itemKey },
      });
      // Suspend native <dialog> top-layer so Razorpay Checkout iframe renders and receives clicks cleanly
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
    if (isRazorpayMode && planPrice > 0) {
      await runRazorpayPurchase({
        purchaseKind: 'plan',
        itemKey: planKey,
        description: `${plan.name || planKey} · ₹${planPrice}`,
        busyId: planKey,
        fallbackMsg: `${plan.name || 'Plan'} activated!`,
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
    if (isRazorpayMode && packPrice > 0) {
      await runRazorpayPurchase({
        purchaseKind: isTournament ? 'tournament_credits' : 'credits',
        itemKey: packKey,
        description: `${pack.name || packKey} · ₹${packPrice}`,
        busyId: packKey,
        fallbackMsg: 'Credits added!',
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
        <section className={`card border border-amber-300/90 bg-gradient-to-r from-amber-50 via-yellow-50/80 to-orange-50 shadow-sm ${compact ? 'p-4' : 'p-4 sm:p-5'}`}>
          <div className="flex flex-wrap items-center justify-between gap-3.5">
            <div className="flex items-start gap-3 min-w-0 flex-1">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm">
                <Crown className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-black text-slate-900">
                    {sub.isProActive ? sub.planName : `${freePlan?.name || 'Free'} Plan`}
                  </h2>
                  {sub.isProActive ? (
                    <span className="rounded-full bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-black text-emerald-800">
                      ACTIVE{sub.expiresAt ? ` · Until ${new Date(sub.expiresAt).toLocaleDateString()}` : ''}
                    </span>
                  ) : (
                    <>
                      {visiblePacks.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openWithTab('matches')}
                          className="rounded-full bg-emerald-100 hover:bg-emerald-200 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-black text-emerald-800 transition cursor-pointer"
                        >
                          Matches ₹{perMatchPrice}+
                        </button>
                      )}
                      {visibleTrnPacks.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openWithTab('tournaments')}
                          className="rounded-full bg-amber-100 hover:bg-amber-200 border border-amber-200 px-2.5 py-0.5 text-[11px] font-black text-amber-900 transition cursor-pointer"
                        >
                          Tournaments ₹{visibleTrnPacks[0]?.price ?? 50}+
                        </button>
                      )}
                      {enabledPaidPlans.map((p) => (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => openWithTab('plans')}
                          className="rounded-full bg-sky-100 hover:bg-sky-200 border border-sky-200 px-2.5 py-0.5 text-[11px] font-black text-sky-900 transition cursor-pointer"
                        >
                          {p.name} ₹{p.price}
                        </button>
                      ))}
                    </>
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-slate-700 font-semibold">
                  <span>Monthly Quota: <strong>{activeMatchLabel}</strong> <span className="text-[10.5px] text-slate-500">(Resets 1st)</span></span>
                  {matchCredits > 0 && (
                    <span className="rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[11px] font-black text-emerald-800">
                      {matchCredits} Match Credits
                    </span>
                  )}
                  {tournamentCredits > 0 && (
                    <span className="rounded-full bg-amber-100 border border-amber-200 px-2 py-0.5 text-[11px] font-black text-amber-900">
                      {tournamentCredits} Tournament Credits
                    </span>
                  )}
                  <span>Tournaments: <strong>{activeTrnLabel}</strong></span>
                  <span className={sub.adFree ? 'text-emerald-700 font-bold' : 'text-slate-500'}>
                    {sub.adFree ? '✓ Ad-Free' : 'Standard Ads'}
                  </span>
                </div>
                {welcomeBonusAvailable && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-100 border border-emerald-300 px-2.5 py-1 text-xs font-black text-emerald-900">
                      <Gift className="h-3.5 w-3.5 text-emerald-700" />
                      <span>Welcome Gift: {welcomeBonusCount} Free Matches</span>
                    </span>
                    <button
                      type="button"
                      disabled={Boolean(busyKey)}
                      onClick={handleClaimWelcome}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1 text-xs font-black text-white shadow-2xs transition cursor-pointer"
                    >
                      {busyKey === 'welcome_bonus' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                      <span>Claim Now</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => openWithTab('all')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs sm:text-sm font-bold text-white shadow-sm transition shrink-0"
            >
              <span>{sub.isProActive ? 'Manage Plan' : 'Upgrade Plan'}</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {razorpayActive && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs text-white text-sm font-bold gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
          <span>Opening Razorpay Checkout...</span>
        </div>
      )}

      <Modal open={open && !razorpayActive} onClose={() => setOpen(false)} title="Subscription Plans & Monthly Usage" wide>
        <div className="space-y-3.5 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-amber-950 flex-wrap">
              <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                {isRazorpayMode && razorpayConfigured
                  ? 'Pay securely via UPI (GPay, PhonePe, Paytm), Cards or NetBanking.'
                  : isRazorpayMode
                  ? 'Online payment gateway is awaiting server keys. Contact support to activate.'
                  : isTestMode
                  ? 'Choose a plan to activate instantly.'
                  : 'Contact support to activate your selected plan.'}
              </span>
              {isRazorpayMode && razorpayConfigured && razorpayKeyMode === 'test' && (
                <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[9.5px] font-black text-amber-950 uppercase">
                  Test Gateway
                </span>
              )}
            </div>
            <div className="text-[11px] font-bold text-slate-700 flex flex-wrap items-center gap-2">
              <span className="text-emerald-700">{activeMatchLabel} matches</span>
              {matchCredits > 0 && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                  +{matchCredits} credits
                </span>
              )}
              <span>·</span>
              <span className="text-amber-800">{activeTrnLabel} trn</span>
            </div>
          </div>

          {sub.isProActive && sub.expiresAt && (
            <div className="text-[11px] font-bold text-emerald-700 px-1 flex flex-wrap items-center justify-between gap-2">
              <span>Current Plan ({sub.planName}) expires on {fmtDate(sub.expiresAt)}</span>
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
          <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1">
            {[
              ['all', 'All Options'],
              ...(visiblePacks.length > 0 ? [['matches', `Matches (₹${perMatchPrice}+)`]] : []),
              ...(visibleTrnPacks.length > 0 ? [['tournaments', `Tournaments (₹${visibleTrnPacks[0]?.price ?? 50}+)`]] : []),
              ['plans', 'Monthly Plans'],
            ].map(([tabKey, tabLabel]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`flex-1 min-w-[80px] rounded-lg px-2.5 py-1.5 text-[11px] font-black transition cursor-pointer ${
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
          {offerBannerEnabled && offerBannerText && (
            <div className="rounded-xl border border-rose-200 bg-gradient-to-r from-rose-500 via-orange-500 to-amber-500 px-3 py-2 text-xs font-black text-white shadow-xs flex items-center gap-2">
              <Tag className="h-4 w-4 shrink-0" />
              <span>{offerBannerText}</span>
            </div>
          )}

          {/* First-Time Login Welcome 5 Free Matches Bonus */}
          {welcomeBonusAvailable && (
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
                      ? `Free ${monthlyFreeCap} matches reset on the 1st of every month (unused free matches don't carry over). Credits never expire!`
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
                          {pack.badge && (
                            <span className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-black ${
                              isBest ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                            }`}>
                              {pack.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] text-slate-500 mt-0.5">{pack.description}</p>
                        {hasOfferPrice && (
                          <div className="mt-1 flex items-center gap-1.5 text-xs">
                            <span className="line-through text-slate-400 font-semibold">₹{pack.originalPrice}</span>
                            <span className="font-black text-emerald-700">Now ₹{pack.price}</span>
                          </div>
                        )}
                      </div>

                      {canPayOnline ? (
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleBuyPack(pack, false)}
                          className={`btn shrink-0 text-xs font-black !py-2 !px-3 ${
                            isBest ? 'btn-green' : 'btn-primary'
                          }`}
                        >
                          {busyKey === pack.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                          <span>{isRazorpayMode ? `Pay ₹${pack.price}` : `Buy ₹${pack.price}`}</span>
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
                          {pack.badge && (
                            <span className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-black ${
                              isBulk ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'
                            }`}>
                              {pack.badge}
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] text-slate-500 mt-0.5">{pack.description}</p>
                        {hasOfferPrice && (
                          <div className="mt-1 flex items-center gap-1.5 text-xs">
                            <span className="line-through text-slate-400 font-semibold">₹{pack.originalPrice}</span>
                            <span className="font-black text-amber-700">Now ₹{pack.price}</span>
                          </div>
                        )}
                      </div>

                      {canPayOnline ? (
                        <button
                          type="button"
                          disabled={Boolean(busyKey)}
                          onClick={() => handleBuyPack(pack, true)}
                          className={`btn shrink-0 text-xs font-black !py-2 !px-3 ${
                            isBulk ? 'bg-amber-500 hover:bg-amber-600 text-white' : 'btn-outline'
                          }`}
                        >
                          {busyKey === pack.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                          <span>{isRazorpayMode ? `Pay ₹${pack.price}` : `Buy ₹${pack.price}`}</span>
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

                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-black text-slate-900">₹{plan.price}</span>
                        <span className="text-[11px] text-slate-500">
                          {plan.price > 0 ? `/ ${plan.periodDays} days` : 'Free'}
                        </span>
                      </div>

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
                          isPro
                            ? 'bg-amber-500 hover:bg-amber-600 text-white'
                            : isAdFree || plan.price > 0
                            ? 'btn-primary'
                            : 'btn-outline'
                        }`}
                      >
                        {busyKey === plan.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                        <span>
                          {sub.isProActive
                            ? `Upgrade ₹${plan.price}`
                            : isRazorpayMode
                            ? `Pay ₹${plan.price}`
                            : `Activate ₹${plan.price}`}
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
