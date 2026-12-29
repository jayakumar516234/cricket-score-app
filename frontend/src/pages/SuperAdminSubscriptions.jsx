import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Crown,
  IndianRupee,
  Users,
  CheckCircle2,
  Clock,
  Search,
  Plus,
  Pencil,
  Shield,
  Loader2,
  Calendar,
  ArrowLeft,
  XCircle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api, qs } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useMenuConfig } from '../context/MenuConfigContext.jsx';
import { invalidateCache, useFetch } from '../useFetch.js';
import { DropdownSelect, ErrorBox, Modal, Pagination, Spinner, fmtDate } from '../components/ui.jsx';

const PLAN_BADGES = {
  free: 'bg-slate-100 text-slate-700 border-slate-200',
  ad_free: 'bg-sky-100 text-sky-800 border-sky-200',
  tournament_pro: 'bg-amber-100 text-amber-900 border-amber-300',
};

const STATUS_BADGES = {
  active: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  expired: 'bg-amber-100 text-amber-800 border-amber-200',
  cancelled: 'bg-rose-100 text-rose-700 border-rose-200',
};

export default function SuperAdminSubscriptions() {
  const { isSuper } = useAuth();
  const { reload: reloadMenuConfig } = useMenuConfig() ?? {};

  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);

  const [features, setFeatures] = useState(null);
  const [savingConfig, setSavingConfig] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [actionError, setActionError] = useState('');

  // Modals
  const [editPlansOpen, setEditPlansOpen] = useState(false);
  const [planDrafts, setPlanDrafts] = useState([]);
  const [packDrafts, setPackDrafts] = useState([]);
  const [trnPackDrafts, setTrnPackDrafts] = useState([]);
  const [perMatchDraft, setPerMatchDraft] = useState(5);
  const [freeLimitDraft, setFreeLimitDraft] = useState(1);
  const [welcomeCountDraft, setWelcomeCountDraft] = useState(5);
  const [welcomeEnabledDraft, setWelcomeEnabledDraft] = useState(true);
  const [monthlyFreeEnabledDraft, setMonthlyFreeEnabledDraft] = useState(true);
  const [monthlyPlansEnabledDraft, setMonthlyPlansEnabledDraft] = useState(true);
  const [matchCreditsEnabledDraft, setMatchCreditsEnabledDraft] = useState(true);
  const [trnPacksEnabledDraft, setTrnPacksEnabledDraft] = useState(true);
  const [offerBannerEnabledDraft, setOfferBannerEnabledDraft] = useState(true);
  const [offerBannerTextDraft, setOfferBannerTextDraft] = useState('');
  const [rewardCoinsEnabledDraft, setRewardCoinsEnabledDraft] = useState(true);
  const [rewardCoinPctDraft, setRewardCoinPctDraft] = useState(5);
  const [modeDraft, setModeDraft] = useState('test');

  const [assignOpen, setAssignOpen] = useState(false);
  const [candidates, setCandidates] = useState({ teams: [], users: [] });
  const [assignKind, setAssignKind] = useState('plan'); // 'plan' | 'credits' | 'trn_credits'
  const [assignTargetType, setAssignTargetType] = useState('team'); // 'team' | 'user'
  const [assignTeamId, setAssignTeamId] = useState('');
  const [assignUserId, setAssignUserId] = useState('');
  const [assignPlanKey, setAssignPlanKey] = useState('tournament_pro');
  const [assignPackKey, setAssignPackKey] = useState('pack_22');
  const [assignTrnPackKey, setAssignTrnPackKey] = useState('trn_1');
  const [assignCreditsCount, setAssignCreditsCount] = useState('22');
  const [assignAmount, setAssignAmount] = useState('');
  const [assignDays, setAssignDays] = useState('30');
  const [assignNotes, setAssignNotes] = useState('');
  const [assignBusy, setAssignBusy] = useState(false);

  const [detailSub, setDetailSub] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailBusy, setDetailBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (!isSuper) return;
    api('/config/features')
      .then((d) => {
        if (d?.features) setFeatures(d.features);
      })
      .catch(() => {});
  }, [isSuper]);

  const { data, loading, error, reload } = useFetch(
    isSuper ? `/subscriptions/admin/list${qs({ search: q, planKey: planFilter, status: statusFilter, page, limit: 15 })}` : null,
    { poll: 20000 }
  );

  if (!isSuper) {
    return (
      <div className="card p-6 text-center text-sm text-slate-500">
        <Shield className="mx-auto mb-2 h-8 w-8 text-slate-300" />
        Access restricted to Super Admin only.
      </div>
    );
  }

  const notify = (msg) => {
    setActionMsg(msg);
    setTimeout(() => setActionMsg(''), 3500);
  };

  const toggleMasterSubscription = async () => {
    if (!features) return;
    setSavingConfig(true);
    setActionError('');
    try {
      const nextEnabled = !features.subscriptionEnabled;
      const res = await api('/config/features', {
        method: 'PUT',
        body: { subscriptionEnabled: nextEnabled },
      });
      setFeatures(res.features);
      invalidateCache(['/config/features/public', '/tournaments']);
      if (reloadMenuConfig) await reloadMenuConfig();
      notify(nextEnabled ? 'Subscription System turned ON!' : 'Subscription System turned OFF (Everything is now FREE for all users).');
    } catch (err) {
      setActionError(err.message || 'Failed to update subscription switch');
    } finally {
      setSavingConfig(false);
    }
  };

  const openEditPlans = () => {
    const plans = Array.isArray(features?.subscriptionPlans) ? features.subscriptionPlans : [];
    const packs = Array.isArray(features?.subscriptionMatchPacks) ? features.subscriptionMatchPacks : [];
    const trnPacks = Array.isArray(features?.subscriptionTournamentPacks) ? features.subscriptionTournamentPacks : [];
    setPlanDrafts(plans.map((p) => ({ ...p })));
    setPackDrafts(packs.map((p) => ({ ...p })));
    setTrnPackDrafts(trnPacks.map((p) => ({ ...p })));
    setPerMatchDraft(Number(features?.perMatchPrice ?? 5));
    setFreeLimitDraft(Number(features?.subscriptionFreeTournamentLimit ?? 1));
    setWelcomeCountDraft(Number(features?.welcomeFreeMatchesCount ?? 5));
    setWelcomeEnabledDraft(features?.welcomeFreeMatchesEnabled !== false);
    setMonthlyFreeEnabledDraft(features?.monthlyFreeMatchesEnabled !== false);
    setMonthlyPlansEnabledDraft(features?.monthlyPlansEnabled !== false);
    setMatchCreditsEnabledDraft(features?.matchCreditsEnabled !== false);
    setTrnPacksEnabledDraft(features?.tournamentPacksEnabled !== false);
    setOfferBannerEnabledDraft(features?.subscriptionOfferBannerEnabled !== false);
    setOfferBannerTextDraft(features?.subscriptionOfferBannerText || '');
    setRewardCoinsEnabledDraft(features?.rewardCoinsEnabled !== false);
    setRewardCoinPctDraft(Number(features?.rewardCoinPercent ?? 5));
    const m = features?.subscriptionMode;
    setModeDraft(
      m === 'admin_only' || m === 'mock'
        ? m
        : (m === 'razorpay' || features?.razorpayConfigured)
        ? 'razorpay'
        : 'mock'
    );
    setActionError('');
    setEditPlansOpen(true);
  };

  const quickToggleFeature = async (key, label) => {
    if (!features || savingConfig) return;
    const nextVal = !(features[key] !== false);
    setSavingConfig(true);
    setActionError('');
    try {
      const res = await api('/config/features', {
        method: 'PUT',
        body: { [key]: nextVal },
      });
      setFeatures(res.features);
      invalidateCache(['/config/features/public', '/subscriptions/me', '/matches', '/tournaments']);
      if (reloadMenuConfig) await reloadMenuConfig();
      notify(`${label} turned ${nextVal ? 'ON' : 'OFF'}.`);
    } catch (err) {
      setActionError(err.message || `Failed to toggle ${label}`);
    } finally {
      setSavingConfig(false);
    }
  };

  const toggleTrnPackEnabled = async (packKey) => {
    if (!features || savingConfig) return;
    const currentPacks = Array.isArray(features.subscriptionTournamentPacks) ? features.subscriptionTournamentPacks : [];
    const target = currentPacks.find((p) => p.key === packKey);
    if (!target) return;

    const nextPacks = currentPacks.map((p) => (p.key === packKey ? { ...p, enabled: !p.enabled } : p));
    setSavingConfig(true);
    setActionError('');
    try {
      const res = await api('/config/features', {
        method: 'PUT',
        body: { subscriptionTournamentPacks: nextPacks },
      });
      setFeatures(res.features);
      invalidateCache(['/config/features/public', '/subscriptions/me', '/tournaments']);
      if (reloadMenuConfig) await reloadMenuConfig();
      notify(`${target.name} turned ${!target.enabled ? 'ON' : 'OFF'}.`);
    } catch (err) {
      setActionError(err.message || 'Failed to update tournament pack');
    } finally {
      setSavingConfig(false);
    }
  };

  const togglePackEnabled = async (packKey) => {
    if (!features || savingConfig) return;
    const currentPacks = Array.isArray(features.subscriptionMatchPacks) ? features.subscriptionMatchPacks : [];
    const target = currentPacks.find((p) => p.key === packKey);
    if (!target) return;

    const nextPacks = currentPacks.map((p) => (p.key === packKey ? { ...p, enabled: !p.enabled } : p));
    setSavingConfig(true);
    setActionError('');
    try {
      const res = await api('/config/features', {
        method: 'PUT',
        body: { subscriptionMatchPacks: nextPacks },
      });
      setFeatures(res.features);
      invalidateCache(['/config/features/public', '/subscriptions/me', '/matches']);
      if (reloadMenuConfig) await reloadMenuConfig();
      notify(`${target.name} turned ${!target.enabled ? 'ON' : 'OFF'}.`);
    } catch (err) {
      setActionError(err.message || 'Failed to update pack status');
    } finally {
      setSavingConfig(false);
    }
  };

  const togglePlanEnabled = async (planKey) => {
    if (!features || savingConfig) return;
    const currentPlans = Array.isArray(features.subscriptionPlans) ? features.subscriptionPlans : [];
    const target = currentPlans.find((p) => p.key === planKey);
    if (!target) return;

    const nextPlans = currentPlans.map((p) => (p.key === planKey ? { ...p, enabled: !p.enabled } : p));
    setSavingConfig(true);
    setActionError('');
    try {
      const res = await api('/config/features', {
        method: 'PUT',
        body: { subscriptionPlans: nextPlans },
      });
      setFeatures(res.features);
      invalidateCache(['/config/features/public', '/tournaments', '/subscriptions/me']);
      if (reloadMenuConfig) await reloadMenuConfig();
      notify(`${target.name} plan turned ${!target.enabled ? 'ON' : 'OFF'}.`);
    } catch (err) {
      setActionError(err.message || 'Failed to update plan status');
    } finally {
      setSavingConfig(false);
    }
  };

  const addExtraPlanDraft = () => {
    if (planDrafts.length >= 15) return;
    const suffix = Date.now().toString(36).slice(-4);
    setPlanDrafts((prev) => [
      ...prev,
      {
        key: `custom_${suffix}_${prev.length + 1}`,
        name: `Custom Plan ${prev.length - 2}`,
        price: 99,
        periodDays: 30,
        enabled: true,
        isDefault: false,
        isCustom: true,
        adFree: true,
        allowTournaments: true,
        unlimitedMatches: false,
        monthlyMatchLimit: 30,
        unlimitedTournaments: false,
        monthlyTournamentLimit: 2,
        description: 'Custom matches, tournaments & ad-free benefits',
      },
    ]);
  };

  const handleSavePlans = async (e) => {
    e.preventDefault();
    setSavingConfig(true);
    setActionError('');
    try {
      const res = await api('/config/features', {
        method: 'PUT',
        body: {
          subscriptionPlans: planDrafts,
          subscriptionMatchPacks: packDrafts,
          subscriptionTournamentPacks: trnPackDrafts,
          perMatchPrice: Number(perMatchDraft),
          subscriptionFreeTournamentLimit: Number(freeLimitDraft),
          welcomeFreeMatchesCount: Number(welcomeCountDraft),
          welcomeFreeMatchesEnabled: Boolean(welcomeEnabledDraft),
          monthlyFreeMatchesEnabled: Boolean(monthlyFreeEnabledDraft),
          monthlyPlansEnabled: Boolean(monthlyPlansEnabledDraft),
          matchCreditsEnabled: Boolean(matchCreditsEnabledDraft),
          tournamentPacksEnabled: Boolean(trnPacksEnabledDraft),
          subscriptionOfferBannerEnabled: Boolean(offerBannerEnabledDraft),
          subscriptionOfferBannerText: offerBannerTextDraft,
          rewardCoinsEnabled: Boolean(rewardCoinsEnabledDraft),
          rewardCoinPercent: Number(rewardCoinPctDraft),
          subscriptionMode: modeDraft,
        },
      });
      setFeatures(res.features);
      invalidateCache(['/config/features/public', '/tournaments', '/subscriptions/me', '/matches']);
      if (reloadMenuConfig) await reloadMenuConfig();
      setEditPlansOpen(false);
      notify('Subscription plans, packs & offers updated!');
    } catch (err) {
      setActionError(err.message || 'Failed to save plan settings');
    } finally {
      setSavingConfig(false);
    }
  };

  const openAssignModal = async () => {
    setActionError('');
    setAssignOpen(true);
    setAssignKind('plan');
    const availablePlans = features?.subscriptionPlans || [];
    const availablePacks = features?.subscriptionMatchPacks || [];
    const availableTrnPacks = features?.subscriptionTournamentPacks || [];
    const preferred =
      availablePlans.find((p) => p.enabled && p.key !== 'free') ||
      availablePlans.find((p) => p.key === 'tournament_pro') ||
      availablePlans[0];
    const preferredPack =
      availablePacks.find((p) => p.key === 'pack_22') ||
      availablePacks[0];
    const preferredTrnPack =
      availableTrnPacks.find((p) => p.key === 'trn_1') ||
      availableTrnPacks[0];
    setAssignPlanKey(preferred?.key || 'free');
    setAssignPackKey(preferredPack?.key || 'pack_22');
    setAssignTrnPackKey(preferredTrnPack?.key || 'trn_1');
    setAssignCreditsCount(String(preferredPack?.matches ?? 22));
    setAssignAmount(String(preferred?.price ?? 59));
    setAssignDays(String(preferred?.periodDays ?? 30));
    setAssignNotes('');
    try {
      const res = await api('/subscriptions/admin/candidates');
      setCandidates({ teams: res.teams || [], users: res.users || [] });
    } catch (err) {
      setActionError(err.message || 'Failed to load teams/users');
    }
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (assignTargetType === 'team' && !assignTeamId) {
      setActionError('Please select a team');
      return;
    }
    if (assignTargetType === 'user' && !assignUserId) {
      setActionError('Please select a user');
      return;
    }
    setAssignBusy(true);
    setActionError('');
    try {
      const targetPayload = assignTargetType === 'team' ? { teamId: assignTeamId } : { userId: assignUserId };
      const res =
        assignKind === 'credits'
          ? await api('/subscriptions/admin/add-credits', {
              method: 'POST',
              body: {
                ...targetPayload,
                packKey: assignPackKey !== 'custom' ? assignPackKey : undefined,
                matches: Number(assignCreditsCount) || undefined,
                amount: assignAmount !== '' ? Number(assignAmount) : undefined,
                notes: assignNotes.trim(),
              },
            })
          : assignKind === 'trn_credits'
          ? await api('/subscriptions/admin/add-tournament-credits', {
              method: 'POST',
              body: {
                ...targetPayload,
                packKey: assignTrnPackKey !== 'custom' ? assignTrnPackKey : undefined,
                tournaments: Number(assignCreditsCount) || undefined,
                amount: assignAmount !== '' ? Number(assignAmount) : undefined,
                notes: assignNotes.trim(),
              },
            })
          : await api('/subscriptions/admin/assign', {
              method: 'POST',
              body: {
                ...targetPayload,
                planKey: assignPlanKey,
                amount: assignAmount !== '' ? Number(assignAmount) : undefined,
                periodDays: assignDays !== '' ? Number(assignDays) : undefined,
                notes: assignNotes.trim(),
              },
            });
      setAssignOpen(false);
      setAssignTeamId('');
      setAssignUserId('');
      notify(res.message || 'Updated successfully!');
      reload();
    } catch (err) {
      setActionError(err.message || 'Failed to assign');
    } finally {
      setAssignBusy(false);
    }
  };

  const openSubDetail = async (item) => {
    setDetailSub(item);
    setDetailLoading(true);
    try {
      const res = await api(`/subscriptions/admin/${item.id}`);
      if (res?.subscription) setDetailSub(res.subscription);
    } catch {
      // Keep list preview if detail call fails
    } finally {
      setDetailLoading(false);
    }
  };

  const updateSubRecord = async (patch, successLabel) => {
    if (!detailSub) return;
    setDetailBusy(true);
    setActionError('');
    try {
      const res = await api(`/subscriptions/admin/${detailSub.id}`, {
        method: 'PATCH',
        body: patch,
      });
      if (res?.subscription) setDetailSub(res.subscription);
      notify(successLabel);
      reload();
    } catch (err) {
      setActionError(err.message || 'Failed to update subscription');
    } finally {
      setDetailBusy(false);
    }
  };

  const summary = data?.summary || { totalRevenue: 0, activeCount: 0, adFreeCount: 0, tournamentProCount: 0, creditPackCount: 0, totalCount: 0 };
  const items = data?.items || [];
  const plans = features?.subscriptionPlans || [];
  const matchPacks = features?.subscriptionMatchPacks || [];
  const trnPacks = features?.subscriptionTournamentPacks || [];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link to="/superadmin/config" className="btn btn-ghost !p-2" aria-label="Back to Super Admin controls">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2">
              <Crown className="h-5 w-5 text-amber-500" />
              <span>Subscriptions &amp; Plans (Super Admin)</span>
            </h1>
            <p className="text-[11px] text-slate-500">
              Manage 3-tier plans (Free / Ad-Free / Tournament Pro), track subscribed teams &amp; revenue without bank setup.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={openEditPlans}
            disabled={!features}
            className="btn btn-outline text-xs !py-2 !px-3 font-bold"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Edit Plans &amp; Prices</span>
          </button>
          <button
            type="button"
            onClick={openAssignModal}
            className="btn btn-green text-xs !py-2 !px-3 font-bold shadow-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Team Subscription</span>
          </button>
        </div>
      </div>

      {actionMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{actionMsg}</span>
        </div>
      )}
      <ErrorBox message={actionError || error} onRetry={reload} />

      {/* Master Switch & Active Plans Strip */}
      <div className="card p-4 bg-gradient-to-br from-slate-900 to-navy-950 text-white border border-navy-800 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Sparkles className="h-4 w-4 text-amber-400" />
              <span className="text-sm font-black">Master Subscription Switch</span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                features?.subscriptionEnabled ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'bg-white/10 text-slate-300'
              }`}>
                {features?.subscriptionEnabled ? 'ON · Paid Plans Active' : 'OFF · Everything Free'}
              </span>
              {features && (
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                  features.razorpayConfigured
                    ? features.razorpayKeyMode === 'live'
                      ? 'bg-emerald-400/20 text-emerald-200 border border-emerald-300/40'
                      : 'bg-sky-400/20 text-sky-200 border border-sky-300/40'
                    : 'bg-rose-400/20 text-rose-200 border border-rose-300/40'
                }`}>
                  {features.razorpayConfigured
                    ? features.razorpayKeyMode === 'live'
                      ? 'Razorpay LIVE Keys Ready'
                      : 'Razorpay TEST Keys Ready'
                    : 'Razorpay Keys Not Set (.env)'}
                </span>
              )}
              {features?.razorpayConfigured && features.subscriptionMode !== 'razorpay' && (
                <button
                  type="button"
                  disabled={savingConfig}
                  onClick={async () => {
                    setSavingConfig(true);
                    setActionError('');
                    try {
                      const res = await api('/config/features', {
                        method: 'PUT',
                        body: { subscriptionMode: 'razorpay' },
                      });
                      setFeatures(res.features);
                      invalidateCache(['/config/features/public', '/subscriptions/me', '/matches', '/tournaments']);
                      notify('Switched Activation Mode to Razorpay Gateway!');
                    } catch (err) {
                      setActionError(err.message || 'Failed to switch to Razorpay mode');
                    } finally {
                      setSavingConfig(false);
                    }
                  }}
                  className="rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 px-2.5 py-0.5 text-[10px] font-black transition cursor-pointer"
                >
                  Switch to Razorpay Checkout
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-300 mt-1">
              {features?.subscriptionEnabled
                ? `Active (${features.subscriptionMode === 'razorpay' ? 'Razorpay UPI/Card Gateway' : features.subscriptionMode === 'admin_only' ? 'Super Admin Assign Only' : 'In-App Test Mode'}). Free tournaments allowed before ₹${plans.find((p) => p.key === 'tournament_pro')?.price ?? 50} Pro: ${features.subscriptionFreeTournamentLimit ?? 1}.`
                : 'When OFF, all users get unlimited matches, tournaments, and normal free access.'}
            </p>
          </div>

          <button
            type="button"
            disabled={savingConfig || !features}
            onClick={toggleMasterSubscription}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
              features?.subscriptionEnabled ? 'bg-amber-500' : 'bg-slate-700'
            }`}
            aria-label="Toggle subscription system"
          >
            <span
              className={`pointer-events-none inline-block h-6 w-6 transform rounded-full bg-white shadow transition ${
                features?.subscriptionEnabled ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {/* Plan Quick Summary Cards (All 3 Defaults + Extra Plans, 1-Click ON/OFF) */}
        {plans.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-white/10">
            {plans.map((p) => (
              <div
                key={p.key}
                className={`rounded-xl border p-3 space-y-1.5 transition ${
                  p.enabled ? 'bg-white/10 border-emerald-400/40' : 'bg-white/5 border-white/10 opacity-80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-xs font-black text-white truncate">{p.name}</span>
                    {p.isDefault && (
                      <span className="rounded-full bg-emerald-500/25 border border-emerald-400/40 px-1.5 py-0.5 text-[9px] font-black text-emerald-200 uppercase shrink-0">
                        Default
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="rounded-full bg-amber-400/20 text-amber-200 px-2 py-0.5 text-[11px] font-black">
                      ₹{p.price}
                    </span>
                    <button
                      type="button"
                      disabled={savingConfig}
                      onClick={() => togglePlanEnabled(p.key)}
                      title={p.enabled ? `Turn OFF ${p.name}` : `Turn ON ${p.name}`}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-black transition cursor-pointer ${
                        p.enabled
                          ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                          : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
                      }`}
                    >
                      {p.enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
                <p className="text-[10.5px] text-slate-300">{p.description}</p>
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px] font-bold">
                  <span className={p.enabled ? 'text-emerald-300' : 'text-rose-300'}>
                    {p.enabled ? '● ON (Visible)' : '○ OFF (Hidden)'}
                  </span>
                  <span className="text-slate-400">
                    · {p.unlimitedMatches ? 'Unlimited' : `${p.monthlyMatchLimit ?? 5}`} matches/mo
                  </span>
                  <span className="text-slate-400">
                    · {p.unlimitedTournaments ? 'Unlimited' : `${p.monthlyTournamentLimit ?? 1}`} trn/mo
                  </span>
                  <span className={p.adFree ? 'text-sky-300' : 'text-slate-400'}>
                    · {p.adFree ? 'Ad-Free' : 'Ads'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Match Credit Packs Quick Toggles (₹5/match, ₹100 for 22 matches) */}
        {matchPacks.length > 0 && (
          <div className="pt-2 border-t border-white/10 space-y-2">
            <div className="text-[10.5px] font-black uppercase tracking-wider text-emerald-300">
              Pay-Per-Match Credit Packs (₹{features?.perMatchPrice ?? 5}/match after monthly free)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {matchPacks.map((pk) => (
                <div
                  key={pk.key}
                  className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 ${
                    pk.enabled ? 'bg-white/10 border-emerald-400/40' : 'bg-white/5 border-white/10 opacity-75'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white truncate">
                      {pk.name} · {pk.matches} {pk.matches === 1 ? 'Match' : 'Matches'}
                    </div>
                    <div className="text-[10px] text-slate-300 truncate">
                      {pk.originalPrice > pk.price ? `MRP ₹${pk.originalPrice} · ` : ''}{pk.badge || pk.description}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="rounded-full bg-emerald-400/20 text-emerald-200 px-2 py-0.5 text-[11px] font-black">
                      ₹{pk.price}
                    </span>
                    <button
                      type="button"
                      disabled={savingConfig}
                      onClick={() => togglePackEnabled(pk.key)}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-black transition cursor-pointer ${
                        pk.enabled ? 'bg-emerald-500 text-white hover:bg-emerald-600' : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {pk.enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tournament Credit Packs Quick Toggles (₹50 / 1 Trn, ₹500 / 12 Trn) */}
        {trnPacks.length > 0 && (
          <div className="pt-2 border-t border-white/10 space-y-2">
            <div className="text-[10.5px] font-black uppercase tracking-wider text-amber-300">
              Tournament Packs (Editable ₹20 / ₹50 / ₹500)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {trnPacks.map((pk) => (
                <div
                  key={pk.key}
                  className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 ${
                    pk.enabled ? 'bg-white/10 border-amber-400/40' : 'bg-white/5 border-white/10 opacity-75'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white truncate">
                      {pk.name} · {pk.tournaments} {pk.tournaments === 1 ? 'Tournament' : 'Tournaments'}
                    </div>
                    <div className="text-[10px] text-slate-300 truncate">
                      {pk.originalPrice > pk.price ? `MRP ₹${pk.originalPrice} · ` : ''}{pk.badge || pk.description}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="rounded-full bg-amber-400/20 text-amber-200 px-2 py-0.5 text-[11px] font-black">
                      ₹{pk.price}
                    </span>
                    <button
                      type="button"
                      disabled={savingConfig}
                      onClick={() => toggleTrnPackEnabled(pk.key)}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-black transition cursor-pointer ${
                        pk.enabled ? 'bg-emerald-500 text-white hover:bg-emerald-600' : 'bg-slate-700 text-slate-300'
                      }`}
                    >
                      {pk.enabled ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Section-level ON/OFF Switches (Super Admin) */}
        {features && (
          <div className="pt-2 border-t border-white/10 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2">
              <div className="text-[11px] text-slate-200">
                <strong className="text-white">Monthly Free Matches (Per User):</strong>{' '}
                <span className="text-emerald-300 font-black">
                  {features.monthlyFreeMatchLimit ?? plans.find((p) => p.key === 'free')?.monthlyMatchLimit ?? 5} / month
                </span>{' '}
                <span className="text-slate-400">(Resets 1st, no carryover)</span>
              </div>
              <div className="flex items-center gap-1 flex-wrap">
                {[0, 3, 4, 5, 10].map((cnt) => {
                  const cur = Number(features.monthlyFreeMatchLimit ?? plans.find((p) => p.key === 'free')?.monthlyMatchLimit ?? 5);
                  return (
                    <button
                      key={cnt}
                      type="button"
                      disabled={savingConfig}
                      onClick={async () => {
                        setSavingConfig(true);
                        setActionError('');
                        try {
                          const nextPlans = (features.subscriptionPlans || []).map((p) =>
                            !p.unlimitedMatches && (p.key === 'free' || p.key === 'ad_free')
                              ? { ...p, monthlyMatchLimit: cnt }
                              : p
                          );
                          const res = await api('/config/features', {
                            method: 'PUT',
                            body: { monthlyFreeMatchLimit: cnt, subscriptionPlans: nextPlans },
                          });
                          setFeatures(res.features);
                          invalidateCache(['/config/features/public', '/subscriptions/me', '/matches']);
                          notify(`Monthly free matches set to ${cnt} / month!`);
                        } catch (err) {
                          setActionError(err.message || 'Failed to update monthly free matches');
                        } finally {
                          setSavingConfig(false);
                        }
                      }}
                      className={`rounded-lg px-2 py-0.5 text-[11px] font-black transition cursor-pointer ${
                        cur === cnt
                          ? 'bg-emerald-500 text-white shadow-2xs'
                          : 'bg-white/10 text-slate-300 hover:bg-white/20'
                      }`}
                    >
                      {cnt}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                ['monthlyFreeMatchesEnabled', `Monthly Free (${features.monthlyFreeMatchLimit ?? plans.find((p) => p.key === 'free')?.monthlyMatchLimit ?? 5}/mo)`],
                ['welcomeFreeMatchesEnabled', `1st-Login Gift (${features.welcomeFreeMatchesCount ?? 5} Matches)`],
                ['monthlyPlansEnabled', `Monthly Plans (₹${plans.find((p) => p.key === 'tournament_pro')?.price ?? 49})`],
                ['matchCreditsEnabled', 'Match Packs (₹5/₹100)'],
                ['tournamentPacksEnabled', 'Tournament Packs (₹50/₹500)'],
                ['subscriptionOfferBannerEnabled', 'Offer Banner'],
              ].map(([flagKey, label]) => {
                const on = features[flagKey] !== false;
                return (
                  <button
                    key={flagKey}
                    type="button"
                    disabled={savingConfig}
                    onClick={() => quickToggleFeature(flagKey, label)}
                    className={`rounded-lg border px-2.5 py-1 text-[10.5px] font-bold transition cursor-pointer ${
                      on
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30'
                        : 'bg-white/5 border-white/15 text-slate-400 hover:bg-white/10'
                    }`}
                  >
                    {on ? '✓ ' : '✕ '}
                    {label}: {on ? 'ON' : 'OFF'}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Revenue & Subscriber Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="card p-3 border border-emerald-200 bg-emerald-50/50">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 flex items-center gap-1">
            <IndianRupee className="h-3 w-3" /> Total Amount
          </div>
          <div className="text-xl font-black text-emerald-900 mt-0.5">₹{summary.totalRevenue}</div>
          <div className="text-[10px] text-emerald-700">{summary.totalCount} records</div>
        </div>
        <div className="card p-3 border border-amber-200 bg-amber-50/50">
          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700 flex items-center gap-1">
            <Users className="h-3 w-3" /> Active Now
          </div>
          <div className="text-xl font-black text-amber-900 mt-0.5">{summary.activeCount}</div>
          <div className="text-[10px] text-amber-700">Live subscribers</div>
        </div>
        <div className="card p-3 border border-sky-200 bg-sky-50/50">
          <div className="text-[10px] font-bold uppercase tracking-wider text-sky-700">Match Packs</div>
          <div className="text-xl font-black text-sky-900 mt-0.5">{summary.creditPackCount || 0}</div>
          <div className="text-[10px] text-sky-700">₹5/match · ₹100 (22)</div>
        </div>
        <div className="card p-3 border border-purple-200 bg-purple-50/50">
          <div className="text-[10px] font-bold uppercase tracking-wider text-purple-700">Monthly Unlimited</div>
          <div className="text-xl font-black text-purple-900 mt-0.5">{summary.tournamentProCount}</div>
          <div className="text-[10px] text-purple-700">₹{plans.find((p) => p.key === 'tournament_pro')?.price ?? 59} tier</div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="card p-3 flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search team name, code, username or ref ID..."
            className="input pl-9 text-xs"
          />
        </div>
        <div className="w-40">
          <DropdownSelect
            value={planFilter}
            onChange={(v) => { setPlanFilter(v); setPage(1); }}
            options={[
              { value: '', label: 'All Plans' },
              ...plans.map((p) => ({ value: p.key, label: `${p.name} (₹${p.price})` })),
            ]}
            buttonClassName="text-xs font-semibold"
          />
        </div>
        <div className="w-36">
          <DropdownSelect
            value={statusFilter}
            onChange={(v) => { setStatusFilter(v); setPage(1); }}
            options={[
              { value: '', label: 'All Status' },
              { value: 'active', label: 'Active' },
              { value: 'expired', label: 'Expired' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
            buttonClassName="text-xs font-semibold"
          />
        </div>
      </div>

      {/* Subscribed Teams List */}
      <div className="card overflow-hidden border border-slate-200">
        {loading && !data ? (
          <div className="py-12 flex justify-center">
            <Spinner />
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            <Crown className="mx-auto mb-2 h-8 w-8 text-slate-300" />
            <p className="font-bold text-slate-700">No subscription records yet</p>
            <p className="mt-1">Teams who subscribe (or plans you assign) will appear here with full date, time, and amount.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openSubDetail(item)}
                className="w-full text-left px-4 py-3 hover:bg-slate-50 transition flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-black text-sm text-slate-900 truncate">
                      {item.teamName || item.userName || 'Team Account'}
                    </span>
                    {item.teamCode && (
                      <span className="font-mono text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                        {item.teamCode}
                      </span>
                    )}
                    <span className={`badge border text-[10px] font-bold ${PLAN_BADGES[item.planKey] || PLAN_BADGES.free}`}>
                      {item.planName}{item.purchaseType === 'credits' && item.creditsAdded ? ` (+${item.creditsAdded} Matches)` : ''}
                    </span>
                    <span className={`badge border text-[10px] font-bold capitalize ${STATUS_BADGES[item.status] || ''}`}>
                      {item.status}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                    <span>User: <strong className="text-slate-700">{item.userName}</strong> (@{item.username})</span>
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-slate-400" />
                      {fmtDate(item.subscribedAt)}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">{item.paymentRef}</span>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-base font-black text-emerald-700">₹{item.amount}</div>
                  <div className="text-[10px] text-slate-400">
                    {item.expiresAt ? `Exp: ${new Date(item.expiresAt).toLocaleDateString()}` : `${item.periodDays}d`}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}

      {/* MODAL 1: Edit 3 Plans & Rules */}
      <Modal open={editPlansOpen} onClose={() => setEditPlansOpen(false)} title="Edit Subscription Plans & Rules" wide>
        <form onSubmit={handleSavePlans} className="space-y-4 text-xs sm:text-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div>
                    <label className="label font-bold">Free Tournaments (Yearly Renewal)</label>
                    <DropdownSelect
                      value={String(freeLimitDraft)}
                      onChange={(v) => setFreeLimitDraft(Number(v))}
                      options={[
                        { value: '0', label: '0 (Paid Only · ₹50/pack required from 1st)' },
                        { value: '1', label: '1 Free Tournament / Year (Anniversary Reset)' },
                        { value: '2', label: '2 Free Tournaments / Year' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="label font-bold">Activation Mode</label>
                    <DropdownSelect
                      value={modeDraft}
                      onChange={setModeDraft}
                      options={[
                        {
                          value: 'razorpay',
                          label: features?.razorpayConfigured
                            ? `Razorpay Gateway (UPI / Cards · ${features.razorpayKeyMode === 'live' ? 'LIVE' : 'TEST'})`
                            : 'Razorpay Gateway (Add Keys in .env first)',
                        },
                        { value: 'mock', label: 'Instant Mock Test (Skip Payment)' },
                        { value: 'admin_only', label: 'Super Admin Assign Only' },
                      ]}
                    />
                  </div>
                  <div>
                    <label className="label font-bold">Default Per-Match Rate (₹)</label>
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={perMatchDraft}
                      onChange={(e) => setPerMatchDraft(Math.max(0, Number(e.target.value) || 0))}
                      className="input text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="label font-bold">Reward Cashback Coins (%)</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={50}
                        step="0.5"
                        value={rewardCoinPctDraft}
                        onChange={(e) => setRewardCoinPctDraft(Math.min(50, Math.max(0, Number(e.target.value) || 0)))}
                        className="input text-xs font-bold flex-1"
                      />
                      <label className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 shrink-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rewardCoinsEnabledDraft}
                          onChange={(e) => setRewardCoinsEnabledDraft(e.target.checked)}
                        />
                        <span>ON</span>
                      </label>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      5% = 0.05 Coin/₹1 (₹5 &rarr; 0.25 Coins · 1 Coin = ₹1)
                    </p>
                  </div>
                  <div>
                    <label className="label font-bold">1st-Login Welcome Bonus Matches</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        max={50}
                        value={welcomeCountDraft}
                        onChange={(e) => setWelcomeCountDraft(Math.max(0, Number(e.target.value) || 0))}
                        className="input text-xs font-bold flex-1"
                      />
                      <label className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 shrink-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={welcomeEnabledDraft}
                          onChange={(e) => setWelcomeEnabledDraft(e.target.checked)}
                        />
                        <span>ON</span>
                      </label>
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between mb-1">
                      <label className="label font-bold !mb-0">Offer Banner Text</label>
                      <label className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={offerBannerEnabledDraft}
                          onChange={(e) => setOfferBannerEnabledDraft(e.target.checked)}
                        />
                        <span>Show Banner</span>
                      </label>
                    </div>
                    <input
                      type="text"
                      value={offerBannerTextDraft}
                      onChange={(e) => setOfferBannerTextDraft(e.target.value)}
                      placeholder="e.g. 🎉 10% OFF on 10 Match Pack · 12 Tournaments ₹500!"
                      className="input text-xs"
                    />
                  </div>
                  <div className="sm:col-span-2 flex flex-wrap gap-4 pt-1 border-t border-slate-200 text-xs font-bold text-slate-700">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={monthlyFreeEnabledDraft} onChange={(e) => setMonthlyFreeEnabledDraft(e.target.checked)} />
                      <span>Monthly Free Quota ON</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={monthlyPlansEnabledDraft} onChange={(e) => setMonthlyPlansEnabledDraft(e.target.checked)} />
                      <span>Monthly Plans ON</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={matchCreditsEnabledDraft} onChange={(e) => setMatchCreditsEnabledDraft(e.target.checked)} />
                      <span>Match Credit Packs ON</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={trnPacksEnabledDraft} onChange={(e) => setTrnPacksEnabledDraft(e.target.checked)} />
                      <span>Tournament Packs ON</span>
                    </label>
                  </div>
                </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-slate-700">
              Subscription Plans ({planDrafts.length})
            </span>
            {planDrafts.length < 15 && (
              <button
                type="button"
                onClick={addExtraPlanDraft}
                className="btn btn-outline !py-1.5 !px-2.5 text-[11px] font-bold"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Extra Plan</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            {planDrafts.map((plan, idx) => {
              const isCore = plan.key === 'free' || plan.key === 'ad_free' || plan.key === 'tournament_pro';
              return (
              <div key={plan.key} className="rounded-xl border border-slate-200 p-3 space-y-2.5 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`badge border text-[11px] font-black ${PLAN_BADGES[plan.key] || 'bg-purple-100 text-purple-800 border-purple-200'}`}>
                      {plan.key === 'free'
                        ? '1. Free Tier'
                        : plan.key === 'ad_free'
                        ? '2. Ad-Free Tier'
                        : plan.key === 'tournament_pro'
                        ? '3. All Access Tier'
                        : `${idx + 1}. Extra Plan`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPlanDrafts((prev) =>
                          prev.map((p, i) => ({ ...p, isDefault: i === idx }))
                        );
                      }}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-black border transition cursor-pointer ${
                        plan.isDefault
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          : 'bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {plan.isDefault ? '★ Default Plan' : 'Set Default'}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(plan.adFree)}
                        onChange={(e) => {
                          const next = [...planDrafts];
                          next[idx] = { ...next[idx], adFree: e.target.checked };
                          setPlanDrafts(next);
                        }}
                        className="rounded border-slate-300"
                      />
                      <span>Ad-Free</span>
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={plan.allowTournaments !== false}
                        onChange={(e) => {
                          const next = [...planDrafts];
                          next[idx] = { ...next[idx], allowTournaments: e.target.checked };
                          setPlanDrafts(next);
                        }}
                        className="rounded border-slate-300"
                      />
                      <span>Tournaments</span>
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(plan.enabled)}
                        onChange={(e) => {
                          const next = [...planDrafts];
                          next[idx] = { ...next[idx], enabled: e.target.checked };
                          setPlanDrafts(next);
                        }}
                        className="rounded border-slate-300"
                      />
                      <span>ON / Enabled</span>
                    </label>
                    {!isCore && (
                      <button
                        type="button"
                        onClick={() => {
                          setPlanDrafts((prev) => prev.filter((_, i) => i !== idx));
                        }}
                        className="text-rose-600 hover:text-rose-700 p-1 rounded hover:bg-rose-50"
                        title="Remove extra plan"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Plan Name</label>
                    <input
                      type="text"
                      value={plan.name}
                      onChange={(e) => {
                        const next = [...planDrafts];
                        next[idx] = { ...next[idx], name: e.target.value };
                        setPlanDrafts(next);
                      }}
                      className="input !py-1.5 text-xs font-bold"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Amount (₹)</label>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      disabled={plan.key === 'free'}
                      value={plan.price}
                      onChange={(e) => {
                        const next = [...planDrafts];
                        next[idx] = { ...next[idx], price: Number(e.target.value) || 0 };
                        setPlanDrafts(next);
                      }}
                      className="input !py-1.5 text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Validity (Days)</label>
                    <input
                      type="number"
                      min={1}
                      max={3650}
                      value={plan.periodDays}
                      onChange={(e) => {
                        const next = [...planDrafts];
                        next[idx] = { ...next[idx], periodDays: Number(e.target.value) || 30 };
                        setPlanDrafts(next);
                      }}
                      className="input !py-1.5 text-xs font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-lg bg-slate-50 border border-slate-200/80 p-2">
                  <div>
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="text-[10px] font-bold text-slate-600">Monthly Matches Limit</label>
                      <label className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(plan.unlimitedMatches)}
                          onChange={(e) => {
                            const next = [...planDrafts];
                            next[idx] = { ...next[idx], unlimitedMatches: e.target.checked };
                            setPlanDrafts(next);
                          }}
                        />
                        <span>Unlimited</span>
                      </label>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      disabled={Boolean(plan.unlimitedMatches)}
                      value={plan.unlimitedMatches ? '' : (plan.monthlyMatchLimit ?? 5)}
                      placeholder={plan.unlimitedMatches ? 'Unlimited' : '5'}
                      onChange={(e) => {
                        const next = [...planDrafts];
                        next[idx] = { ...next[idx], monthlyMatchLimit: Math.max(0, Number(e.target.value) || 0) };
                        setPlanDrafts(next);
                      }}
                      className="input !py-1 text-xs font-bold"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-0.5">
                      <label className="text-[10px] font-bold text-slate-600">Monthly Tournaments Limit</label>
                      <label className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(plan.unlimitedTournaments)}
                          disabled={plan.allowTournaments === false}
                          onChange={(e) => {
                            const next = [...planDrafts];
                            next[idx] = { ...next[idx], unlimitedTournaments: e.target.checked };
                            setPlanDrafts(next);
                          }}
                        />
                        <span>Unlimited</span>
                      </label>
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      disabled={Boolean(plan.unlimitedTournaments) || plan.allowTournaments === false}
                      value={plan.allowTournaments === false ? 0 : plan.unlimitedTournaments ? '' : (plan.monthlyTournamentLimit ?? 1)}
                      placeholder={plan.unlimitedTournaments ? 'Unlimited' : '1'}
                      onChange={(e) => {
                        const next = [...planDrafts];
                        next[idx] = { ...next[idx], monthlyTournamentLimit: Math.max(0, Number(e.target.value) || 0) };
                        setPlanDrafts(next);
                      }}
                      className="input !py-1 text-xs font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Description</label>
                  <input
                    type="text"
                    value={plan.description}
                    onChange={(e) => {
                      const next = [...planDrafts];
                      next[idx] = { ...next[idx], description: e.target.value };
                      setPlanDrafts(next);
                    }}
                    className="input !py-1.5 text-xs"
                  />
                </div>
              </div>
              );
            })}
          </div>

          {/* Match Credit Packs Editor */}
          <div className="space-y-2.5 pt-2 border-t">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-emerald-800">
                Pay-Per-Match Credit Packs ({packDrafts.length})
              </span>
              {packDrafts.length < 10 && (
                <button
                  type="button"
                  onClick={() => {
                    const suffix = Date.now().toString(36).slice(-4);
                    setPackDrafts((prev) => [
                      ...prev,
                      {
                        key: `pack_${suffix}_${prev.length + 1}`,
                        name: 'Custom Match Pack',
                        matches: 10,
                        price: 45,
                        enabled: true,
                        isCustom: true,
                        badge: 'Value Pack',
                        description: '10 extra matches anytime',
                      },
                    ]);
                  }}
                  className="btn btn-outline !py-1 !px-2 text-[11px] font-bold"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Pack
                </button>
              )}
            </div>
            <div className="space-y-2">
              {packDrafts.map((pk, idx) => {
                const isCorePack = pk.key === 'pack_1' || pk.key === 'pack_22';
                return (
                  <div key={pk.key} className="rounded-xl border border-emerald-200 bg-emerald-50/30 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-emerald-900">{pk.name}</span>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(pk.enabled)}
                            onChange={(e) => {
                              const next = [...packDrafts];
                              next[idx] = { ...next[idx], enabled: e.target.checked };
                              setPackDrafts(next);
                            }}
                          />
                          <span>ON</span>
                        </label>
                        {!isCorePack && (
                          <button
                            type="button"
                            onClick={() => setPackDrafts((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-rose-600 p-1 rounded hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      <div className="col-span-2 sm:col-span-1">
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Pack Name</label>
                        <input
                          type="text"
                          value={pk.name}
                          onChange={(e) => {
                            const next = [...packDrafts];
                            next[idx] = { ...next[idx], name: e.target.value };
                            setPackDrafts(next);
                          }}
                          className="input !py-1 text-xs font-bold"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Matches</label>
                        <input
                          type="number"
                          min={1}
                          max={1000}
                          value={pk.matches}
                          onChange={(e) => {
                            const next = [...packDrafts];
                            next[idx] = { ...next[idx], matches: Math.max(1, Number(e.target.value) || 1) };
                            setPackDrafts(next);
                          }}
                          className="input !py-1 text-xs font-bold"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Offer Price (₹)</label>
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          value={pk.price}
                          onChange={(e) => {
                            const next = [...packDrafts];
                            next[idx] = { ...next[idx], price: Math.max(0, Number(e.target.value) || 0) };
                            setPackDrafts(next);
                          }}
                          className="input !py-1 text-xs font-bold"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Strike MRP (₹)</label>
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          value={pk.originalPrice ?? 0}
                          onChange={(e) => {
                            const next = [...packDrafts];
                            next[idx] = { ...next[idx], originalPrice: Math.max(0, Number(e.target.value) || 0) };
                            setPackDrafts(next);
                          }}
                          className="input !py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Offer Tag</label>
                        <input
                          type="text"
                          value={pk.badge || ''}
                          placeholder="10% OFF"
                          onChange={(e) => {
                            const next = [...packDrafts];
                            next[idx] = { ...next[idx], badge: e.target.value };
                            setPackDrafts(next);
                          }}
                          className="input !py-1 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tournament Credit Packs Editor */}
          <div className="space-y-2.5 pt-2 border-t">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-black text-amber-800">
                Tournament Credit Packs ({trnPackDrafts.length})
              </span>
              {trnPackDrafts.length < 10 && (
                <button
                  type="button"
                  onClick={() => {
                    const suffix = Date.now().toString(36).slice(-4);
                    setTrnPackDrafts((prev) => [
                      ...prev,
                      {
                        key: `trn_${suffix}_${prev.length + 1}`,
                        name: 'Custom Tournament Pack',
                        tournaments: 5,
                        price: 200,
                        originalPrice: 250,
                        enabled: true,
                        isCustom: true,
                        badge: '20% OFF',
                        description: '5 tournaments pack',
                      },
                    ]);
                  }}
                  className="btn btn-outline !py-1 !px-2 text-[11px] font-bold"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Pack
                </button>
              )}
            </div>
            <div className="space-y-2">
              {trnPackDrafts.map((pk, idx) => {
                const isCoreTrn = pk.key === 'trn_1' || pk.key === 'trn_12';
                return (
                  <div key={pk.key} className="rounded-xl border border-amber-200 bg-amber-50/30 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-amber-900">{pk.name}</span>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(pk.enabled)}
                            onChange={(e) => {
                              const next = [...trnPackDrafts];
                              next[idx] = { ...next[idx], enabled: e.target.checked };
                              setTrnPackDrafts(next);
                            }}
                          />
                          <span>ON</span>
                        </label>
                        {!isCoreTrn && (
                          <button
                            type="button"
                            onClick={() => setTrnPackDrafts((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-rose-600 p-1 rounded hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      <div className="col-span-2 sm:col-span-1">
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Pack Name</label>
                        <input
                          type="text"
                          value={pk.name}
                          onChange={(e) => {
                            const next = [...trnPackDrafts];
                            next[idx] = { ...next[idx], name: e.target.value };
                            setTrnPackDrafts(next);
                          }}
                          className="input !py-1 text-xs font-bold"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Tournaments</label>
                        <input
                          type="number"
                          min={1}
                          max={500}
                          value={pk.tournaments}
                          onChange={(e) => {
                            const next = [...trnPackDrafts];
                            next[idx] = { ...next[idx], tournaments: Math.max(1, Number(e.target.value) || 1) };
                            setTrnPackDrafts(next);
                          }}
                          className="input !py-1 text-xs font-bold"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Offer Price (₹)</label>
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          value={pk.price}
                          onChange={(e) => {
                            const next = [...trnPackDrafts];
                            next[idx] = { ...next[idx], price: Math.max(0, Number(e.target.value) || 0) };
                            setTrnPackDrafts(next);
                          }}
                          className="input !py-1 text-xs font-bold"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Strike MRP (₹)</label>
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          value={pk.originalPrice ?? 0}
                          onChange={(e) => {
                            const next = [...trnPackDrafts];
                            next[idx] = { ...next[idx], originalPrice: Math.max(0, Number(e.target.value) || 0) };
                            setTrnPackDrafts(next);
                          }}
                          className="input !py-1 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Offer Tag</label>
                        <input
                          type="text"
                          value={pk.badge || ''}
                          placeholder="17% OFF"
                          onChange={(e) => {
                            const next = [...trnPackDrafts];
                            next[idx] = { ...next[idx], badge: e.target.value };
                            setTrnPackDrafts(next);
                          }}
                          className="input !py-1 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t">
            <button type="button" onClick={() => setEditPlansOpen(false)} className="btn btn-outline text-xs">
              Cancel
            </button>
            <button type="submit" disabled={savingConfig} className="btn btn-green text-xs font-bold">
              {savingConfig ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>Save Plans</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 2: Super Admin Assign / Add Team Subscription */}
      <Modal open={assignOpen} onClose={() => setAssignOpen(false)} title="Assign Subscription or Credits">
        <form onSubmit={handleAssignSubmit} className="space-y-3.5 text-xs sm:text-sm">
          <div className="grid grid-cols-3 gap-1.5">
            {[
              ['plan', 'Monthly Plan'],
              ['credits', 'Match Credits'],
              ['trn_credits', 'Tournament Packs'],
            ].map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setAssignKind(val);
                  if (val === 'credits') {
                    const pk = matchPacks.find((p) => p.key === assignPackKey) || matchPacks[0];
                    setAssignCreditsCount(String(pk?.matches ?? 22));
                    setAssignAmount(String(pk?.price ?? 100));
                  } else if (val === 'trn_credits') {
                    const pk = trnPacks.find((p) => p.key === assignTrnPackKey) || trnPacks[0];
                    setAssignCreditsCount(String(pk?.tournaments ?? 1));
                    setAssignAmount(String(pk?.price ?? 50));
                  } else {
                    const pl = plans.find((p) => p.key === assignPlanKey) || plans[0];
                    setAssignAmount(String(pl?.price ?? 59));
                    setAssignDays(String(pl?.periodDays ?? 30));
                  }
                }}
                className={`py-2 px-2 rounded-xl border text-[11px] sm:text-xs font-black transition ${
                  assignKind === val ? 'bg-emerald-50 border-emerald-500 text-emerald-900' : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            {[
              ['team', 'Select by Team'],
              ['user', 'Select by User'],
            ].map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                onClick={() => setAssignTargetType(val)}
                className={`py-2 px-3 rounded-xl border text-xs font-bold transition ${
                  assignTargetType === val ? 'bg-amber-50 border-amber-400 text-amber-900' : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {assignTargetType === 'team' ? (
            <div>
              <label className="label font-bold">Registered Team *</label>
              <DropdownSelect
                value={assignTeamId}
                onChange={setAssignTeamId}
                placeholder="-- Choose Team --"
                options={[
                  { value: '', label: '-- Choose Team --' },
                  ...candidates.teams.map((t) => ({
                    value: t.teamId,
                    label: `${t.teamName} (${t.teamCode || t.username})`,
                  })),
                ]}
              />
            </div>
          ) : (
            <div>
              <label className="label font-bold">User Account *</label>
              <DropdownSelect
                value={assignUserId}
                onChange={setAssignUserId}
                placeholder="-- Choose User --"
                options={[
                  { value: '', label: '-- Choose User --' },
                  ...candidates.users.map((u) => ({
                    value: u.userId,
                    label: `${u.userName} (@${u.username})`,
                  })),
                ]}
              />
            </div>
          )}

          {assignKind === 'credits' ? (
            <>
              <div>
                <label className="label font-bold">Match Credit Pack *</label>
                <DropdownSelect
                  value={assignPackKey}
                  onChange={(val) => {
                    setAssignPackKey(val);
                    const pk = matchPacks.find((x) => x.key === val);
                    if (pk) {
                      setAssignCreditsCount(String(pk.matches));
                      setAssignAmount(String(pk.price));
                    }
                  }}
                  options={[
                    ...matchPacks.map((pk) => ({
                      value: pk.key,
                      label: `${pk.name} (${pk.matches} ${pk.matches === 1 ? 'Match' : 'Matches'} · ₹${pk.price})`,
                    })),
                    { value: 'custom', label: 'Custom Match Count' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label font-bold">Matches to Add *</label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={assignCreditsCount}
                    onChange={(e) => setAssignCreditsCount(e.target.value)}
                    className="input font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="label font-bold">Amount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={assignAmount}
                    onChange={(e) => setAssignAmount(e.target.value)}
                    className="input font-bold"
                  />
                </div>
              </div>
            </>
          ) : assignKind === 'trn_credits' ? (
            <>
              <div>
                <label className="label font-bold">Tournament Pack *</label>
                <DropdownSelect
                  value={assignTrnPackKey}
                  onChange={(val) => {
                    setAssignTrnPackKey(val);
                    const pk = trnPacks.find((x) => x.key === val);
                    if (pk) {
                      setAssignCreditsCount(String(pk.tournaments));
                      setAssignAmount(String(pk.price));
                    }
                  }}
                  options={[
                    ...trnPacks.map((pk) => ({
                      value: pk.key,
                      label: `${pk.name} (${pk.tournaments} Trn · ₹${pk.price})`,
                    })),
                    { value: 'custom', label: 'Custom Tournament Count' },
                  ]}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label font-bold">Tournaments to Add *</label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={assignCreditsCount}
                    onChange={(e) => setAssignCreditsCount(e.target.value)}
                    className="input font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="label font-bold">Amount (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={assignAmount}
                    onChange={(e) => setAssignAmount(e.target.value)}
                    className="input font-bold"
                  />
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="label font-bold">Subscription Plan *</label>
                <DropdownSelect
                  value={assignPlanKey}
                  onChange={(val) => {
                    setAssignPlanKey(val);
                    const p = plans.find((x) => x.key === val);
                    if (p) {
                      setAssignAmount(String(p.price));
                      setAssignDays(String(p.periodDays));
                    }
                  }}
                  options={plans.map((p) => ({
                    value: p.key,
                    label: `${p.name} (₹${p.price})${p.enabled ? '' : ' [OFF]'}`,
                  }))}
                />
              </div>

              {assignPlanKey !== 'free' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label font-bold">Amount (₹)</label>
                    <input
                      type="number"
                      min={0}
                      value={assignAmount}
                      onChange={(e) => setAssignAmount(e.target.value)}
                      className="input font-bold"
                    />
                  </div>
                  <div>
                    <label className="label font-bold">Validity (Days)</label>
                    <input
                      type="number"
                      min={1}
                      value={assignDays}
                      onChange={(e) => setAssignDays(e.target.value)}
                      className="input font-bold"
                    />
                  </div>
                </div>
              )}
            </>
          )}

          <div>
            <label className="label font-bold">Notes (Optional)</label>
            <input
              type="text"
              value={assignNotes}
              onChange={(e) => setAssignNotes(e.target.value)}
              placeholder="e.g. Paid directly / Cash / Tournament pass"
              className="input"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t">
            <button type="button" onClick={() => setAssignOpen(false)} className="btn btn-outline text-xs">
              Cancel
            </button>
            <button type="submit" disabled={assignBusy} className="btn btn-green text-xs font-bold">
              {assignBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              <span>Save Subscription</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* MODAL 3: Single Subscription Detail Modal */}
      <Modal open={!!detailSub} onClose={() => setDetailSub(null)} title="Subscription Details">
        {detailSub && (
          <div className="space-y-3.5 text-xs sm:text-sm">
            {detailLoading && (
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Loader2 className="h-3 w-3 animate-spin" /> Refreshing details...
              </div>
            )}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-base text-slate-900">{detailSub.teamName || detailSub.userName}</span>
                <span className="text-lg font-black text-emerald-700">₹{detailSub.amount}</span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`badge border text-[10px] font-bold ${PLAN_BADGES[detailSub.planKey] || ''}`}>
                  {detailSub.planName}
                </span>
                <span className={`badge border text-[10px] font-bold capitalize ${STATUS_BADGES[detailSub.status] || ''}`}>
                  {detailSub.status}
                </span>
                <span className="badge bg-slate-200/70 text-slate-700 text-[10px] font-semibold uppercase">
                  {detailSub.source}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs rounded-xl border border-slate-200 p-3 bg-white">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Team Code</div>
                <div className="font-mono font-bold text-slate-800">{detailSub.teamCode || '—'}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Reference ID</div>
                <div className="font-mono font-bold text-slate-800">{detailSub.paymentRef}</div>
              </div>
              {(detailSub.coinsEarned > 0 || detailSub.coinsUsed > 0) && (
                <div className="col-span-2 flex flex-wrap gap-3 pt-1 border-t border-slate-100">
                  {detailSub.coinsEarned > 0 && (
                    <span className="text-[11px] font-bold text-amber-700">
                      🪙 Earned: +{detailSub.coinsEarned} Coins
                    </span>
                  )}
                  {detailSub.coinsUsed > 0 && (
                    <span className="text-[11px] font-bold text-emerald-700">
                      🪙 Redeemed: -{detailSub.coinsUsed} Coins
                    </span>
                  )}
                </div>
              )}
              {detailSub.razorpayOrderId && (
                <div className="col-span-2">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Razorpay Order / Payment ID</div>
                  <div className="font-mono text-[11px] font-bold text-slate-700 break-all">
                    {detailSub.razorpayOrderId}{detailSub.razorpayPaymentId ? ` · ${detailSub.razorpayPaymentId}` : ''}
                  </div>
                </div>
              )}
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">User Account</div>
                <div className="font-bold text-slate-800">{detailSub.userName} (@{detailSub.username})</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Phone</div>
                <div className="font-bold text-slate-800">{detailSub.phone || 'Not set'}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Subscribed Date &amp; Time</div>
                <div className="font-semibold text-slate-800">{fmtDate(detailSub.subscribedAt)}</div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">Expires On</div>
                <div className="font-semibold text-slate-800">{detailSub.expiresAt ? fmtDate(detailSub.expiresAt) : '—'}</div>
              </div>
              {detailSub.notes && (
                <div className="col-span-2 pt-1 border-t border-slate-100">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Notes</div>
                  <div className="text-slate-700">{detailSub.notes}</div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2 justify-end pt-2 border-t">
              <button
                type="button"
                disabled={detailBusy}
                onClick={() => updateSubRecord({ extendDays: 30, status: 'active' }, 'Extended subscription by 30 days!')}
                className="btn btn-green text-xs font-bold"
              >
                <Clock className="h-3.5 w-3.5" /> +30 Days Extend
              </button>
              {detailSub.status !== 'cancelled' && (
                <button
                  type="button"
                  disabled={detailBusy}
                  onClick={() => updateSubRecord({ status: 'cancelled' }, 'Subscription cancelled')}
                  className="btn btn-outline text-xs font-bold text-rose-600 border-rose-200 hover:bg-rose-50"
                >
                  <XCircle className="h-3.5 w-3.5" /> Cancel Plan
                </button>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
