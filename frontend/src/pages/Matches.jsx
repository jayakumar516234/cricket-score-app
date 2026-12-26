import { useEffect, useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  Trash2,
  Trophy,
  FileText,
  Share2,
  Radio,
  Check,
  Calendar,
  ArrowRight,
  MapPin,
  Clock,
  Sparkles,
  X,
} from 'lucide-react';
import { api, qs } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useFetch } from '../useFetch.js';
import { flushAllLocalMatchFlows } from '../useBallQueue.js';
import { getOfflineMatches, deleteOfflineMatch } from '../utils/offlineStorage.js';
import { useMenuConfig } from '../context/MenuConfigContext.jsx';
import { SubscriptionPlanCard } from '../components/SubscriptionPlanCard.jsx';
import { AcceptMatchXiModal } from '../components/AcceptMatchXiModal.jsx';
import {
  ConfirmDialog,
  Empty,
  ErrorBox,
  Pagination,
  Spinner,
  SkeletonMatchCard,
  SkeletonMatchesPage,
  StatusBadge,
  TeamLogo,
  DropdownSelect,
  fmtDate,
} from '../components/ui.jsx';

export function MatchScoreLine({ match }) {
  const sc = (teamId) => match.scores?.find((s) => s.team === teamId);

  const Side = ({ team }) => {
    const s = sc(team?.id);
    return (
      <div className="flex flex-1 items-center gap-2 min-w-0">
        <TeamLogo team={team} size={30} />
        <div className="min-w-0 flex-1">
          <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">{team?.name}</div>
          <div className="text-xs font-semibold text-slate-700">
            {s ? (
              <span className="inline-flex items-center gap-1">
                <span className="font-mono font-extrabold text-slate-900">{s.runs}/{s.wickets}</span>
                {s.overs ? <span className="text-[10px] text-slate-500 font-medium">({s.overs} ov)</span> : null}
              </span>
            ) : (
              <span className="text-slate-400 font-normal text-[10.5px]">Yet to bat</span>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="mt-2 flex items-center justify-between gap-2 p-2 rounded-xl bg-slate-50/80 border border-slate-200/60">
        <Side team={match.homeTeam} />
        <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[9.5px] font-black text-slate-500">
          VS
        </div>
        <Side team={match.awayTeam} />
      </div>

      {match.resultSummary && (
        <div className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200/80">
          <Trophy className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
          <span className="truncate">{match.resultSummary}</span>
        </div>
      )}
    </>
  );
}

export default function Matches() {
  const nav = useNavigate();
  const { user, isSuper } = useAuth();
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
      reload();
    } catch (e) {
      setDel(null);
      setActionError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const respondMatchRequest = async (matchId, nextStatus) => {
    setRespondBusyId(matchId);
    setActionError('');
    try {
      await api(`/matches/${matchId}/respond`, { method: 'POST', body: { status: nextStatus } });
      reload();
    } catch (e) {
      setActionError(e.message || 'Failed to respond to match request');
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
    { value: '', label: 'All' },
    { value: 'live', label: 'Live', isLive: true },
    ...(showOfflineMatchesList ? [{ value: 'offline', label: `Offline (${offlineMatches.length})` }] : []),
    { value: 'tournament', label: 'Tournament', isTournament: true },
    { value: 'scheduled', label: 'Scheduled' },
    { value: 'completed', label: 'Completed' },
  ];

  const currentLiveMatch = data?.activeLiveMatch || (data?.items || []).find((m) => m.status === 'live');
  const matchLimitInfo = data?.matchLimitInfo;
  const matchLimitReached = Boolean(matchLimitInfo?.enabled && matchLimitInfo?.reached);

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* ─── Header bar ─── */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-base sm:text-lg font-black text-slate-900 leading-tight tracking-tight flex items-center gap-1.5">
            <Trophy className="h-4.5 w-4.5 text-emerald-600" />
            <span>Matches</span>
          </h1>
          {matchLimitInfo?.enabled && (
            <div className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10.5px] font-bold text-slate-700">
              <span>
                This month: {matchLimitInfo.unlimited ? `${matchLimitInfo.used} · Unlimited` : `${matchLimitInfo.used} / ${matchLimitInfo.limit} matches`}
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-amber-700">{matchLimitInfo.planName}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {currentLiveMatch && (
            <Link
              to={`/matches/${currentLiveMatch.id}`}
              className="btn bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-600 hover:to-orange-600 text-white font-black shadow-xs text-xs !py-1.5 !px-3.5 inline-flex items-center gap-1.5 rounded-xl border border-amber-400/30"
            >
              <Radio className="h-3.5 w-3.5 animate-pulse text-amber-100" />
              <span>Update Match</span>
            </Link>
          )}
          {data?.canCreate && (!currentLiveMatch || isSuper) && (
            matchLimitReached ? (
              <button
                type="button"
                onClick={() => setUpgradeOpen(true)}
                className="btn bg-amber-400 hover:bg-amber-300 text-slate-950 font-black shadow-xs text-xs !py-1.5 !px-3.5 inline-flex items-center gap-1.5 rounded-xl"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Upgrade for More Matches ({matchLimitInfo.used}/{matchLimitInfo.limit})</span>
              </button>
            ) : (
              <Link
                to="/matches/new"
                className="btn btn-green bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-xs text-xs !py-1.5 !px-3.5 inline-flex items-center gap-1.5 rounded-xl"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{currentLiveMatch ? 'Create New Match' : 'Start Match'}</span>
              </Link>
            )
          )}
        </div>
      </div>

      {/* ─── Quick Status Filter Pills (1-Tap Switching) ─── */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 no-scrollbar select-none">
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
              className={`flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition shadow-2xs shrink-0 ${
                active
                  ? chip.isLive
                    ? 'bg-red-600 text-white shadow-sm font-black'
                    : 'bg-emerald-700 text-white shadow-sm font-black'
                  : 'bg-white text-slate-600 border border-slate-200/90 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              {chip.isLive && (
                <span
                  className={`h-2 w-2 rounded-full ${
                    active ? 'bg-white animate-ping' : 'bg-red-500'
                  }`}
                />
              )}
              <span>{chip.label}</span>
            </button>
          );
        })}
      </div>

      {/* ─── Search and Dropdown Bar ─── */}
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden />
          <input
            className="input !pl-9 text-xs sm:text-sm"
            placeholder="Search by match, club or ground..."
            aria-label="Search matches"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="sm:w-44">
          <DropdownSelect
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            options={[
              { value: '', label: 'All statuses' },
              { value: 'live', label: 'Live' },
              { value: 'tournament', label: 'Tournament Matches' },
              { value: 'scheduled', label: 'Upcoming / Scheduled' },
              { value: 'completed', label: 'Completed' },
              { value: 'declined', label: 'Opponent Declined' },
              { value: 'abandoned', label: 'Abandoned' },
            ]}
            placeholder="All statuses"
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
          <ul className="space-y-2.5 sm:space-y-3">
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

              const canDeleteThisMatch = m.isOffline
                ? true
                : Boolean(m.canDelete);

              return (
                <li key={m.id} className={`card p-3 sm:p-3.5 rounded-xl transition ${borderAccent}`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      {isTournament && (
                        <div className="mb-1.5 flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1 rounded-md bg-indigo-600 text-white px-2 py-0.5 text-[10px] font-black uppercase tracking-wide">
                            🏆 Tournament
                          </span>
                          {m.tournamentName && (
                            <span className="text-[11px] font-bold text-indigo-900 truncate max-w-[180px]">{m.tournamentName}</span>
                          )}
                          {m.tournamentRound && (
                            <span className="rounded bg-indigo-100 text-indigo-800 px-1.5 py-0.2 text-[10px] font-bold">{m.tournamentRound}</span>
                          )}
                        </div>
                      )}
                      {/* Top Header: Title, Format & Status */}
                      <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
                        <Link to={`/matches/${m.id}`} className="flex items-center gap-1.5 min-w-0 flex-1 hover:text-emerald-700 transition">
                          <span className={`text-sm sm:text-base truncate ${isLive ? 'font-black text-amber-950' : 'font-extrabold text-slate-900'}`}>
                            {m.name}
                          </span>
                          <span className="badge bg-slate-100 text-slate-700 text-[9.5px] uppercase font-bold py-0.2 px-1.5 rounded shrink-0">
                            {m.format} · {m.overs} ov
                          </span>
                        </Link>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <StatusBadge status={m.status} />
                        </div>
                      </div>

                      {/* Venue and Date meta */}
                      {(m.venue || m.date) && (
                        <div className="flex items-center gap-2 text-[10.5px] text-slate-400 mb-1 flex-wrap">
                          {m.venue && (
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3 w-3 text-slate-400" />
                              <span className="truncate max-w-[180px]">{m.venue}</span>
                            </span>
                          )}
                          {m.venue && m.date && <span>•</span>}
                          {m.date && (
                            <span className="flex items-center gap-1">
                              <Calendar className="h-3 w-3 text-slate-400" />
                              <span>{fmtDate(m.date)}</span>
                            </span>
                          )}
                        </div>
                      )}

                      {/* Scoreboard Block */}
                      <Link to={`/matches/${m.id}`} className="block">
                        <MatchScoreLine match={m} />
                      </Link>

                      {/* Bottom Action Strip */}
                      <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* Live match indicator / Action */}
                          {isLive && (
                            <Link
                              to={`/matches/${m.id}`}
                              className="btn min-h-[38px] text-xs sm:text-sm !py-2 !px-3.5 font-black bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 hover:from-amber-600 hover:to-orange-600 text-white shadow-2xs flex items-center gap-1.5 rounded-xl border border-amber-400/40"
                            >
                              <Radio className="h-4 w-4 animate-pulse text-amber-100" />
                              <span>Update Match</span>
                            </Link>
                          )}

                          {/* Completed or Abandoned match Scorecard PDF button */}
                          {(isCompleted || isAbandoned) && (
                            <button
                              type="button"
                              onClick={() => nav(`/matches/${m.id}/scorecard`)}
                              className="min-h-[38px] inline-flex items-center gap-1.5 text-xs sm:text-sm font-black text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/80 px-3.5 py-2 rounded-xl transition"
                            >
                              <FileText className="h-4 w-4 text-rose-600" />
                              <span>Scorecard & PDF</span>
                            </button>
                          )}

                          {/* Pending Opponent Approval actions */}
                          {isPending && m.canRespondApproval && (
                            <>
                              <button
                                type="button"
                                disabled={respondBusyId === m.id}
                                onClick={() => setAcceptMatchModal(m)}
                                className="btn btn-green min-h-[38px] text-xs sm:text-sm !py-1.5 !px-3.5 font-bold rounded-xl"
                              >
                                <Check className="h-3.5 w-3.5" /> Accept
                              </button>
                              <button
                                type="button"
                                disabled={respondBusyId === m.id}
                                onClick={() => respondMatchRequest(m.id, 'declined')}
                                className="btn btn-outline min-h-[38px] text-xs sm:text-sm !py-1.5 !px-3.5 font-bold text-red-600 border-red-200 hover:bg-red-50 rounded-xl"
                              >
                                <X className="h-3.5 w-3.5" /> Decline
                              </button>
                            </>
                          )}
                          {isPending && !m.canRespondApproval && (
                            <Link
                              to={`/matches/${m.id}`}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-100/80 border border-amber-300 px-3 py-2 text-xs font-bold text-amber-900"
                            >
                              <Clock className="h-3.5 w-3.5 text-amber-700" />
                              <span>Waiting for {m.awayTeam?.name || 'Opponent'}</span>
                            </Link>
                          )}

                          {/* Declined status note */}
                          {isDeclined && (
                            <span className="inline-flex items-center gap-1.5 rounded-xl bg-rose-100/80 border border-rose-200 px-3 py-2 text-xs font-bold text-rose-800">
                              <X className="h-3.5 w-3.5 text-rose-600" />
                              <span>Opponent declined the match</span>
                            </span>
                          )}

                          {/* Scheduled Match action */}
                          {isScheduled && (
                            <Link
                              to={`/matches/${m.id}`}
                              className="btn btn-outline min-h-[38px] text-xs sm:text-sm !py-2 !px-3.5 font-black text-slate-700 hover:text-emerald-700 flex items-center gap-1.5 rounded-xl"
                            >
                              <span>Enter Match</span> <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          )}
                        </div>

                        {/* Share and Admin controls */}
                        <div className="flex items-center gap-2 ml-auto">
                          <button
                            type="button"
                            onClick={(e) => shareMatchWhatsApp(m, e)}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center p-2 text-emerald-700 hover:bg-emerald-50 rounded-xl transition border border-emerald-200/60"
                            title="Share Match on WhatsApp"
                          >
                            <Share2 className="h-4 w-4" />
                          </button>

                          {canDeleteThisMatch && (
                            <button
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600 transition border border-slate-200/60 hover:border-red-200"
                              onClick={() => setDel(m)}
                              aria-label={`Delete ${m.name}`}
                              title="Delete Match"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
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

      <SubscriptionPlanCard
        features={features}
        user={user}
        externalOpen={upgradeOpen}
        onExternalClose={() => setUpgradeOpen(false)}
        onSubscribed={() => {
          reload();
          setUpgradeOpen(false);
        }}
      />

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
