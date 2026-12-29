import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Shield,
  Trophy,
  Users,
  Activity,
  CheckCircle2,
  Plus,
  Copy,
  Check,
  Radio,
  ArrowRight,
  Share2,
  Medal,
  Zap,
  Clock,
  X,
  Pencil,
  Sparkles,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useMenuConfig } from '../context/MenuConfigContext.jsx';
import { useFetch } from '../useFetch.js';
import { flushAllLocalMatchFlows } from '../useBallQueue.js';
import { Empty, ErrorBox, StatusBadge, TeamLogo } from '../components/ui.jsx';
import { SubscriptionPlanCard } from '../components/SubscriptionPlanCard.jsx';
import { AcceptMatchXiModal } from '../components/AcceptMatchXiModal.jsx';
import { MatchScoreLine } from '../components/MatchScoreLine.jsx';

function ShimmerBar({ className = '' }) {
  return <div className={`animate-pulse rounded-md bg-slate-200/90 ${className}`} />;
}

// Progressive skeleton loader for Dashboard
function DashboardSkeleton({ isAdmin }) {
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setIsSlow(true), 2500);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* Page Title Skeleton */}
      <div className="flex items-center justify-between">
        <ShimmerBar className="h-6 w-28" />
      </div>

      {/* Auto-loading / Cold-start Status Banner */}
      {isSlow && (
        <div className="flex items-center justify-between p-2.5 sm:p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
            </span>
            <span className="font-semibold text-amber-200">Loading dashboard...</span>
          </div>
          <span className="text-[10px] text-amber-400 font-mono hidden sm:inline">Auto-retrying</span>
        </div>
      )}

      {/* Hero Banner Skeleton */}
      <section className="rounded-2xl border border-navy-800 bg-gradient-to-br from-navy-950 via-navy-900 to-navy-850 p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 sm:h-14 sm:w-14 shrink-0 rounded-xl bg-navy-800/80 animate-pulse border border-navy-700/60" />
            <div className="space-y-1.5">
              <div className="h-5 w-40 rounded-md bg-navy-800 animate-pulse" />
              <div className="h-3.5 w-48 rounded-md bg-navy-800/60 animate-pulse" />
            </div>
          </div>
          <div className="flex items-center gap-2 pt-2 sm:pt-0">
            <div className="h-8 w-24 rounded-lg bg-navy-800 animate-pulse" />
            <div className="h-8 w-24 rounded-lg bg-navy-800 animate-pulse" />
          </div>
        </div>
      </section>

      {/* Stats Counter Grid Skeleton */}
      <section className={`grid grid-cols-2 gap-2.5 sm:gap-3 ${isAdmin ? 'sm:grid-cols-3 md:grid-cols-5' : 'md:grid-cols-4'}`}>
        {Array.from({ length: isAdmin ? 5 : 4 }).map((_, i) => (
          <div key={i} className="card p-3 border border-slate-200/80 flex items-center gap-2.5 shadow-2xs">
            <div className="h-9 w-9 shrink-0 rounded-xl bg-slate-200 animate-pulse" />
            <div className="space-y-1 flex-1 min-w-0">
              <div className="h-5 w-12 rounded bg-slate-200 animate-pulse" />
              <div className="h-3 w-16 rounded bg-slate-200/70 animate-pulse" />
            </div>
          </div>
        ))}
      </section>

      {/* Two Columns Grid Skeleton */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <ShimmerBar className="h-4 w-32" />
          <div className="space-y-2">
            {[1, 2, 3].map((k) => (
              <div key={k} className="card p-3 border border-slate-200/80 space-y-2 shadow-2xs">
                <ShimmerBar className="h-4 w-40" />
                <ShimmerBar className="h-3 w-3/4" />
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <ShimmerBar className="h-4 w-32" />
          <div className="space-y-2">
            {[1, 2, 3].map((k) => (
              <div key={k} className="card p-3 border border-slate-200/80 flex items-center gap-2.5 shadow-2xs">
                <div className="h-9 w-9 rounded-xl bg-slate-200 animate-pulse shrink-0" />
                <div className="space-y-1 flex-1">
                  <ShimmerBar className="h-4 w-28" />
                  <ShimmerBar className="h-3 w-36" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const Stat = ({ icon: Icon, label, value, sub, tone, borderTone }) => (
  <div className={`card flex items-center gap-2.5 p-3 border ${borderTone || 'border-slate-200/80'} shadow-2xs hover:shadow-xs transition`}>
    <div className={`flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl ${tone}`}>
      <Icon className="h-4.5 w-4.5 sm:h-5 sm:w-5" aria-hidden />
    </div>
    <div className="min-w-0 flex-1">
      <div className="text-base sm:text-xl font-black text-slate-900 tracking-tight leading-tight">{value}</div>
      <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500 truncate">{label}</div>
      {sub && <div className="text-[9px] text-slate-400 truncate">{sub}</div>}
    </div>
  </div>
);

// User-specific Home View (Focuses on My Team, Live Match, Quick Guide & Non-Repeated Recent Matches)
function UserHomeView({ data, user, myTeam, t, isViewer, reload, features, updateUser }) {
  const [copied, setCopied] = useState(false);
  const [reqBusyId, setReqBusyId] = useState(null);
  const [reqErr, setReqErr] = useState('');
  const [acceptMatchModal, setAcceptMatchModal] = useState(null);
  const [guideStep, setGuideStep] = useState(0);
  const [recentMatchesOpen, setRecentMatchesOpen] = useState(true);

  const record = data.myTeamRecord || { played: 0, won: 0, lost: 0, tied: 0, winRate: 0, playerCount: 0 };
  const liveMatch = data.activeLiveMatch;
  const pendingMatchRequests = data.pendingMatchRequests || [];
  const tournamentsEnabled = features?.tournamentsEnabled !== false;
  const showGuide = Boolean(
    features?.helpGuideEnabled !== false &&
    user?.helpGuideEnabled &&
    !isViewer &&
    myTeam
  );

  const guideSteps = [
    {
      id: 'match',
      title: 'Start Match',
      desc: 'Click Start Match to pick an opponent (or Guest XI), set overs & toss, and start scoring.',
      to: '/matches/new',
      cta: 'Go to Start Match',
      badge: 'bg-emerald-600',
      border: 'border-emerald-400 bg-gradient-to-r from-emerald-50 to-white',
    },
    {
      id: 'team',
      title: 'Edit Team & Players',
      desc: 'Click your Team Name or Edit Team to rename your team, upload logo, or edit 11+ players.',
      to: `/teams/${myTeam?.id}`,
      cta: 'Go to My Team',
      badge: 'bg-sky-600',
      border: 'border-sky-400 bg-gradient-to-r from-sky-50 to-white',
    },
    {
      id: 'matches',
      title: 'Matches & Scorecards',
      desc: 'Tap any match in Recent Matches (or open Matches) to view live scores, stats & share on WhatsApp.',
      to: '/matches',
      cta: 'Go to Matches',
      badge: 'bg-amber-600',
      border: 'border-amber-400 bg-gradient-to-r from-amber-50 to-white',
    },
    ...(tournamentsEnabled
      ? [
          {
            id: 'tournaments',
            title: 'Tournaments',
            desc: 'Open Tournaments to create Knockout or League cups, or join with a tournament code.',
            to: '/tournaments',
            cta: 'Go to Tournaments',
            badge: 'bg-purple-600',
            border: 'border-purple-400 bg-gradient-to-r from-purple-50 to-white',
          },
        ]
      : []),
    {
      id: 'settings',
      title: 'Settings & Help',
      desc: 'Open Settings anytime to change Playing 11 mode, sound, password, or turn this Help Guide back ON.',
      to: '/settings',
      cta: 'Go to Settings',
      badge: 'bg-slate-800',
      border: 'border-slate-300 bg-gradient-to-r from-slate-50 to-white',
    },
  ];
  const safeStepIdx = Math.min(guideStep, guideSteps.length - 1);
  const currentGuide = guideSteps[safeStepIdx];

  // Avoid showing the active live match twice on Dashboard (Spotlight + Recent Matches)
  const recentMatches = liveMatch
    ? (data.recentMatches || []).filter((m) => m.id !== liveMatch.id)
    : (data.recentMatches || []);

  const dismissGuide = async () => {
    setGuideStep(0);
    if (user?.helpGuideEnabled) {
      updateUser?.({ ...user, helpGuideEnabled: false });
      try {
        const res = await api('/auth/preferences', {
          method: 'PUT',
          body: { helpGuideEnabled: false },
        });
        if (res?.user) updateUser?.(res.user);
      } catch {}
    }
  };

  const respondMatchRequest = async (matchId, status) => {
    setReqBusyId(matchId);
    setReqErr('');
    try {
      await api(`/matches/${matchId}/respond`, { method: 'POST', body: { status } });
      if (reload) reload();
    } catch (e) {
      setReqErr(e.message || 'Failed to respond to match request');
    } finally {
      setReqBusyId(null);
    }
  };

  const copyCode = (code) => {
    if (!code) return;
    navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const shareTeamCodeWhatsApp = (team) => {
    const tm = team || myTeam;
    if (!tm?.code) return;
    const text = encodeURIComponent(
      `🏏 Connect with *${tm.name}* on Cricket Score!\nTeam Code: *${tm.code}*\nUse this code to connect and play matches with us!`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const activeGuideId = showGuide ? currentGuide?.id : null;

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 🔔 Incoming Match Requests Banner */}
      {!isViewer && pendingMatchRequests.length > 0 && (
        <section className="rounded-2xl border-2 border-amber-300 bg-amber-50/95 p-3.5 sm:p-4 shadow-sm space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-950 font-black text-sm">
              <Clock className="h-4 w-4 text-amber-600 shrink-0 animate-pulse" />
              <span>Match Requests ({pendingMatchRequests.length})</span>
            </div>
            <Link to="/matches" className="text-xs font-bold text-amber-800 hover:underline">
              View All
            </Link>
          </div>
          {reqErr && <p className="text-xs font-semibold text-red-600">{reqErr}</p>}
          <div className="space-y-2">
            {pendingMatchRequests.map((m) => (
              <div key={m.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-amber-200 bg-white p-3 shadow-2xs">
                <Link to={`/matches/${m.id}`} className="flex items-center gap-3 min-w-0 flex-1">
                  <TeamLogo team={m.homeTeam} size={36} />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {m.homeTeam?.name} <span className="text-slate-400 font-normal">vs</span> {m.awayTeam?.name}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {m.format} · {m.overs} ov{m.venue ? ` · ${m.venue}` : ''}
                    </div>
                  </div>
                </Link>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={reqBusyId === m.id}
                    onClick={() => setAcceptMatchModal(m)}
                    className="btn btn-green flex-1 sm:flex-none text-xs !py-2 !px-3.5 font-bold rounded-xl"
                  >
                    <Check className="h-3.5 w-3.5" /> Accept
                  </button>
                  <button
                    type="button"
                    disabled={reqBusyId === m.id}
                    onClick={() => respondMatchRequest(m.id, 'declined')}
                    className="btn btn-outline flex-1 sm:flex-none text-xs !py-2 !px-3.5 text-red-600 border-red-200 hover:bg-red-50 font-bold rounded-xl"
                  >
                    <X className="h-3.5 w-3.5" /> Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 🛡️ Stadium Team Hero Card */}
      {myTeam ? (
        <section className="rounded-3xl bg-gradient-to-br from-slate-950 via-navy-900 to-emerald-950 p-4 sm:p-6 text-white shadow-lg border border-white/10 relative overflow-hidden space-y-4">
          <div className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full bg-emerald-500/20 blur-3xl" />
          <div className="pointer-events-none absolute -left-8 -bottom-10 h-32 w-32 rounded-full bg-sky-500/15 blur-2xl" />

          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <Link
              to={`/teams/${myTeam.id}`}
              onClick={() => { if (showGuide) dismissGuide(); }}
              className={`group flex items-center gap-3.5 min-w-0 flex-1 rounded-2xl transition ${
                activeGuideId === 'team'
                  ? 'ring-2 ring-sky-400 bg-sky-500/15 p-2 -m-2 shadow-lg shadow-sky-500/20'
                  : ''
              }`}
              title="Open your Team & Edit Squad"
            >
              <TeamLogo team={myTeam} size={56} className="rounded-2xl border-2 border-emerald-400/40 shadow-md shrink-0 group-hover:scale-105 transition" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-lg sm:text-2xl font-black tracking-tight text-white truncate leading-tight group-hover:text-emerald-300 transition">
                    {myTeam.name}
                  </h2>
                  {!isViewer && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10.5px] font-bold text-slate-200 group-hover:bg-emerald-500/25 group-hover:text-emerald-200 transition">
                      <Pencil className="h-3 w-3" /> Edit
                    </span>
                  )}
                </div>
                <div className="mt-1 flex items-center gap-2 flex-wrap text-xs text-slate-300">
                  {myTeam.location && <span className="truncate max-w-[180px]">📍 {myTeam.location}</span>}
                  {myTeam.ballType && (
                    <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10.5px] font-bold text-slate-200">
                      {myTeam.ballType}
                    </span>
                  )}
                  {!myTeam.location && !isViewer && (
                    <span className="text-xs text-sky-300 font-semibold">Tap to manage team &amp; players</span>
                  )}
                </div>
              </div>
            </Link>

            <div className="flex items-center gap-2 shrink-0">
              {!isViewer && !liveMatch && data.can?.createMatch && (
                <Link
                  to="/matches/new"
                  onClick={() => { if (showGuide) dismissGuide(); }}
                  className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 px-5 py-3 text-sm font-black text-white shadow-lg shadow-emerald-950/50 transition active:scale-95 ${
                    activeGuideId === 'match' ? 'ring-4 ring-emerald-300/80 animate-pulse' : ''
                  }`}
                >
                  <Zap className="h-4 w-4" />
                  <span>Start Match</span>
                </Link>
              )}

              {!isViewer && liveMatch && (
                <Link
                  to={`/matches/${liveMatch.id}`}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 px-4 py-2.5 text-xs sm:text-sm font-black text-white shadow-md transition"
                >
                  <Radio className="h-4 w-4 animate-pulse" />
                  <span>Resume Live Match</span>
                </Link>
              )}
            </div>
          </div>

          {/* 4-Column Scorecard Stats Strip */}
          <div className="relative grid grid-cols-4 gap-2 sm:gap-3 rounded-2xl bg-white/8 border border-white/12 p-2 sm:p-2.5 text-center backdrop-blur-xs">
            {[
              ['Matches', record.played || 0, 'text-white'],
              ['Won', record.won || 0, 'text-emerald-300'],
              ['Win %', `${record.winRate || 0}%`, 'text-amber-300'],
              ['Squad', record.playerCount || 11, 'text-sky-300'],
            ].map(([lbl, val, clr]) => (
              <div key={lbl} className="rounded-xl bg-white/6 py-2 px-1.5">
                <div className={`text-lg sm:text-2xl font-black leading-tight ${clr}`}>{val}</div>
                <div className="text-[10.5px] sm:text-xs font-bold text-slate-300 uppercase tracking-wide mt-0.5">{lbl}</div>
              </div>
            ))}
          </div>

          {/* Team Code Copy + WhatsApp Share */}
          {myTeam.code && (
            <div className="relative flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/8 border border-white/10 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-slate-300 font-semibold">Team Code:</span>
                <button
                  type="button"
                  onClick={() => copyCode(myTeam.code)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 font-mono font-black text-emerald-300 hover:text-white transition cursor-pointer"
                  title="Copy team code"
                >
                  <span>{myTeam.code}</span>
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-slate-300" />}
                </button>
              </div>
              <button
                type="button"
                onClick={() => shareTeamCodeWhatsApp(myTeam)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 px-3 py-1 text-xs font-bold text-emerald-200 transition cursor-pointer"
                title="Share Team Code on WhatsApp"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share Code</span>
              </button>
            </div>
          )}
        </section>
      ) : (
        <section className="rounded-3xl bg-gradient-to-br from-slate-950 via-navy-900 to-emerald-950 p-5 sm:p-6 text-white shadow-md border border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg sm:text-2xl font-black tracking-tight">Welcome, {user?.name}!</h2>
              <p className="text-xs sm:text-sm text-slate-300 mt-1">Create your team squad to start scoring live matches and tracking player stats.</p>
            </div>
            {data.can?.createTeam && (
              <Link to="/teams/new" className="btn btn-green bg-emerald-500 hover:bg-emerald-600 text-white py-2.5 px-5 font-black shadow-md inline-flex items-center gap-2 text-sm rounded-2xl shrink-0">
                <Plus className="h-4 w-4" /> Create Team
              </Link>
            )}
          </div>
        </section>
      )}

      {/* ✨ 4–5 Module Highlight Guide (Auto-turns OFF in Settings after viewing) */}
      {showGuide && currentGuide && (
        <section className={`rounded-2xl border-2 p-4 shadow-sm transition-all ${currentGuide.border}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-xs ${currentGuide.badge}`}>
                <Sparkles className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase text-white ${currentGuide.badge}`}>
                    {safeStepIdx + 1} / {guideSteps.length}
                  </span>
                  <h3 className="text-sm font-black text-slate-900">{currentGuide.title}</h3>
                </div>
                <p className="text-xs text-slate-700 mt-1 leading-relaxed">{currentGuide.desc}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissGuide}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 transition shrink-0"
              aria-label="Close guide"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200/70">
            <div className="flex items-center gap-1.5">
              {guideSteps.map((st, idx) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setGuideStep(idx)}
                  className={`h-6 min-w-6 px-2 rounded-full text-[11px] font-black transition ${
                    idx === safeStepIdx
                      ? `${st.badge} text-white shadow-2xs`
                      : 'bg-slate-200/80 text-slate-600 hover:bg-slate-300'
                  }`}
                >
                  {idx + 1}
                </button>
              ))}
              <Link
                to={currentGuide.to}
                onClick={dismissGuide}
                className={`ml-1 inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-black text-white transition ${currentGuide.badge}`}
              >
                <span>{currentGuide.cta}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="flex items-center gap-2">
              {safeStepIdx > 0 && (
                <button
                  type="button"
                  onClick={() => setGuideStep((s) => Math.max(0, s - 1))}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Prev
                </button>
              )}
              {safeStepIdx < guideSteps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setGuideStep((s) => Math.min(guideSteps.length - 1, s + 1))}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-bold text-white transition"
                >
                  <span>Next</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={dismissGuide}
                  className="inline-flex items-center gap-1 rounded-xl bg-slate-900 hover:bg-slate-800 px-3 py-1.5 text-xs font-bold text-white transition"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Done</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 🔴 Active Live Match Spotlight */}
      {liveMatch && (
        <Link
          to={`/matches/${liveMatch.id}`}
          className="block rounded-2xl border-2 border-amber-400 bg-gradient-to-r from-amber-50 via-white to-orange-50/50 p-3.5 sm:p-4 shadow-sm hover:shadow-md transition"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-black text-amber-950">
              <span className="h-2.5 w-2.5 rounded-full bg-red-600 animate-ping" />
              <span>LIVE MATCH · {liveMatch.name}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-xl bg-amber-500 px-3 py-1 text-xs font-black text-white shadow-2xs shrink-0">
              <span>Score Now</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
          <MatchScoreLine match={liveMatch} />
        </Link>
      )}

      {/* ⚡ Quick Action Cards Grid */}
      {myTeam && !isViewer && (
        <div className={`grid gap-3 ${tournamentsEnabled ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2'}`}>
          <Link
            to="/matches/new"
            onClick={() => { if (showGuide) dismissGuide(); }}
            className="card flex items-center justify-between gap-3 p-3.5 sm:p-4 border border-emerald-200 bg-gradient-to-br from-emerald-50/70 to-white hover:border-emerald-400 hover:shadow-md transition rounded-2xl"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                <Zap className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-black text-slate-900 truncate">New Match</div>
                <div className="text-xs text-slate-500 truncate">Start scoring live</div>
              </div>
            </div>
            <ChevronRight className="h-4.5 w-4.5 text-emerald-600 shrink-0" />
          </Link>

          <Link
            to={`/teams/${myTeam.id}`}
            onClick={() => { if (showGuide) dismissGuide(); }}
            className={`card flex items-center justify-between gap-3 p-3.5 sm:p-4 border hover:border-blue-400 hover:shadow-md transition rounded-2xl bg-gradient-to-br from-blue-50/50 to-white ${
              activeGuideId === 'team' ? 'border-sky-400 ring-2 ring-sky-400 shadow-sm' : 'border-blue-200/80'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
                <Shield className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <div className="text-sm font-black text-slate-900 truncate">My Squad &amp; Stats</div>
                <div className="text-xs text-slate-500 truncate">{record.playerCount || 11} players</div>
              </div>
            </div>
            <ChevronRight className="h-4.5 w-4.5 text-blue-600 shrink-0" />
          </Link>

          {tournamentsEnabled && (
            <Link
              to="/tournaments"
              onClick={() => { if (showGuide) dismissGuide(); }}
              className={`card flex items-center justify-between gap-3 p-3.5 sm:p-4 border hover:border-amber-400 hover:shadow-md transition rounded-2xl bg-gradient-to-br from-amber-50/60 to-white ${
                activeGuideId === 'tournaments' ? 'border-purple-400 ring-2 ring-purple-400 shadow-sm' : 'border-amber-200/80'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                  <Medal className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-black text-slate-900 truncate">Tournaments</div>
                  <div className="text-xs text-slate-500 truncate">Knockout &amp; Points cups</div>
                </div>
              </div>
              <ChevronRight className="h-4.5 w-4.5 text-amber-600 shrink-0" />
            </Link>
          )}
        </div>
      )}

      {/* 🏏 Recent Matches */}
      <section className={`space-y-2.5 rounded-2xl transition ${activeGuideId === 'matches' ? 'ring-2 ring-amber-400 bg-amber-50/40 p-2.5 -m-2.5' : ''}`}>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setRecentMatchesOpen((v) => !v)}
            className="flex items-center gap-2 text-sm sm:text-base font-black text-slate-900 cursor-pointer"
          >
            <Trophy className="h-4 w-4 text-emerald-600" />
            <span>Recent Matches</span>
            {recentMatches.length > 0 && (
              <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                {recentMatches.length}
              </span>
            )}
            {recentMatchesOpen ? (
              <ChevronUp className="h-4 w-4 text-slate-500" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500" />
            )}
          </button>
          <Link to="/matches" className="text-xs font-bold text-emerald-700 hover:text-emerald-900 flex items-center gap-1">
            View All <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {recentMatchesOpen && (
        recentMatches.length === 0 ? (
          liveMatch ? null : (
            <Empty
              icon={Trophy}
              title="No matches recorded yet"
              text="Start scoring a live match with your squad or opponent."
              action={
                !isViewer && !liveMatch && data.can?.createMatch ? (
                  <Link to="/matches/new" className="btn btn-green bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-xs">
                    <Plus className="h-4 w-4 mr-1" /> Start First Match
                  </Link>
                ) : null
              }
            />
          )
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recentMatches.map((m) => {
              const isLive = m.status === 'live';
              const isCompleted = m.status === 'completed';
              const isTournament = Boolean(m.tournament);
              const borderAccent = isTournament
                ? 'border-2 border-indigo-300 bg-gradient-to-br from-indigo-50/40 via-white to-amber-50/20 hover:border-indigo-400 shadow-xs'
                : isLive
                ? 'border-2 border-amber-400/90 bg-gradient-to-r from-amber-50/50 via-white to-white shadow-xs'
                : isCompleted
                ? 'border border-slate-200/90 bg-white hover:border-emerald-300'
                : 'border border-slate-200/90 bg-white hover:border-blue-300';

              return (
                <li key={m.id}>
                  <Link to={`/matches/${m.id}`} className={`card block p-3.5 sm:p-4 transition shadow-2xs hover:shadow-sm rounded-2xl ${borderAccent}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-extrabold text-slate-900 truncate">{m.name}</span>
                          {isTournament && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-indigo-600 text-white px-2 py-0.5 text-[10px] font-black uppercase">
                              🏆 {m.tournamentRound || 'Tournament'}
                            </span>
                          )}
                        </div>
                        {m.tournamentName && (
                          <div className="text-xs font-semibold text-indigo-800 truncate mt-0.5">{m.tournamentName}</div>
                        )}
                      </div>
                      <StatusBadge status={m.status} />
                    </div>
                    <MatchScoreLine match={m} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )
        )}
      </section>

      <AcceptMatchXiModal
        open={Boolean(acceptMatchModal)}
        match={acceptMatchModal}
        onClose={() => setAcceptMatchModal(null)}
        onAccepted={() => {
          setAcceptMatchModal(null);
          reload?.();
        }}
      />
    </div>
  );
}

// Full Admin Dashboard View (For Super Admin and Admin)
function AdminDashboardView({ data, user, t, myTeam }) {
  const totals = data.totals;
  const userInit = (user?.name || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const adminLiveMatch = data.activeLiveMatch || (data.recentMatches || []).find((m) => m.status === 'live');

  return (
    <div className="space-y-3.5 sm:space-y-4">
      {/* Hero Welcome Banner */}
      <section className="rounded-2xl bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 p-3.5 sm:p-5 text-white shadow-md border border-navy-700/60 relative overflow-hidden">
        <div className="pointer-events-none absolute -right-6 -bottom-6 h-28 w-28 rounded-full bg-pitch-500/10 blur-2xl" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-pitch-500 to-pitch-700 text-navy-950 font-black text-base shadow-sm border border-pitch-400/30">
              {userInit}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-xl font-black tracking-tight text-white">{t('dashboard.welcome', { name: user.name })}</h2>
                <span className="badge bg-pitch-500/20 text-pitch-300 text-[9.5px] font-bold uppercase tracking-wider py-0.2 px-1.5 border border-pitch-500/30 rounded">
                  {t(`roles.${user?.role}`) || 'Admin'}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                {t('dashboard.subtitleAdmin')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/10">
            {data.can?.createTeam && (
              <Link to="/teams/new" className="inline-flex items-center gap-1.5 rounded-xl border border-slate-500/60 bg-white/8 hover:bg-white/15 px-3 py-1.5 text-xs font-bold text-slate-200 transition shadow-xs">
                <Plus className="h-3.5 w-3.5" /> {t('dashboard.createTeam')}
              </Link>
            )}
            {data.can?.createMatch && (
              <>
                {adminLiveMatch && (
                  <Link
                    to={`/matches/${adminLiveMatch.id}`}
                    className="relative inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:to-orange-500 px-3.5 py-1.5 text-xs font-black text-white shadow-md shadow-amber-900/30 transition-all hover:scale-105 active:scale-95"
                  >
                    <Radio className="h-3.5 w-3.5 animate-pulse text-amber-100" />
                    <span>Update Match</span>
                  </Link>
                )}
                {(!adminLiveMatch || user?.role === 'superadmin') && (
                  <Link
                    to="/matches/new"
                    className="relative inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 px-4 py-1.5 text-xs font-black text-white shadow-md shadow-emerald-900/40 transition-all hover:scale-105 active:scale-95"
                  >
                    <Zap className="h-3.5 w-3.5" /> {t('dashboard.createMatch')}
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {/* System Stats Counter Grid */}
      <section className="grid grid-cols-2 gap-2 sm:gap-2.5 sm:grid-cols-3 md:grid-cols-5" aria-label="Totals">
        <Stat icon={Shield} label={t('stats.totalTeams')} value={totals.teams} tone="bg-blue-100 text-blue-700" borderTone="border-blue-200/60" />
        <Stat icon={Users} label={t('stats.totalPlayers')} value={totals.players} tone="bg-purple-100 text-purple-700" borderTone="border-purple-200/60" />
        <Stat icon={Trophy} label={t('stats.totalMatches')} value={totals.matches} tone="bg-amber-100 text-amber-700" borderTone="border-amber-200/60" />
        <Stat icon={Activity} label={t('stats.liveMatches')} value={totals.live} tone="bg-red-100 text-red-700" borderTone="border-red-200/60" />
        <Stat icon={CheckCircle2} label={t('stats.completed')} value={totals.completed} tone="bg-emerald-100 text-emerald-700" borderTone="border-emerald-200/60" />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Recent Matches */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs sm:text-sm font-extrabold text-slate-900">{t('dashboard.recentMatches')}</h2>
            <Link to="/matches" className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-0.5">
              {t('dashboard.viewAll')} <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {data.recentMatches.length === 0 ? (
            <Empty icon={Trophy} title={t('dashboard.noMatches')} text={t('dashboard.noMatchesText')} />
          ) : (
            <ul className="space-y-2">
              {data.recentMatches.map((m) => {
                const isTournament = Boolean(m.tournament);
                const borderAccent = isTournament
                  ? 'border-2 border-indigo-300 bg-gradient-to-br from-indigo-50/40 via-white to-amber-50/20 hover:border-indigo-400'
                  : m.status === 'live'
                  ? 'border-2 border-amber-400 bg-gradient-to-r from-amber-50/40 to-white'
                  : m.status === 'completed'
                  ? 'border border-slate-200/90 bg-white hover:border-emerald-300'
                  : 'border border-slate-200/90 bg-white hover:border-blue-300';
                return (
                  <li key={m.id}>
                    <Link to={`/matches/${m.id}`} className={`card block p-3 transition shadow-2xs hover:shadow-xs rounded-xl ${borderAccent}`}>
                      {isTournament && (
                        <div className="mb-1 flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1 rounded-md bg-indigo-600 text-white px-2 py-0.5 text-[10px] font-black uppercase">
                            🏆 Tournament
                          </span>
                          {m.tournamentName && <span className="text-[11px] font-bold text-indigo-900 truncate max-w-[160px]">{m.tournamentName}</span>}
                          {m.tournamentRound && <span className="rounded bg-indigo-100 text-indigo-800 px-1.5 py-0.2 text-[10px] font-bold">{m.tournamentRound}</span>}
                        </div>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">{m.name}</span>
                        <StatusBadge status={m.status} />
                      </div>
                      <MatchScoreLine match={m} />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Recent Teams */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs sm:text-sm font-extrabold text-slate-900">{t('dashboard.recentTeams')}</h2>
            <div className="flex items-center gap-2">
              <Link to="/teams" className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-0.5">
                {t('dashboard.viewAll')} <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
          {(data.recentTeams || []).length === 0 ? (
            <Empty
              icon={Shield}
              title={t('dashboard.noTeams')}
              text={t('dashboard.noTeamsText')}
              action={data.can?.createTeam ? <Link to="/teams/new" className="btn btn-green text-xs font-bold">{t('dashboard.createTeam')}</Link> : null}
            />
          ) : (
            <ul className="space-y-2">
              {data.recentTeams.map((tm) => (
                <li key={tm.id}>
                  <Link to={`/teams/${tm.id}`} className="card flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200/90 hover:border-slate-300 transition">
                    <TeamLogo team={tm} size={36} />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                        <span className="truncate">{tm.name}</span>
                        {myTeam && tm.id === myTeam.id && (
                          <span className="badge bg-green-100 text-green-700 text-[9px] font-bold py-0.2 px-1 rounded">{t('teams.yourTeam')}</span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        {tm.playerCount} {t('teams.players')}
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user, updateUser } = useAuth();
  const { features } = useMenuConfig() ?? {};
  const { t } = useTranslation();
  const { data, error, loading, reload } = useFetch('/stats', { poll: 15000 });

  useEffect(() => {
    flushAllLocalMatchFlows().then((r) => {
      if (r?.ok) reload?.();
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const isAdmin = user?.role === 'superadmin' || user?.role === 'admin';
  const isViewer = user?.role === 'viewer';

  // Role-based page title
  const pageTitle = isAdmin ? t('nav.overview') : t('nav.home');
  document.title = `${pageTitle} · Cricket Score`;

  // Show individual section skeletons while loading data initially
  if (loading && !data) {
    return <DashboardSkeleton isAdmin={isAdmin} />;
  }

  if (error && !data) {
    return <ErrorBox message={error} onRetry={reload} />;
  }

  const myTeam = data?.myTeam || data?.mine?.myTeam;

  return (
    <div className="space-y-3">
      {isAdmin ? (
        <AdminDashboardView data={data} user={user} t={t} myTeam={myTeam} />
      ) : (
        <>
          <UserHomeView data={data} user={user} myTeam={myTeam} t={t} isViewer={isViewer} reload={reload} features={features} updateUser={updateUser} />
          <SubscriptionPlanCard features={features} user={user} compact />
        </>
      )}
    </div>
  );
}
