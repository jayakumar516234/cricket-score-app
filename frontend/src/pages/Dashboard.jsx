import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ChevronRight,
  Shield,
  Trophy,
  Users,
  Activity,
  CheckCircle2,
  Plus,
  Copy,
  Check,
  Radio,
  Flame,
  ArrowRight,
  Share2,
  Medal,
  Zap,
  Sparkles,
  Clock,
  X,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useMenuConfig } from '../context/MenuConfigContext.jsx';
import { useFetch } from '../useFetch.js';
import { flushAllLocalMatchFlows } from '../useBallQueue.js';
import { Empty, ErrorBox, StatusBadge, TeamLogo } from '../components/ui.jsx';
import { SubscriptionPlanCard } from '../components/SubscriptionPlanCard.jsx';
import { MatchScoreLine } from './Matches.jsx';
import { getOfflineMatches } from '../utils/offlineStorage.js';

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

// User-specific Home View (Focuses on My Team, Live Match & Opponents)
function UserHomeView({ data, user, myTeam, t, isViewer, reload }) {
  const [copied, setCopied] = useState(false);
  const [reqBusyId, setReqBusyId] = useState(null);
  const [reqErr, setReqErr] = useState('');
  const record = data.myTeamRecord || { played: 0, won: 0, lost: 0, tied: 0, winRate: 0, playerCount: 0 };
  const liveMatch = data.activeLiveMatch;
  const pendingMatchRequests = data.pendingMatchRequests || [];
  const liveOfflineMatch = getOfflineMatches().find((m) => m.status === 'live');
  const activeOfflineAsMatch = liveOfflineMatch ? {
    id: liveOfflineMatch.id,
    name: liveOfflineMatch.name,
    format: liveOfflineMatch.format,
    overs: liveOfflineMatch.overs,
    homeTeam: liveOfflineMatch.homeTeam,
    awayTeam: liveOfflineMatch.awayTeam,
    scores: (liveOfflineMatch.innings || []).map((inn) => ({
      team: inn.battingTeam,
      runs: inn.state?.runs ?? 0,
      wickets: inn.state?.wickets ?? 0,
      overs: inn.state?.overs ?? '0.0',
    })),
  } : null;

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
    const t = team || myTeam;
    if (!t?.code) return;
    const text = encodeURIComponent(
      `🏏 Connect with *${t.name}* on Cricket Score!\nTeam Code: *${t.code}*\nUse this code to connect and play matches with us!`
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  return (
    <div className="space-y-3.5 sm:space-y-4">
      {/* 🏏 Clean Active In-Progress Match Resume Card */}
      {activeOfflineAsMatch && (
        <Link
          to={`/matches/${activeOfflineAsMatch.id}`}
          className="block rounded-2xl border border-slate-200/90 bg-white hover:border-emerald-400 p-3 shadow-xs transition"
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <div className="min-w-0">
              <span className="text-xs sm:text-sm font-black text-slate-900 truncate block">{activeOfflineAsMatch.name}</span>
              <span className="text-[10px] text-slate-500">{activeOfflineAsMatch.format} · {activeOfflineAsMatch.overs} overs</span>
            </div>
            <span className="btn btn-green text-xs !py-1.5 !px-3 font-bold shrink-0 rounded-xl">
              Resume
            </span>
          </div>
          <MatchScoreLine match={activeOfflineAsMatch} />
        </Link>
      )}

      {/* 🔔 Incoming Match Requests Banner */}
      {!isViewer && pendingMatchRequests.length > 0 && (
        <section className="rounded-2xl border-2 border-amber-300 bg-amber-50/90 p-3 sm:p-3.5 shadow-xs space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-950 font-extrabold text-xs sm:text-sm">
              <Clock className="h-4 w-4 text-amber-600 shrink-0 animate-pulse" />
              <span>Incoming Match Requests ({pendingMatchRequests.length})</span>
            </div>
            <Link to="/matches" className="text-[11px] font-bold text-amber-800 hover:underline">
              View All
            </Link>
          </div>
          {reqErr && <p className="text-xs font-semibold text-red-600">{reqErr}</p>}
          <div className="space-y-2">
            {pendingMatchRequests.map((m) => (
              <div key={m.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white p-2.5 shadow-2xs">
                <Link to={`/matches/${m.id}`} className="flex items-center gap-2.5 min-w-0 flex-1">
                  <TeamLogo team={m.homeTeam} size={34} />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {m.homeTeam?.name} <span className="text-slate-400 font-normal">wants to play</span> {m.awayTeam?.name}
                    </div>
                    <div className="text-[10.5px] text-slate-500 truncate">
                      {m.format} · {m.overs} overs{m.venue ? ` · ${m.venue}` : ''}
                    </div>
                  </div>
                </Link>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={reqBusyId === m.id}
                    onClick={() => respondMatchRequest(m.id, 'accepted')}
                    className="btn btn-green flex-1 sm:flex-none text-xs !py-1.5 !px-3 font-bold"
                  >
                    <Check className="h-3.5 w-3.5" /> Accept
                  </button>
                  <button
                    type="button"
                    disabled={reqBusyId === m.id}
                    onClick={() => respondMatchRequest(m.id, 'declined')}
                    className="btn btn-outline flex-1 sm:flex-none text-xs !py-1.5 !px-3 text-red-600 hover:bg-red-50 hover:border-red-200 font-bold"
                  >
                    <X className="h-3.5 w-3.5" /> Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 🛡️ My Team Showcase Banner */}
      {myTeam ? (
        <section className="rounded-2xl bg-gradient-to-br from-navy-950 via-navy-900 to-navy-850 p-3.5 sm:p-4 text-white shadow-md border border-navy-700/60 relative overflow-hidden">
          <div className="pointer-events-none absolute -right-6 -bottom-6 h-28 w-28 rounded-full bg-pitch-500/10 blur-2xl" />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <TeamLogo team={myTeam} size="md" className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl border-2 border-pitch-400/40 shadow-sm shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-base sm:text-xl font-black tracking-tight text-white truncate">{myTeam.name}</h2>
                  <span className="badge bg-emerald-500/20 text-emerald-300 text-[9.5px] font-bold uppercase tracking-wider py-0.2 px-1.5 border border-emerald-500/30 rounded">
                    Your Team
                  </span>
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5 flex items-center gap-2 flex-wrap">
                  {myTeam.location && <span>📍 {myTeam.location}</span>}
                  <span>👥 {record.playerCount || 11} players</span>
                </div>

                {myTeam.code && (
                  <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                    <span className="text-[9.5px] font-bold text-slate-400 uppercase tracking-wider">Code:</span>
                    <button
                      type="button"
                      onClick={() => copyCode(myTeam.code)}
                      className="inline-flex items-center gap-1 rounded-md bg-navy-800/90 hover:bg-navy-750 px-2 py-0.5 text-[11px] font-mono font-bold text-pitch-300 border border-pitch-500/30 transition shadow-2xs"
                      title="Click to copy team code"
                    >
                      <span>{myTeam.code}</span>
                      {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3 text-slate-400" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => shareTeamCodeWhatsApp(myTeam)}
                      className="text-pitch-400 hover:text-pitch-200 transition p-0.5"
                      title="Share on WhatsApp"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Quick Action buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/10">
              <Link
                to={`/teams/${myTeam.id}`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-500/60 bg-white/8 hover:bg-white/15 px-3 py-1.5 text-xs font-bold text-slate-200 transition shadow-xs"
              >
                <Users className="h-3.5 w-3.5 text-slate-300" /> Squad
              </Link>
              {!isViewer && (
                liveMatch ? (
                  <Link
                    to={`/matches/${liveMatch.id}`}
                    className="relative inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-400 hover:to-orange-500 px-3.5 py-1.5 text-xs font-black text-white shadow-md shadow-amber-900/30 transition-all hover:scale-105 active:scale-95 overflow-hidden"
                  >
                    <Radio className="h-3.5 w-3.5 animate-pulse text-amber-100" />
                    <span>Update Match</span>
                  </Link>
                ) : data.can?.createMatch ? (
                  <Link
                    to="/matches/new"
                    className="relative inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 px-4 py-1.5 text-xs font-black text-white shadow-md shadow-emerald-900/40 transition-all hover:scale-105 active:scale-95 overflow-hidden"
                  >
                    <span className="absolute inset-0 bg-white/10 opacity-0 hover:opacity-100 transition" />
                    <Zap className="h-3.5 w-3.5 drop-shadow" />
                    <span>Start Match</span>
                  </Link>
                ) : null
              )}
            </div>
          </div>
        </section>
      ) : (
        <section className="rounded-2xl bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 p-4 sm:p-5 text-white shadow-sm border border-navy-700/60">
          <div className="max-w-xl space-y-2">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight">Welcome, {user?.name}!</h2>
            <p className="text-xs text-slate-300">
              Create your club squad and score live matches.
            </p>
            {data.can?.createTeam && (
              <Link to="/teams/new" className="btn btn-green bg-emerald-600 hover:bg-emerald-700 text-white mt-1.5 min-h-[40px] !py-2 !px-4 font-bold shadow-xs inline-flex items-center gap-2 text-xs sm:text-sm rounded-xl">
                <Plus className="h-4 w-4" /> Create Your Team
              </Link>
            )}
          </div>
        </section>
      )}

      {/* 🚀 Quick Action Shortcuts Dock — 2 cards: Squad + Tournaments */}
      <div className="grid grid-cols-2 gap-2.5">
        {myTeam ? (
          <Link
            to={`/teams/${myTeam.id}`}
            className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-700 p-3 flex flex-col gap-2 shadow-md shadow-blue-900/30 hover:shadow-lg hover:shadow-blue-900/40 hover:scale-[1.02] transition-all active:scale-95 border border-blue-400/30"
          >
            <div className="pointer-events-none absolute -right-3 -bottom-3 h-14 w-14 rounded-full bg-white/10 blur-lg" />
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 text-white shadow-xs">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-black text-white leading-tight">My Squad</div>
              <div className="text-[10px] text-blue-100 font-medium">{record.playerCount || 11} Players</div>
            </div>
          </Link>
        ) : (
          <Link
            to="/teams/new"
            className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-700 p-3 flex flex-col gap-2 shadow-md shadow-blue-900/30 hover:shadow-lg hover:shadow-blue-900/40 hover:scale-[1.02] transition-all active:scale-95 border border-blue-400/30"
          >
            <div className="pointer-events-none absolute -right-3 -bottom-3 h-14 w-14 rounded-full bg-white/10 blur-lg" />
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 text-white shadow-xs">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-black text-white leading-tight">Create Squad</div>
              <div className="text-[10px] text-blue-100 font-medium">Add Your Team</div>
            </div>
          </Link>
        )}

        <Link
          to="/tournaments"
          className="group relative overflow-hidden rounded-2xl bg-gradient-to-br from-purple-600 via-violet-600 to-purple-700 p-3 flex flex-col gap-2 shadow-md shadow-purple-900/30 hover:shadow-lg hover:shadow-purple-900/40 hover:scale-[1.02] transition-all active:scale-95 border border-purple-400/30"
        >
          <div className="pointer-events-none absolute -right-3 -bottom-3 h-14 w-14 rounded-full bg-white/10 blur-lg" />
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 text-white shadow-xs">
            <Medal className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-black text-white leading-tight">Tournaments</div>
            <div className="text-[10px] text-purple-100 font-medium">Cups & Brackets</div>
          </div>
        </Link>
      </div>

      {/* 📊 Team Performance Stats Grid */}
      {myTeam && (
        <section className="grid grid-cols-2 gap-2 sm:gap-2.5 md:grid-cols-4" aria-label="Team stats">
          <Stat
            icon={Users}
            label="Players"
            value={`${record.playerCount || 11}`}
            tone="bg-purple-100 text-purple-700"
            borderTone="border-purple-200/60"
          />
          <Stat
            icon={Trophy}
            label="Played"
            value={record.played || 0}
            tone="bg-blue-100 text-blue-700"
            borderTone="border-blue-200/60"
          />
          <Stat
            icon={CheckCircle2}
            label="Won"
            value={record.won || 0}
            sub={`${record.lost || 0}L · ${record.tied || 0}T`}
            tone="bg-emerald-100 text-emerald-700"
            borderTone="border-emerald-200/60"
          />
          <Stat
            icon={Flame}
            label="Win %"
            value={`${record.winRate || 0}%`}
            tone="bg-amber-100 text-amber-700"
            borderTone="border-amber-200/60"
          />
        </section>
      )}

      {/* 🏏 Recent Matches */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs sm:text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
            <Trophy className="h-4 w-4 text-emerald-600" />
            <span>Recent Matches</span>
          </h2>
          <Link to="/matches" className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 flex items-center gap-0.5">
            View All <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        {data.recentMatches.length === 0 ? (
          <Empty
            icon={Trophy}
            title="No matches recorded yet"
            text="Start scoring a live match with your squad or opponent."
            action={
              !isViewer && (
                liveMatch ? (
                  <Link to={`/matches/${liveMatch.id}`} className="btn bg-gradient-to-r from-amber-500 to-orange-500 text-white text-xs font-bold shadow-xs inline-flex items-center gap-1.5">
                    <Radio className="h-3.5 w-3.5 animate-pulse text-amber-100" /> Update Match
                  </Link>
                ) : data.can?.createMatch ? (
                  <Link to="/matches/new" className="btn btn-green bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs">
                    <Plus className="h-3.5 w-3.5 mr-1" /> Start New Match
                  </Link>
                ) : null
              )
            }
          />
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {data.recentMatches.map((m) => {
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
                  <Link to={`/matches/${m.id}`} className={`card block p-3 transition shadow-2xs hover:shadow-xs rounded-xl ${borderAccent}`}>
                    {isTournament && (
                      <div className="mb-1.5 flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 rounded-md bg-indigo-600 text-white px-2 py-0.5 text-[10px] font-black uppercase tracking-wide">
                          🏆 Tournament
                        </span>
                        {m.tournamentName && (
                          <span className="text-[11px] font-bold text-indigo-900 truncate max-w-[160px]">{m.tournamentName}</span>
                        )}
                        {m.tournamentRound && (
                          <span className="rounded bg-indigo-100 text-indigo-800 px-1.5 py-0.2 text-[10px] font-bold">{m.tournamentRound}</span>
                        )}
                      </div>
                    )}
                    <div className="flex items-center justify-between gap-2 mb-1">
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
              {data.can?.createTeam && (
                <Link to="/teams/new" className="btn btn-green bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm min-h-[36px] !py-1.5 !px-3 font-bold shadow-2xs rounded-xl">
                  <Plus className="h-3.5 w-3.5" /> {t('dashboard.createTeam')}
                </Link>
              )}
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
  const { user } = useAuth();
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
    <div className="space-y-3 sm:space-y-4">
      {/* Page Heading */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-base sm:text-lg font-black text-slate-900 leading-tight tracking-tight">{pageTitle}</h1>
          <p className="text-[10px] sm:text-[11px] text-slate-500">Cricket match center & live score hub</p>
        </div>
      </div>

      {isAdmin ? (
        <AdminDashboardView data={data} user={user} t={t} myTeam={myTeam} />
      ) : (
        <>
          <UserHomeView data={data} user={user} myTeam={myTeam} t={t} isViewer={isViewer} reload={reload} />
          <SubscriptionPlanCard features={features} user={user} compact />
        </>
      )}
    </div>
  );
}
