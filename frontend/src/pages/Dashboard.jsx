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
import { formatTeamPlaceLabel, getGoogleMapsLink, hasTeamLocation } from '../utils/maps.js';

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

// Template 1: Super-Admin-style Classic Home layout for team users
function ClassicUserHomeTemplate({
  data,
  user,
  t,
  myTeam,
  isViewer,
  record,
  liveMatch,
  allRecentMatches,
  tournamentsEnabled,
  copied,
  copyCode,
  shareTeamCodeWhatsApp,
  showGuide,
  currentGuide,
  safeStepIdx,
  guideSteps,
  activeGuideId,
  setGuideStep,
  dismissGuide,
}) {
  const userInit = (user?.name || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const classicMatches = allRecentMatches.slice(0, 4);

  const quickLinks = [
    ...(myTeam && !isViewer
      ? [
          {
            to: `/teams/${myTeam.id}`,
            icon: Shield,
            tone: 'bg-blue-100 text-blue-700',
            title: t('dashboard.mySquadXi'),
            sub: t('dashboard.playersStatsLogo', { count: record.playerCount || 11 }),
            guideId: 'team',
          },
          {
            to: '/matches/new',
            icon: Zap,
            tone: 'bg-emerald-100 text-emerald-700',
            title: t('dashboard.startMatch'),
            sub: t('dashboard.pickOpponentScoreLive'),
            guideId: 'match',
          },
        ]
      : []),
    {
      to: '/matches',
      icon: Trophy,
      tone: 'bg-amber-100 text-amber-700',
      title: t('dashboard.allMatchesCards'),
      sub: t('dashboard.playedLiveCompleted', { count: record.played || 0 }),
      guideId: 'matches',
    },
    ...(tournamentsEnabled
      ? [
          {
            to: '/tournaments',
            icon: Medal,
            tone: 'bg-purple-100 text-purple-700',
            title: t('dashboard.tournamentsCups'),
            sub: t('dashboard.knockoutLeagueBrackets'),
            guideId: 'tournaments',
          },
        ]
      : []),
    {
      to: '/settings',
      icon: Clock,
      tone: 'bg-slate-100 text-slate-700',
      title: t('dashboard.settingsPrefs'),
      sub: t('dashboard.playingXiSoundHelp'),
      guideId: 'settings',
    },
  ];

  return (
    <div className="space-y-3.5 sm:space-y-4">
      {/* Classic Navy Hero Banner (Matches Super Admin Overview style) */}
      <section className="rounded-2xl bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 p-3.5 sm:p-5 text-white shadow-md border border-navy-700/60 relative overflow-hidden">
        <div className="pointer-events-none absolute -right-6 -bottom-6 h-28 w-28 rounded-full bg-pitch-500/10 blur-2xl" />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {myTeam ? (
              <Link
                to={`/teams/${myTeam.id}`}
                onClick={() => { if (showGuide) dismissGuide(); }}
                className="shrink-0"
                title="Open your Team & Edit Squad"
              >
                <TeamLogo team={myTeam} size={46} className="rounded-xl border border-pitch-400/40 shadow-sm" />
              </Link>
            ) : (
              <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-pitch-500 to-pitch-700 text-navy-950 font-black text-base shadow-sm border border-pitch-400/30">
                {userInit}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-xl font-black tracking-tight text-white truncate">
                  {myTeam ? myTeam.name : t('dashboard.welcomeUser', { name: user?.name })}
                </h2>
                {myTeam?.code && (
                  <button
                    type="button"
                    onClick={() => copyCode(myTeam.code)}
                    className="inline-flex items-center gap-1 rounded bg-pitch-500/20 hover:bg-pitch-500/30 text-pitch-300 text-[10px] font-mono font-bold py-0.5 px-2 border border-pitch-500/30 transition cursor-pointer"
                    title="Copy Team Code"
                  >
                    <span>{myTeam.code}</span>
                    {copied ? <Check className="h-3 w-3 text-emerald-300" /> : <Copy className="h-3 w-3" />}
                  </button>
                )}
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5 truncate">
                {myTeam
                  ? `${myTeam.location ? `📍 ${myTeam.location} · ` : ''}${t('dashboard.squadPlayersCount', { count: record.playerCount || 11 })} · ${t('dashboard.classicOverview')}`
                  : t('dashboard.createTeamSubtitle')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/10 shrink-0">
            {myTeam?.code && (
              <button
                type="button"
                onClick={() => shareTeamCodeWhatsApp(myTeam)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-500/60 bg-white/8 hover:bg-white/15 px-3 py-1.5 text-xs font-bold text-slate-200 transition shadow-xs cursor-pointer"
                title="Share Team Code on WhatsApp"
              >
                <Share2 className="h-3.5 w-3.5" /> {t('dashboard.shareCode')}
              </button>
            )}
            {myTeam && !isViewer && (
              <Link
                to={`/teams/${myTeam.id}`}
                onClick={() => { if (showGuide) dismissGuide(); }}
                className={`inline-flex items-center gap-1.5 rounded-xl border border-slate-500/60 bg-white/8 hover:bg-white/15 px-3 py-1.5 text-xs font-bold text-slate-200 transition shadow-xs ${
                  activeGuideId === 'team' ? 'ring-2 ring-sky-400' : ''
                }`}
              >
                <Pencil className="h-3.5 w-3.5" /> {t('dashboard.editTeam')}
              </Link>
            )}
            {!myTeam && data.can?.createTeam && (
              <Link
                to="/teams/new"
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 px-3.5 py-1.5 text-xs font-black text-white shadow-sm"
              >
                <Plus className="h-3.5 w-3.5" /> {t('dashboard.createTeam')}
              </Link>
            )}
            {!isViewer && liveMatch && (
              <Link
                to={`/matches/${liveMatch.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:to-orange-500 px-3.5 py-1.5 text-xs font-black text-white shadow-md transition"
              >
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                <span>{t('dashboard.updateMatch')}</span>
              </Link>
            )}
            {!isViewer && !liveMatch && data.can?.createMatch && (
              <Link
                to="/matches/new"
                onClick={() => { if (showGuide) dismissGuide(); }}
                className={`inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 px-4 py-1.5 text-xs font-black text-white shadow-md transition ${
                  activeGuideId === 'match' ? 'ring-2 ring-emerald-300 animate-pulse' : ''
                }`}
              >
                <Zap className="h-3.5 w-3.5" /> {t('dashboard.startMatch')}
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Help Guide Card (Shared behavior across templates) */}
      {showGuide && currentGuide && (
        <section className={`rounded-2xl border-2 p-3 shadow-sm transition-all ${currentGuide.border}`}>
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-xs ${currentGuide.badge}`}>
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase text-white ${currentGuide.badge}`}>
                    {safeStepIdx + 1} / {guideSteps.length}
                  </span>
                  <h3 className="text-xs sm:text-sm font-black text-slate-900">{currentGuide.title}</h3>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-700 mt-0.5">{currentGuide.desc}</p>
              </div>
            </div>
            <button type="button" onClick={dismissGuide} className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700" title="Close">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
            <Link to={currentGuide.to} onClick={dismissGuide} className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs ${currentGuide.badge}`}>
              <span>{currentGuide.cta}</span>
              <ArrowRight className="h-3 w-3" />
            </Link>
            <div className="flex items-center gap-1.5">
              {safeStepIdx < guideSteps.length - 1 ? (
                <button type="button" onClick={() => setGuideStep((s) => s + 1)} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-white transition">
                  <span>{t('dashboard.next')}</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              ) : (
                <button type="button" onClick={dismissGuide} className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-white transition">
                  <Check className="h-3 w-3" />
                  <span>{t('dashboard.done')}</span>
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Active Live Match Spotlight */}
      {liveMatch && (
        <Link
          to={`/matches/${liveMatch.id}`}
          className="block rounded-2xl border-2 border-amber-400 bg-gradient-to-r from-amber-50 via-white to-orange-50/50 p-3 shadow-xs hover:shadow-sm transition"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-amber-950">
              <span className="h-2 w-2 rounded-full bg-red-600 animate-ping" />
              <span>{t('dashboard.liveNow')} · {liveMatch.name}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-black text-white shadow-2xs shrink-0">
              <span>{t('dashboard.score')}</span>
              <ArrowRight className="h-3 w-3" />
            </span>
          </div>
          <MatchScoreLine match={liveMatch} />
        </Link>
      )}

      {/* 4 Crisp White Stat Cards Row (Classic AdminDashboardView style) */}
      <section className="grid grid-cols-2 gap-2 sm:gap-2.5 sm:grid-cols-4" aria-label="Team Stats">
        <Stat icon={Trophy} label={t('dashboard.matchesPlayed')} value={record.played || 0} tone="bg-blue-100 text-blue-700" borderTone="border-blue-200/60" />
        <Stat icon={CheckCircle2} label={t('dashboard.matchesWon')} value={record.won || 0} tone="bg-emerald-100 text-emerald-700" borderTone="border-emerald-200/60" />
        <Stat icon={Activity} label={t('dashboard.winRate')} value={`${record.winRate || 0}%`} tone="bg-amber-100 text-amber-700" borderTone="border-amber-200/60" />
        <Stat icon={Users} label={t('dashboard.squadSize')} value={record.playerCount || 11} tone="bg-purple-100 text-purple-700" borderTone="border-purple-200/60" />
      </section>

      {/* 2-Column Recent Matches & Quick Team Hub (Matches AdminDashboardView 2-col layout) */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={`space-y-2 rounded-2xl transition ${activeGuideId === 'matches' ? 'ring-2 ring-amber-400 bg-amber-50/40 p-2 -m-2' : ''}`}>
          <div className="flex items-center justify-between">
            <h2 className="text-xs sm:text-sm font-extrabold text-slate-900">{t('dashboard.recentMatches')}</h2>
            <Link to="/matches" className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-0.5">
              {t('dashboard.viewAll')} <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {classicMatches.length === 0 ? (
            <Empty
              icon={Trophy}
              title={t('dashboard.noMatchesRecorded')}
              text={t('dashboard.startFirstMatchText')}
              action={
                !isViewer && !liveMatch && data.can?.createMatch ? (
                  <Link to="/matches/new" className="btn btn-green text-xs font-bold">
                    <Plus className="h-3.5 w-3.5" /> {t('dashboard.startFirstMatch')}
                  </Link>
                ) : null
              }
            />
          ) : (
            <ul className="space-y-2">
              {classicMatches.map((m) => {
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

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs sm:text-sm font-extrabold text-slate-900">{t('dashboard.teamQuickActions')}</h2>
            {myTeam && (
              <Link to={`/teams/${myTeam.id}`} className="text-[11px] font-bold text-blue-600 hover:underline flex items-center gap-0.5">
                {t('dashboard.openSquad')} <ArrowRight className="h-3 w-3" />
              </Link>
            )}
          </div>
          <ul className="space-y-2">
            {quickLinks.map((item) => {
              const IconComp = item.icon;
              return (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    onClick={() => { if (showGuide) dismissGuide(); }}
                    className={`card flex items-center gap-2.5 p-2.5 rounded-xl border transition ${
                      activeGuideId === item.guideId
                        ? 'border-sky-400 ring-2 ring-sky-400/50 bg-sky-50/30'
                        : 'border-slate-200/90 hover:border-slate-300'
                    }`}
                  >
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${item.tone}`}>
                      <IconComp className="h-4.5 w-4.5" aria-hidden />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs sm:text-sm font-semibold text-slate-900 truncate">{item.title}</div>
                      <div className="text-[10px] text-slate-500 truncate">{item.sub}</div>
                    </div>
                    <ChevronRight className="h-4 w-4 text-slate-400 shrink-0" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}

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
  const homeTemplate = features?.homePageTemplate === 'template1' ? 'template1' : 'template2';
  const showGuide = Boolean(
    features?.helpGuideEnabled !== false &&
    user?.helpGuideEnabled &&
    !isViewer &&
    myTeam
  );

  const guideSteps = [
    {
      id: 'match',
      title: t('dashboard.guideStartMatchTitle'),
      desc: t('dashboard.guideStartMatchDesc'),
      to: '/matches/new',
      cta: t('dashboard.guideStartMatchCta'),
      badge: 'bg-emerald-600',
      border: 'border-emerald-400 bg-gradient-to-r from-emerald-50 to-white',
    },
    {
      id: 'team',
      title: t('dashboard.guideEditTeamTitle'),
      desc: t('dashboard.guideEditTeamDesc'),
      to: `/teams/${myTeam?.id}`,
      cta: t('dashboard.guideEditTeamCta'),
      badge: 'bg-sky-600',
      border: 'border-sky-400 bg-gradient-to-r from-sky-50 to-white',
    },
    {
      id: 'matches',
      title: t('dashboard.guideMatchesTitle'),
      desc: t('dashboard.guideMatchesDesc'),
      to: '/matches',
      cta: t('dashboard.guideMatchesCta'),
      badge: 'bg-amber-600',
      border: 'border-amber-400 bg-gradient-to-r from-amber-50 to-white',
    },
    ...(tournamentsEnabled
      ? [
          {
            id: 'tournaments',
            title: t('dashboard.guideTournamentsTitle'),
            desc: t('dashboard.guideTournamentsDesc'),
            to: '/tournaments',
            cta: t('dashboard.guideTournamentsCta'),
            badge: 'bg-purple-600',
            border: 'border-purple-400 bg-gradient-to-r from-purple-50 to-white',
          },
        ]
      : []),
    {
      id: 'settings',
      title: t('dashboard.guideSettingsTitle'),
      desc: t('dashboard.guideSettingsDesc'),
      to: '/settings',
      cta: t('dashboard.guideSettingsCta'),
      badge: 'bg-slate-800',
      border: 'border-slate-300 bg-gradient-to-r from-slate-50 to-white',
    },
  ];
  const safeStepIdx = Math.min(guideStep, guideSteps.length - 1);
  const currentGuide = guideSteps[safeStepIdx];

  // Avoid showing the active live match twice on Dashboard (Spotlight + Recent Matches) and cap Home list to 2 latest matches
  const allRecentMatches = liveMatch
    ? (data.recentMatches || []).filter((m) => m.id !== liveMatch.id)
    : (data.recentMatches || []);
  const recentMatches = allRecentMatches.slice(0, 2);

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
    const place = formatTeamPlaceLabel(tm);
    const mapsUrl = hasTeamLocation(tm) ? getGoogleMapsLink(tm) : '';
    let msg = `🏏 Connect with *${tm.name}* on Cricket Score!\nTeam Code: *${tm.code}*`;
    if (place) msg += `\n📍 Ground / Area: ${place}`;
    if (mapsUrl) msg += `\n🗺️ Map: ${mapsUrl}`;
    msg += `\nUse this code to connect and play matches with us!`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const activeGuideId = showGuide ? currentGuide?.id : null;

  return (
    <div className="space-y-3">
      {/* 🔔 Incoming Match Requests Banner */}
      {!isViewer && pendingMatchRequests.length > 0 && (
        <section className="rounded-2xl border-2 border-amber-300 bg-amber-50/95 p-3 shadow-xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-950 font-black text-xs sm:text-sm">
              <Clock className="h-4 w-4 text-amber-600 shrink-0 animate-pulse" />
              <span>Match Requests ({pendingMatchRequests.length})</span>
            </div>
            <Link to="/matches" className="text-xs font-bold text-amber-800 hover:underline">
              View All
            </Link>
          </div>
          {reqErr && <p className="text-xs font-semibold text-red-600">{reqErr}</p>}
          <div className="space-y-1.5">
            {pendingMatchRequests.slice(0, 2).map((m) => (
              <div key={m.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white p-2.5 shadow-2xs">
                <Link to={`/matches/${m.id}`} className="flex items-center gap-2.5 min-w-0 flex-1">
                  <TeamLogo team={m.homeTeam} size={32} />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {m.homeTeam?.name} <span className="text-slate-400 font-normal">vs</span> {m.awayTeam?.name}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {m.format} · {m.overs} ov{m.venue ? ` · ${m.venue}` : ''}
                    </div>
                  </div>
                </Link>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={reqBusyId === m.id}
                    onClick={() => setAcceptMatchModal(m)}
                    className="btn btn-green flex-1 sm:flex-none text-xs !py-1.5 !px-3 font-bold rounded-xl"
                  >
                    <Check className="h-3.5 w-3.5" /> Accept
                  </button>
                  <button
                    type="button"
                    disabled={reqBusyId === m.id}
                    onClick={() => respondMatchRequest(m.id, 'declined')}
                    className="btn btn-outline flex-1 sm:flex-none text-xs !py-1.5 !px-3 text-red-600 border-red-200 hover:bg-red-50 font-bold rounded-xl"
                  >
                    <X className="h-3.5 w-3.5" /> Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {homeTemplate === 'template1' ? (
        <ClassicUserHomeTemplate
          data={data}
          user={user}
          t={t}
          myTeam={myTeam}
          isViewer={isViewer}
          record={record}
          liveMatch={liveMatch}
          allRecentMatches={allRecentMatches}
          tournamentsEnabled={tournamentsEnabled}
          copied={copied}
          copyCode={copyCode}
          shareTeamCodeWhatsApp={shareTeamCodeWhatsApp}
          showGuide={showGuide}
          currentGuide={currentGuide}
          safeStepIdx={safeStepIdx}
          guideSteps={guideSteps}
          activeGuideId={activeGuideId}
          setGuideStep={setGuideStep}
          dismissGuide={dismissGuide}
        />
      ) : (
        <>
      {/* 🛡️ Compact Stadium Team Hero Card */}
      {myTeam ? (
        <section className="rounded-2xl bg-gradient-to-br from-slate-950 via-navy-900 to-emerald-950 p-3.5 sm:p-4 text-white shadow-md border border-white/10 relative overflow-hidden space-y-2.5">
          <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-emerald-500/20 blur-2xl" />

          <div className="relative flex items-center justify-between gap-3">
            <Link
              to={`/teams/${myTeam.id}`}
              onClick={() => { if (showGuide) dismissGuide(); }}
              className={`group flex items-center gap-3 min-w-0 flex-1 rounded-xl transition ${
                activeGuideId === 'team'
                  ? 'ring-2 ring-sky-400 bg-sky-500/15 p-1.5 -m-1.5 shadow-lg shadow-sky-500/20'
                  : ''
              }`}
              title="Open your Team & Edit Squad"
            >
              <TeamLogo team={myTeam} size={46} className="rounded-xl border border-emerald-400/40 shadow-sm shrink-0 group-hover:scale-105 transition" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-base sm:text-lg font-black tracking-tight text-white truncate leading-tight group-hover:text-emerald-300 transition">
                    {myTeam.name}
                  </h2>
                  {!isViewer && <Pencil className="h-3.5 w-3.5 text-slate-400 group-hover:text-emerald-300 shrink-0" />}
                </div>
                <div className="mt-0.5 flex items-center gap-2 flex-wrap text-xs text-slate-300">
                  {myTeam.location && <span className="truncate max-w-[150px]">📍 {myTeam.location}</span>}
                  {myTeam.code && (
                    <button
                      type="button"
                      onClick={(e) => { e.preventDefault(); e.stopPropagation(); copyCode(myTeam.code); }}
                      className="inline-flex items-center gap-1 rounded bg-white/10 hover:bg-white/20 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-300"
                      title="Copy Team Code"
                    >
                      <span>{myTeam.code}</span>
                      {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3 text-slate-300" />}
                    </button>
                  )}
                </div>
              </div>
            </Link>

            <div className="flex items-center gap-1.5 shrink-0">
              {myTeam.code && (
                <button
                  type="button"
                  onClick={() => shareTeamCodeWhatsApp(myTeam)}
                  className="hidden sm:inline-flex items-center gap-1 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-2.5 py-2 text-xs font-bold text-emerald-200 transition cursor-pointer"
                  title="Share Team Code on WhatsApp"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>{t('dashboard.share')}</span>
                </button>
              )}
              {!isViewer && !liveMatch && data.can?.createMatch && (
                <Link
                  to="/matches/new"
                  onClick={() => { if (showGuide) dismissGuide(); }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 px-3.5 py-2 text-xs sm:text-sm font-black text-white shadow-sm transition active:scale-95 ${
                    activeGuideId === 'match' ? 'ring-4 ring-emerald-300/80 animate-pulse' : ''
                  }`}
                >
                  <Zap className="h-3.5 w-3.5" />
                  <span>{t('dashboard.startMatch')}</span>
                </Link>
              )}
              {!isViewer && liveMatch && (
                <Link
                  to={`/matches/${liveMatch.id}`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-3 py-2 text-xs font-black text-white shadow-sm transition"
                >
                  <Radio className="h-3.5 w-3.5 animate-pulse" />
                  <span>{t('dashboard.liveMatch')}</span>
                </Link>
              )}
            </div>
          </div>

          {/* Compact 4-Column Team Record Strip */}
          <div className="relative grid grid-cols-4 gap-1.5 rounded-xl bg-white/8 border border-white/10 p-1.5 text-center">
            {[
              [t('dashboard.matchesLabel'), record.played || 0, 'text-white'],
              [t('dashboard.wonLabel'), record.won || 0, 'text-emerald-300'],
              [t('dashboard.winPctLabel'), `${record.winRate || 0}%`, 'text-amber-300'],
              [t('dashboard.squadLabel'), record.playerCount || 11, 'text-sky-300'],
            ].map(([lbl, val, clr]) => (
              <div key={lbl} className="rounded-lg bg-white/5 py-1.5 px-1">
                <div className={`text-sm sm:text-base font-black leading-tight ${clr}`}>{val}</div>
                <div className="text-[10px] font-bold text-slate-300 uppercase tracking-wide">{lbl}</div>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="rounded-2xl bg-gradient-to-br from-slate-950 via-navy-900 to-emerald-950 p-4 text-white shadow-md border border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-black tracking-tight">{t('dashboard.welcomeUser', { name: user?.name })}</h2>
              <p className="text-xs text-slate-300 mt-0.5">Create your team squad to start scoring live matches.</p>
            </div>
            {data.can?.createTeam && (
              <Link to="/teams/new" className="btn btn-green bg-emerald-500 hover:bg-emerald-600 text-white py-2 px-4 font-black shadow-sm inline-flex items-center gap-1.5 text-xs rounded-xl shrink-0">
                <Plus className="h-4 w-4" /> Create Team
              </Link>
            )}
          </div>
        </section>
      )}

      {/* ✨ 4–5 Module Highlight Guide (Auto-turns OFF in Settings after viewing) */}
      {showGuide && currentGuide && (
        <section className={`rounded-2xl border-2 p-3 shadow-sm transition-all ${currentGuide.border}`}>
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white shadow-xs ${currentGuide.badge}`}>
                <Sparkles className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase text-white ${currentGuide.badge}`}>
                    {safeStepIdx + 1} / {guideSteps.length}
                  </span>
                  <h3 className="text-xs sm:text-sm font-black text-slate-900">{currentGuide.title}</h3>
                </div>
                <p className="text-xs text-slate-700 mt-0.5 leading-snug">{currentGuide.desc}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissGuide}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 transition shrink-0"
              aria-label="Close guide"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70">
            <div className="flex items-center gap-1">
              {guideSteps.map((st, idx) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setGuideStep(idx)}
                  className={`h-5 min-w-5 px-1.5 rounded-full text-[10px] font-black transition ${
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
                className={`ml-1 inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black text-white transition ${currentGuide.badge}`}
              >
                <span>{currentGuide.cta}</span>
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>

            <div className="flex items-center gap-1.5">
              {safeStepIdx > 0 && (
                <button
                  type="button"
                  onClick={() => setGuideStep((s) => Math.max(0, s - 1))}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                >
                  Prev
                </button>
              )}
              {safeStepIdx < guideSteps.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setGuideStep((s) => Math.min(guideSteps.length - 1, s + 1))}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-white transition"
                >
                  <span>Next</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={dismissGuide}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 hover:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-white transition"
                >
                  <Check className="h-3 w-3" />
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
          className="block rounded-2xl border-2 border-amber-400 bg-gradient-to-r from-amber-50 via-white to-orange-50/50 p-3 shadow-xs hover:shadow-sm transition"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-amber-950">
              <span className="h-2 w-2 rounded-full bg-red-600 animate-ping" />
              <span>LIVE NOW · {liveMatch.name}</span>
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-[11px] font-black text-white shadow-2xs shrink-0">
              <span>Score</span>
              <ArrowRight className="h-3 w-3" />
            </span>
          </div>
          <MatchScoreLine match={liveMatch} />
        </Link>
      )}

      {/* 🏏 Latest Matches (Capped to 2 matches to minimize scrolling) */}
      <section className={`space-y-2 rounded-2xl transition ${activeGuideId === 'matches' ? 'ring-2 ring-amber-400 bg-amber-50/40 p-2 -m-2' : ''}`}>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setRecentMatchesOpen((v) => !v)}
            className="flex items-center gap-1.5 text-xs sm:text-sm font-black text-slate-900 cursor-pointer"
          >
            <Trophy className="h-4 w-4 text-emerald-600" />
            <span>Latest Matches</span>
            {allRecentMatches.length > 0 && (
              <span className="rounded-full bg-slate-200/80 px-2 py-0.5 text-[10.5px] font-bold text-slate-700">
                {allRecentMatches.length}
              </span>
            )}
            {recentMatchesOpen ? (
              <ChevronUp className="h-4 w-4 text-slate-500" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-500" />
            )}
          </button>
          <Link to="/matches" className="text-xs font-bold text-emerald-700 hover:text-emerald-900 flex items-center gap-0.5">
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
                  <Link to="/matches/new" className="btn btn-green bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs">
                    <Plus className="h-3.5 w-3.5 mr-1" /> Start First Match
                  </Link>
                ) : null
              }
            />
          )
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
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
                  <Link to={`/matches/${m.id}`} className={`card block p-3 transition shadow-2xs hover:shadow-sm rounded-xl ${borderAccent}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">{m.name}</span>
                          {isTournament && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-indigo-600 text-white px-1.5 py-0.5 text-[9.5px] font-black uppercase">
                              🏆 {m.tournamentRound || 'Cup'}
                            </span>
                          )}
                        </div>
                        {m.tournamentName && (
                          <div className="text-[11px] font-semibold text-indigo-800 truncate">{m.tournamentName}</div>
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

      {/* ⚡ Clean 4-Card 2×2 Quick Hub */}
      {myTeam && !isViewer && (
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Link
            to="/matches/new"
            onClick={() => { if (showGuide) dismissGuide(); }}
            className="card flex flex-col justify-between gap-2 p-3 border border-emerald-200 bg-gradient-to-br from-emerald-50 to-white hover:border-emerald-400 hover:shadow-sm transition rounded-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
                <Zap className="h-4.5 w-4.5" />
              </span>
              <ChevronRight className="h-4 w-4 text-emerald-600" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-black text-slate-900 truncate">{t('dashboard.newMatch')}</div>
              <div className="text-[11px] font-medium text-slate-500 truncate">{t('dashboard.startScoringLive')}</div>
            </div>
          </Link>

          <Link
            to={`/teams/${myTeam.id}`}
            onClick={() => { if (showGuide) dismissGuide(); }}
            className={`card flex flex-col justify-between gap-2 p-3 border hover:border-blue-400 hover:shadow-sm transition rounded-2xl bg-gradient-to-br from-blue-50 to-white ${
              activeGuideId === 'team' ? 'border-sky-400 ring-2 ring-sky-400' : 'border-blue-200/80'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
                <Shield className="h-4.5 w-4.5" />
              </span>
              <ChevronRight className="h-4 w-4 text-blue-600" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-black text-slate-900 truncate">{t('dashboard.mySquad')}</div>
              <div className="text-[11px] font-medium text-slate-500 truncate">{t('dashboard.playersStats', { count: record.playerCount || 11 })}</div>
            </div>
          </Link>

          <Link
            to="/matches"
            onClick={() => { if (showGuide) dismissGuide(); }}
            className="card flex flex-col justify-between gap-2 p-3 border border-indigo-200/80 bg-gradient-to-br from-indigo-50 to-white hover:border-indigo-400 hover:shadow-sm transition rounded-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
                <Trophy className="h-4.5 w-4.5" />
              </span>
              <ChevronRight className="h-4 w-4 text-indigo-600" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-black text-slate-900 truncate">{t('dashboard.allMatches')}</div>
              <div className="text-[11px] font-medium text-slate-500 truncate">{t('dashboard.playedCards', { count: record.played || 0 })}</div>
            </div>
          </Link>

          <Link
            to={tournamentsEnabled ? '/tournaments' : '/settings'}
            onClick={() => { if (showGuide) dismissGuide(); }}
            className={`card flex flex-col justify-between gap-2 p-3 border hover:border-amber-400 hover:shadow-sm transition rounded-2xl bg-gradient-to-br from-amber-50 to-white ${
              activeGuideId === 'tournaments' ? 'border-purple-400 ring-2 ring-purple-400' : 'border-amber-200/80'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
                <Medal className="h-4.5 w-4.5" />
              </span>
              <ChevronRight className="h-4 w-4 text-amber-600" />
            </div>
            <div>
              <div className="text-xs sm:text-sm font-black text-slate-900 truncate">
                {tournamentsEnabled ? t('dashboard.tournaments') : t('dashboard.settings')}
              </div>
              <div className="text-[11px] font-medium text-slate-500 truncate">
                {tournamentsEnabled ? t('dashboard.knockoutCups') : t('dashboard.appPreferences')}
              </div>
            </div>
          </Link>
        </section>
      )}
        </>
      )}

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
          {Boolean(features?.subscriptionEnabled) && (
            <SubscriptionPlanCard features={features} user={user} compact />
          )}
        </>
      )}
    </div>
  );
}
