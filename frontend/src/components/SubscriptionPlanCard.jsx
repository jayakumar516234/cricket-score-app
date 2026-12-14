import { useState } from 'react';
import { Crown, ChevronRight, CheckCircle2, Sparkles, ShieldCheck, Loader2 } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { invalidateCache, useFetch } from '../useFetch.js';
import { ErrorBox, Modal, fmtDate } from './ui.jsx';

export function SubscriptionPlanCard({
  features,
  user,
  compact = false,
  externalOpen,
  onExternalClose,
  onSubscribed,
}) {
  const { updateUser } = useAuth();
  const [internalOpen, setInternalOpen] = useState(false);
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const enabled = Boolean(features?.subscriptionEnabled);
  const { data: meData, reload: reloadMe } = useFetch(
    enabled && user ? '/subscriptions/me' : null,
    { poll: 30000 }
  );

  const open = externalOpen !== undefined ? externalOpen : internalOpen;
  const setOpen = (v) => {
    if (externalOpen !== undefined && !v) onExternalClose?.();
    else setInternalOpen(v);
  };

  if (!enabled) return null;

  const plans = Array.isArray(meData?.plans) && meData.plans.length
    ? meData.plans
    : (Array.isArray(features?.subscriptionPlans) ? features.subscriptionPlans : []);
  const sub = meData?.subscription || user?.subscription || {};
  const usage = meData?.usage || { monthlyMatchesUsed: 0, monthlyTournamentsUsed: 0 };
  const visiblePlans = plans.filter((p) => p.enabled);
  const enabledPaidPlans = visiblePlans.filter((p) => p.key !== 'free');
  const freePlan = plans.find((p) => p.key === 'free');
  const defaultPlan = plans.find((p) => p.isDefault) || freePlan;
  const activeKey = sub.isProActive ? sub.planKey : (defaultPlan?.key || 'free');

  const isTestMode = (meData?.mode || features?.subscriptionMode || 'test') === 'test';
  const freeLimit = Number(features?.subscriptionFreeTournamentLimit ?? 1);

  const activeMatchLabel = sub.unlimitedMatches
    ? `${usage.monthlyMatchesUsed || 0} / Unlimited`
    : `${usage.monthlyMatchesUsed || 0} / ${sub.monthlyMatchLimit ?? freePlan?.monthlyMatchLimit ?? 15}`;

  const activeTrnLabel = !sub.allowTournaments
    ? 'Locked'
    : sub.unlimitedTournaments
    ? `${usage.monthlyTournamentsUsed || 0} / Unlimited`
    : `${usage.monthlyTournamentsUsed || 0} / ${sub.monthlyTournamentLimit ?? freePlan?.monthlyTournamentLimit ?? 1}`;

  const handleSelectPlan = async (planKey) => {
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

  return (
    <>
      {externalOpen === undefined && (
        <section className={`card border border-amber-300 bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 shadow-xs ${compact ? 'p-3' : 'p-3.5 sm:p-4'}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                <Crown className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xs sm:text-sm font-black text-slate-900">
                    {sub.isProActive ? sub.planName : `${freePlan?.name || 'Free'} Plan`}
                  </h2>
                  {sub.isProActive ? (
                    <span className="rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                      ACTIVE{sub.expiresAt ? ` · Until ${new Date(sub.expiresAt).toLocaleDateString()}` : ''}
                    </span>
                  ) : enabledPaidPlans.length > 0 ? (
                    <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-black text-amber-900">
                      {enabledPaidPlans.map((p) => `${p.name} ₹${p.price}`).join(' · ')}
                    </span>
                  ) : (
                    <span className="rounded-full bg-emerald-100 border border-emerald-200 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                      DEFAULT FREE
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-700 font-semibold">
                  <span>Matches this month: <strong>{activeMatchLabel}</strong></span>
                  <span>Tournaments this month: <strong>{activeTrnLabel}</strong></span>
                  <span className={sub.adFree ? 'text-emerald-700 font-bold' : 'text-slate-500'}>
                    {sub.adFree ? '✓ Ad-Free' : 'Standard Ads'}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => { setError(''); setSuccessMsg(''); setOpen(true); }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-2 text-xs font-bold text-white shadow-xs transition shrink-0"
            >
              <span>{sub.isProActive ? 'Manage Plan' : 'Upgrade Plan'}</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </section>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Subscription Plans & Monthly Usage" wide>
        <div className="space-y-3.5 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-amber-950">
              <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                {isTestMode
                  ? 'Test / Preview Mode: Activate any plan instantly without bank details.'
                  : 'Contact Super Admin to activate your selected plan.'}
              </span>
            </div>
            <div className="text-[11px] font-bold text-slate-700">
              This Month: <span className="text-emerald-700">{activeMatchLabel} matches</span> · <span className="text-amber-800">{activeTrnLabel} trn</span>
            </div>
          </div>

          {sub.isProActive && sub.expiresAt && (
            <div className="text-[11px] font-bold text-emerald-700 px-1">
              Current Plan ({sub.planName}) expires on {fmtDate(sub.expiresAt)}
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}
          <ErrorBox message={error} />

          {visiblePlans.length === 0 ? (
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
                  ? 'Unlimited monthly matches'
                  : `${plan.monthlyMatchLimit ?? 15} matches / month`;
                const trnPerk = !plan.allowTournaments
                  ? 'No Tournament creation'
                  : plan.unlimitedTournaments
                  ? 'Unlimited tournaments'
                  : `${plan.monthlyTournamentLimit ?? freeLimit} tournament / month`;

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
                      <div className="rounded-xl bg-emerald-100 text-emerald-800 font-bold text-xs py-2 text-center flex items-center justify-center gap-1">
                        <ShieldCheck className="h-3.5 w-3.5" /> Active Plan
                      </div>
                    ) : isTestMode ? (
                      <button
                        type="button"
                        disabled={Boolean(busyKey)}
                        onClick={() => handleSelectPlan(plan.key)}
                        className={`btn w-full text-xs font-black !py-2 ${
                          isPro
                            ? 'bg-amber-500 hover:bg-amber-600 text-white'
                            : isAdFree || plan.price > 0
                            ? 'btn-primary'
                            : 'btn-outline'
                        }`}
                      >
                        {busyKey === plan.key ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                        <span>{plan.price === 0 ? `Switch to ${plan.name}` : `Activate ₹${plan.price}`}</span>
                      </button>
                    ) : (
                      <div className="rounded-xl border border-slate-200 bg-slate-50 py-2 px-2 text-center text-[11px] font-semibold text-slate-600">
                        Super Admin Activates
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>
    </>
  );
}
