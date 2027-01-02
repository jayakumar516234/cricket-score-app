import { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Plus,
  Search,
  Trash2,
  Trophy,
  FileText,
  Share2,
  Radio,
  Check,
  ArrowRight,
  Clock,
  X,
} from 'lucide-react';
import { api, qs } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFetch } from '../useFetch.js';
import { flushAllLocalMatchFlows } from '../useBallQueue.js';
import { getOfflineMatches, deleteOfflineMatch } from '../utils/offlineStorage.js';
import { isWithinLiveMatchDeleteWindow, parseOversToBalls } from '../engine/scoring.js';
import { useMenuConfig } from '../context/MenuConfigContext.jsx';
import { SubscriptionPlanCard } from '../components/SubscriptionPlanCard.jsx';
import { AcceptMatchXiModal } from '../components/AcceptMatchXiModal.jsx';
import { MatchScoreLine } from '../components/MatchScoreLine.jsx';
import {
  ConfirmDialog,
  Empty,
  ErrorBox,
  Pagination,
  notify,
  SkeletonMatchCard,
  SkeletonMatchesPage,
  StatusBadge,
  TeamLogo,
  fmtDate,
} from '../components/ui.jsx';

export { MatchScoreLine };

export default function Matches() {
  const nav = useNavigate();
  const { user, isSuper } = useAuth();
  const { t } = useTranslation();
  const { features } = useMenuConfig() || {};
  const showOfflineFeature = Boolean(features?.offlineModeEnabled);
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [del, setDel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [respondBusyId, setRespondBusyId] = useState(null);
  const [actionError, setActionError] = useState('');
  const [copiedId, setCopiedId] = useState(null);
  const [offlineTick, setOfflineTick] = useState(0);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [acceptMatchModal, setAcceptMatchModal] = useState(null);

  const currentUserId = user?.id || user?._id || null;
  const offlineMatches = useMemo(() => {
    if (!showOfflineFeature) return [];
    return getOfflineMatches(currentUserId).map((m) => {
      const inn1 = m.innings?.[0]?.state;
      const inn2 = m.innings?.[1]?.state;
      const scores = [];
      if (inn1) scores.push({ team: m.innings[0].battingTeam, runs: inn1.runs, wickets: inn1.wickets, overs: inn1.overs });
      if (inn2) scores.push({ team: m.innings[1].battingTeam, runs: inn2.runs, wickets: inn2.wickets, overs: inn2.overs });
      return {
        ...m,
        isOffline: true,
        canManage: true,
        scores,
        resultSummary: m.result?.summary,
      };
    });
  }, [offlineTick, showOfflineFeature, currentUserId]);

  const enrichWithLocalFlow = (m) => {
    if (!m?.id || m.status !== 'live') return m;
    try {
      const raw = localStorage.getItem(`cricket_local_flow_${m.id}`);
      if (!raw) return m;
      const flow = JSON.parse(raw);
      const b1 = Array.isArray(flow?.inn1Balls) ? flow.inn1Balls.length : 0;
      const b2 = Array.isArray(flow?.inn2Balls) ? flow.inn2Balls.length : 0;
      if (b1 === 0 && !flow?.inn2Started && b2 === 0) return m;
      const calcRuns = (arr) => arr.reduce((sum, q) => {
        const c = q?.candidate || q || {};
        const ex = c.extra === 'wide' || c.extra === 'noball' ? 1 : 0;
        return sum + (c.runs || 0) + ex;
      }, 0);
      const calcLegal = (arr) => arr.filter((q) => {
        const c = q?.candidate || q || {};
        return c.extra !== 'wide' && c.extra !== 'noball';
      }).length;
      const calcWkts = (arr) => arr.filter((q) => Boolean((q?.candidate || q)?.wicket?.type)).length;
      const fmtOv = (lb) => `${Math.floor(lb / 6)}.${lb % 6}`;
      const existingScores = Array.isArray(m.scores) ? [...m.scores] : [];
      if (b1 > 0 && existingScores.length === 0) {
        const lb1 = calcLegal(flow.inn1Balls);
        existingScores.push({
          team: m.homeTeam?.id,
          runs: calcRuns(flow.inn1Balls),
          wickets: calcWkts(flow.inn1Balls),
          overs: fmtOv(lb1),
        });
      }
      if ((flow.inn2Started || b2 > 0) && existingScores.length < 2) {
        const lb2 = calcLegal(flow.inn2Balls || []);
        existingScores.push({
          team: m.awayTeam?.id,
          runs: calcRuns(flow.inn2Balls || []),
          wickets: calcWkts(flow.inn2Balls || []),
          overs: fmtOv(lb2),
        });
      }
      return { ...m, scores: existingScores, hasLocalUnsynced: true };
    } catch {
      return m;
    }
  };

  useEffect(() => {
    const t = setTimeout(() => {
      setQ(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, error, loading, reload } = useFetch(
    `/matches${qs({
      search: q,
      status: status === 'offline' || status === 'tournament' ? '' : status,
      type: status === 'tournament' ? 'tournament' : '',
      page,
      limit: 8,
    })}`,
    { poll: 20000 }
  );

  useEffect(() => {
    flushAllLocalMatchFlows().then(() => {
      reload?.();
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const showOfflineMatchesList = showOfflineFeature;

  const combinedItems = useMemo(() => {
    const serverItems = (data?.items || []).map(enrichWithLocalFlow);
    if (status === 'tournament') return serverItems;
    if (!showOfflineMatchesList) return serverItems;
    let off = offlineMatches;
    if (q) {
      const lower = q.toLowerCase();
      off = off.filter((m) => m.name?.toLowerCase().includes(lower) || m.homeTeam?.name?.toLowerCase().includes(lower) || m.awayTeam?.name?.toLowerCase().includes(lower));
    }
    if (status === 'offline') return off;
    if (status && status !== 'offline') {
      off = off.filter((m) => m.status === status);
    }
    return [...off, ...serverItems];
  }, [data?.items, offlineMatches, q, status, showOfflineMatchesList]);

  const doDelete = async () => {
    setBusy(true);
    try {
      if (del?.isOffline) {
        deleteOfflineMatch(del.id);
        setDel(null);
        setOfflineTick((t) => t + 1);
        return;
      }
      await api(`/matches/${del.id}`, { method: 'DELETE' });
      setDel(null);
      notify.success('Match deleted');
      reload();
    } catch (e) {
      setDel(null);
      setActionError(e.message);
      notify.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  const respondMatchRequest = async (matchId, nextStatus) => {
    setRespondBusyId(matchId);
    setActionError('');
    try {
      await api(`/matches/${matchId}/respond`, { method: 'POST', body: { status: nextStatus } });
      notify.info(nextStatus === 'declined' ? 'Match request declined' : 'Match request updated');
      reload();
    } catch (e) {
      const msg = e.message || 'Failed to respond to match request';
      setActionError(msg);
      notify.error(msg);
    } finally {
      setRespondBusyId(null);
    }
  };

  const shareMatchWhatsApp = (m, e) => {
    e.preventDefault();
    e.stopPropagation();
    const home = m.homeTeam?.name || 'Home';
    const away = m.awayTeam?.name || 'Away';
    const isLive = m.status === 'live';
    const isCompleted = m.status === 'completed';

    let text = `🏏 *${m.name}*\n${home} vs ${away} (${m.format || 'Match'})\n`;
    if (isLive) {
      text += `🔴 LIVE SCORE IN PROGRESS! Follow live score here:\n${window.location.origin}/live/${m.id}`;
    } else if (isCompleted) {
      text += `🏆 Result: ${m.resultSummary || 'Match Completed'}\nView full match scorecard:\n${window.location.origin}/live/${m.id}`;
    } else {
      text += `📅 Scheduled match. Venue: ${m.venue || 'TBD'}\nMatch center link:\n${window.location.origin}/live/${m.id}`;
    }
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  const copyLiveLink = (m, e) => {
    e.preventDefault();
    e.stopPropagation();
    const link = `${window.location.origin}/live/${m.id}`;
    navigator.clipboard?.writeText(link);
    setCopiedId(m.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  if (loading && !data) return <SkeletonMatchesPage />;

  const statusChips = [
    { value: '', label: t('matches.all') },
    { value: 'live', label: t('matches.live'), isLive: true },
    ...(showOfflineMatchesList ? [{ value: 'offline', label: `${t('matches.offline')} (${offlineMatches.length})` }] : []),
    { value: 'tournament', label: t('matches.tournament'), isTournament: true },
    { value: 'scheduled', label: t('matches.scheduled') },
    { value: 'completed', label: t('matches.completed') },
  ];

  const currentLiveMatch = data?.activeLiveMatch || (data?.items || []).find((m) => m.status === 'live');
  const subscriptionActive = Boolean(features?.subscriptionEnabled);
  const matchLimitInfo = subscriptionActive ? data?.matchLimitInfo : null;
  const matchLimitReached = Boolean(subscriptionActive && matchLimitInfo?.enabled && matchLimitInfo?.reached);

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {/* ─── Header bar ─── */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-base sm:text-lg font-black text-slate-900 leading-tight tracking-tight flex items-center gap-1.5">
            <Trophy className="h-4.5 w-4.5 text-emerald-600" />
            <span>{t('matches.title')}</span>
          </h1>
          {subscriptionActive && matchLimitInfo?.enabled && (
            <button
              type="button"
              onClick={() => setUpgradeOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-0.5 text-[10.5px] font-bold text-slate-800 transition cursor-pointer"
              title="View Match Packs & Monthly Plans"
            >
              <span>
                {matchLimitInfo.unlimited
                  ? `${matchLimitInfo.used} · Unlimited`
                  : `${Math.min(matchLimitInfo.used, matchLimitInfo.limit)}/${matchLimitInfo.limit} Free`}
              </span>
              {!matchLimitInfo.unlimited && matchLimitInfo.matchCredits > 0 && (
                <span className="text-emerald-700 font-black">· {matchLimitInfo.matchCredits} Cr</span>
              )}
              <span className="text-amber-700 font-black">· {matchLimitInfo.planName}</span>
              <span className="ml-0.5 rounded bg-emerald-600 px-1.5 py-0.2 text-[9.5px] font-black text-white">
                Match Packs ₹{matchLimitInfo.perMatchPrice ?? 5}+
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {currentLiveMatch && (
            <Link
              to={`/matches/${currentLiveMatch.id}`}
              className="btn bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-600 hover:to-orange-600 text-white font-black shadow-xs text-xs !py-1.5 !px-3 inline-flex items-center gap-1 rounded-xl"
            >
              <Radio className="h-3.5 w-3.5 animate-pulse text-amber-100" />
              <span>{t('matches.updateMatch')}</span>
            </Link>
          )}
          {data?.canCreate && (!currentLiveMatch || isSuper) && (
            matchLimitReached ? (
              <button
                type="button"
                onClick={() => setUpgradeOpen(true)}
                className="btn bg-amber-400 hover:bg-amber-300 text-slate-950 font-black shadow-xs text-xs !py-1.5 !px-3 inline-flex items-center gap-1 rounded-xl"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Matches (₹{matchLimitInfo?.perMatchPrice ?? 5}+)</span>
              </button>
            ) : (
              <Link
                to="/matches/new"
                className="btn btn-green bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-xs text-xs !py-1.5 !px-3 inline-flex items-center gap-1 rounded-xl"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{currentLiveMatch ? t('matches.newMatch') : t('matches.startMatch')}</span>
              </Link>
            )
          )}
        </div>
      </div>

      {/* ─── Single Filter Row: Status Pills + Search ─── */}
      <div className="space-y-2">
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar select-none">
          {statusChips.map((chip) => {
            const active = status === chip.value;
            return (
              <button
                key={chip.value}
                type="button"
                onClick={() => {
                  setStatus(chip.value);
                  setPage(1);
                }}
                className={`flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-bold transition shadow-2xs shrink-0 ${
                  active
                    ? chip.isLive
                      ? 'bg-red-600 text-white shadow-sm font-black'
                      : 'bg-emerald-700 text-white shadow-sm font-black'
                    : 'bg-white text-slate-600 border border-slate-200/90 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {chip.isLive && (
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      active ? 'bg-white animate-ping' : 'bg-red-500'
                    }`}
                  />
                )}
                <span>{chip.label}</span>
              </button>
            );
          })}
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden />
          <input
            className="input !pl-8 !py-1.5 text-xs sm:text-sm"
            placeholder="Search match, team or ground..."
            aria-label="Search matches"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      <div className="empty:hidden">
        {actionError && <ErrorBox message={actionError} />}
      </div>

      {/* ─── Incoming Match Requests Alert ─── */}
      {(data?.pendingRequests?.length ?? 0) > 0 && (
        <section className="rounded-2xl border-2 border-amber-300 bg-amber-50/90 p-3 sm:p-3.5 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-amber-950 font-extrabold text-xs sm:text-sm">
            <Clock className="h-4 w-4 text-amber-600 shrink-0 animate-pulse" />
            <span>Incoming Match Requests ({data.pendingRequests.length})</span>
          </div>
          <p className="text-[11px] text-amber-800">
            An opponent team has invited your team to a match. Accept to confirm or decline the match request.
          </p>
          <div className="space-y-2">
            {data.pendingRequests.map((req) => (
              <div key={req.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white p-2.5 shadow-2xs">
                <Link to={`/matches/${req.id}`} className="flex items-center gap-2.5 min-w-0 flex-1">
                  <TeamLogo team={req.homeTeam} size={34} />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                      {req.homeTeam?.name} vs {req.awayTeam?.name}
                    </div>
                    <div className="text-[10.5px] text-slate-500 truncate">
                      {req.format} · {req.overs} overs{req.venue ? ` · ${req.venue}` : ''}
                    </div>
                  </div>
                </Link>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={respondBusyId === req.id}
                    onClick={() => setAcceptMatchModal(req)}
                    className="btn btn-green flex-1 sm:flex-none text-xs !py-1.5 !px-3 font-bold"
                  >
                    <Check className="h-3.5 w-3.5" /> Accept
                  </button>
                  <button
                    type="button"
                    disabled={respondBusyId === req.id}
                    onClick={() => respondMatchRequest(req.id, 'declined')}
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

      {/* ─── Matches List ─── */}
      {loading && !data && combinedItems.length === 0 ? (
        <SkeletonMatchCard count={4} />
      ) : error && combinedItems.length === 0 ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : combinedItems.length === 0 ? (
        <Empty
          icon={Trophy}
          title={q || status ? 'No matches match your filter' : 'No matches yet'}
          text={
            q || status
              ? 'Try selecting a different status or changing search keywords.'
              : 'Create a match between two teams to begin live scoring.'
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2">
              {currentLiveMatch && (
                <Link
                  to={`/matches/${currentLiveMatch.id}`}
                  className="btn bg-gradient-to-r from-amber-500 to-orange-500 text-white font-bold shadow-xs text-xs !py-1.5 !px-3.5 inline-flex items-center gap-1.5 rounded-xl"
                >
                  <Radio className="h-3.5 w-3.5 animate-pulse text-amber-100" /> Update Live Match
                </Link>
              )}
              {!q &&
                !status &&
                data?.canCreate &&
                (!currentLiveMatch || isSuper) && (
                  <Link
                    to="/matches/new"
                    className="btn btn-green bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-xs text-xs !py-1.5 !px-3.5 inline-flex items-center gap-1.5"
                  >
                    <Plus className="h-3.5 w-3.5" /> {currentLiveMatch ? 'Create New Match' : 'Start First Match'}
                  </Link>
                )}
            </div>
          }
        />
      ) : (
        <>
          <ul className="space-y-2">
            {combinedItems.map((m) => {
              const isLive = m.status === 'live';
              const isCompleted = m.status === 'completed';
              const isPending = m.status === 'pending';
              const isDeclined = m.status === 'declined';
              const isScheduled = m.status === 'scheduled';
              const isAbandoned = m.status === 'abandoned';

              const isTournament = Boolean(m.tournament);
              const borderAccent = isTournament
                ? 'border-2 border-indigo-300 bg-gradient-to-br from-indigo-50/40 via-white to-amber-50/15 hover:border-indigo-400 shadow-xs'
                : isLive
                ? 'border-2 border-amber-400/90 bg-gradient-to-r from-amber-50/50 via-white to-white shadow-xs'
                : isPending
                ? 'border-2 border-amber-300/80 bg-amber-50/30 hover:border-amber-400 shadow-2xs'
                : isDeclined
                ? 'border border-rose-200 bg-rose-50/30 shadow-2xs'
                : isCompleted
                ? 'border border-slate-200/90 bg-white hover:border-emerald-300 shadow-2xs'
                : isAbandoned
                ? 'border border-slate-300 bg-slate-50/50 shadow-2xs'
                : 'border border-slate-200/90 bg-white hover:border-blue-300 shadow-2xs';

              const matchLegalBalls = (m.scores || []).reduce((sum, s) => sum + parseOversToBalls(s?.overs), 0);
              const withinLiveWindow = isSuper || m.status !== 'live' || isWithinLiveMatchDeleteWindow(m, matchLegalBalls);
              const canDeleteThisMatch = withinLiveWindow && (
                m.isOffline ? true : Boolean(m.canDelete)
              );

              return (
                <li key={m.id} className={`card p-2.5 rounded-xl transition ${borderAccent}`}>
                  {/* Top Header: Title, Meta, Tournament & Status */}
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/matches/${m.id}`} className="min-w-0 flex-1 hover:text-emerald-700 transition">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-xs sm:text-sm truncate ${isLive ? 'font-black text-amber-950' : 'font-extrabold text-slate-900'}`}>
                          {m.name}
                        </span>
                        {isTournament && (
                          <span className="inline-flex items-center gap-0.5 rounded bg-indigo-600 text-white px-1.5 py-0.2 text-[9px] font-black uppercase">
                            🏆 {m.tournamentRound || 'Tournament'}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate mt-0.5">
                        {m.format} · {m.overs} ov{m.tournamentName ? ` · ${m.tournamentName}` : ''}{m.venue ? ` · ${m.venue}` : ''}{!m.venue && m.date ? ` · ${fmtDate(m.date)}` : ''}
                      </div>
                    </Link>

                    <div className="shrink-0">
                      <StatusBadge status={m.status} />
                    </div>
                  </div>

                  {/* Scoreboard Block */}
                  <Link to={`/matches/${m.id}`} className="block">
                    <MatchScoreLine match={m} />
                  </Link>

                  {/* Compact Bottom Action Strip */}
                  <div className="mt-1.5 pt-1.5 border-t border-slate-100 flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                      {isLive && (
                        <Link
                          to={`/matches/${m.id}`}
                          className="btn text-[11px] !py-1 !px-2.5 font-black bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-2xs flex items-center gap-1 rounded-lg"
                        >
                          <Radio className="h-3 w-3 animate-pulse text-amber-100" />
                          <span>Update</span>
                        </Link>
                      )}

                      {(isCompleted || isAbandoned) && (
                        <button
                          type="button"
                          onClick={() => nav(`/matches/${m.id}/scorecard`)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 px-2.5 py-1 rounded-lg transition"
                        >
                          <FileText className="h-3 w-3 text-rose-600" />
                          <span>Scorecard</span>
                        </button>
                      )}

                      {isPending && m.canRespondApproval && (
                        <>
                          <button
                            type="button"
                            disabled={respondBusyId === m.id}
                            onClick={() => setAcceptMatchModal(m)}
                            className="btn btn-green text-[11px] !py-1 !px-2.5 font-bold rounded-lg"
                          >
                            <Check className="h-3 w-3" /> Accept
                          </button>
                          <button
                            type="button"
                            disabled={respondBusyId === m.id}
                            onClick={() => respondMatchRequest(m.id, 'declined')}
                            className="btn btn-outline text-[11px] !py-1 !px-2.5 font-bold text-red-600 border-red-200 hover:bg-red-50 rounded-lg"
                          >
                            <X className="h-3 w-3" /> Decline
                          </button>
                        </>
                      )}
                      {isPending && !m.canRespondApproval && (
                        <Link
                          to={`/matches/${m.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-amber-100/80 border border-amber-300 px-2 py-0.5 text-[10.5px] font-bold text-amber-900 truncate"
                        >
                          <Clock className="h-3 w-3 text-amber-700 shrink-0" />
                          <span className="truncate">Waiting for {m.awayTeam?.name || 'Opponent'}</span>
                        </Link>
                      )}

                      {isDeclined && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-rose-100/80 border border-rose-200 px-2 py-0.5 text-[10.5px] font-bold text-rose-800">
                          <X className="h-3 w-3 text-rose-600" />
                          <span>Declined</span>
                        </span>
                      )}

                      {isScheduled && (
                        <Link
                          to={`/matches/${m.id}`}
                          className="btn btn-outline text-[11px] !py-1 !px-2.5 font-bold text-slate-700 hover:text-emerald-700 flex items-center gap-1 rounded-lg"
                        >
                          <span>Start</span> <ArrowRight className="h-3 w-3" />
                        </Link>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => shareMatchWhatsApp(m, e)}
                        className="h-7 w-7 flex items-center justify-center text-emerald-700 hover:bg-emerald-50 rounded-lg transition border border-emerald-200/60"
                        title="Share Match on WhatsApp"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </button>

                      {canDeleteThisMatch && (
                        <button
                          className="h-7 w-7 flex items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 transition border border-slate-200/60 hover:border-red-200"
                          onClick={() => setDel(m)}
                          aria-label={`Delete ${m.name}`}
                          title="Delete Match"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
        </>
      )}

      {/* Delete confirmation dialog */}
      <ConfirmDialog
        open={!!del}
        danger
        title="Delete match?"
        confirmLabel="Delete match"
        busy={busy}
        onCancel={() => setDel(null)}
        onConfirm={doDelete}
        message={`This permanently deletes "${del?.name}" including every ball scored.`}
      />

      {subscriptionActive && (
        <SubscriptionPlanCard
          features={features}
          user={user}
          defaultTab="matches"
          externalOpen={upgradeOpen}
          onExternalClose={() => setUpgradeOpen(false)}
          onSubscribed={() => {
            reload();
            setUpgradeOpen(false);
          }}
        />
      )}

      <AcceptMatchXiModal
        open={Boolean(acceptMatchModal)}
        match={acceptMatchModal}
        onClose={() => setAcceptMatchModal(null)}
        onAccepted={() => {
          setAcceptMatchModal(null);
          reload();
        }}
      />
    </div>
  );
}
