import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Crosshair, Loader2, Play, Trophy, Undo2, Crown, UserPlus, X, Volume2, VolumeX, Image as ImageIcon, QrCode, FileText, Eye, Check, Clock, ChevronDown, ChevronUp, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api } from '../api.js';
import { useFetch, invalidateCache, seedCache } from '../useFetch.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useMenuConfig } from '../context/MenuConfigContext.jsx';
import { ConfirmDialog, ErrorBox, Modal, SkeletonScorecard, SkeletonList, StatusBadge, TeamLogo, DropdownSelect, fmtDate, notify } from '../components/ui.jsx';
import { BatTable, BowlTable, ExtrasLine, CurrentOverStrip, LastTenBallsStrip, PreviousOversList, ScorecardTabs, teamOf } from '../components/ScoreParts.jsx';
import { isWithinLiveMatchDeleteWindow } from '../engine/scoring.js';
import { useBallQueue } from '../useBallQueue.js';
import { playBallSound, playUndoSound, isSoundEnabled, setSoundEnabled } from '../utils/audio.js';
import { WhatsAppShareButton, generateWhatsAppMessage } from '../components/WhatsAppShare.jsx';
import { downloadScorecardImage } from '../utils/scorecardImage.js';
import { downloadScorecardPDF } from '../utils/scorecardPDF.js';
import { PdfPreviewModal } from '../components/PdfPreviewModal.jsx';
import { downloadMatchPoster } from '../utils/matchPoster.js';
import { QRCodeModal } from '../components/QRCodeModal.jsx';
import { LiveMatchChat } from '../components/LiveMatchChat.jsx';
import { TOURNAMENT_ROUND_OPTIONS } from '../utils/tournamentRounds.js';
import {
  getOfflineMatch,
  getOfflineMatchView,
  recordOfflineBall,
  undoOfflineBall,
  startOfflineSecondInnings,
  finishOfflineMatch,
  deleteOfflineMatch,
  saveOfflineMatch,
  updateOfflineMatchPlayer,
  addOfflineMatchPlayer,
} from '../utils/offlineStorage.js';

const WICKET_LABELS = { bowled: 'Bowled', caught: 'Caught', lbw: 'LBW', runout: 'Run out', stumped: 'Stumped', hitwicket: 'Hit wicket', retiredout: 'Retired out' };
const ALLOWED = {
  none: ['bowled', 'caught', 'lbw', 'runout', 'stumped', 'hitwicket', 'retiredout'],
  wide: ['stumped', 'runout', 'hitwicket', 'retiredout'],
  noball: ['runout', 'retiredout'],
  bye: ['runout', 'stumped', 'retiredout'],
  legbye: ['runout', 'retiredout'],
};
const EXTRA_BUTTONS = [['wide', 'Wide'], ['noball', 'No Ball'], ['bye', 'Bye'], ['legbye', 'Leg Bye']];
const RUN_BUTTONS = [0, 1, 2, 3, 4, 6];
const EXTRA_LABEL = { wide: 'Wide', noball: 'No Ball', bye: 'Bye', legbye: 'Leg Bye' };

function WicketStumpsIcon({ className = 'h-4 w-4 sm:h-[18px] sm:w-[18px] shrink-0' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      {/* Flying bails popping above stumps */}
      <path d="M4.5 7.5L10.5 4.2" stroke="#fde047" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M13.5 4.2L19.5 7.5" stroke="#fde047" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M12 2.8V1.2M8.5 3.6L7.3 2.2M15.5 3.6L16.7 2.2" stroke="#fef08a" strokeWidth="1.4" strokeLinecap="round" />
      {/* Three stumps */}
      <path d="M7 10V21.5M12 9.5V21.5M17 10V21.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function RunOutIcon({ className = 'h-4 w-5 sm:h-[18px] sm:w-[22px] shrink-0' }) {
  return (
    <svg viewBox="0 0 28 24" fill="none" className={className} aria-hidden="true">
      {/* Running batter sprinting toward crease */}
      <circle cx="7.5" cy="4.5" r="2" fill="currentColor" />
      <path d="M7.5 6.8L10 12.2" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M10 12.2L6.2 19M10 12.2L14 15.8L12.5 19.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      {/* Arm stretching bat toward crease */}
      <path d="M8.8 8.6L14.2 10.6L17 8.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      {/* Crease */}
      <path d="M16.5 21H26.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.55" />
      {/* Ball hitting stumps + flying bail */}
      <circle cx="19.2" cy="13.5" r="1.7" fill="#dc2626" />
      <path d="M21.5 10L22.5 21M24.5 9.5L26 21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M20.5 6.8L25.5 4.2" stroke="#f59e0b" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

// Minimal Match Share Dock: WhatsApp icon + Spectator QR icon only
function MatchLiveShareBar({ view, id, onOpenQr }) {
  const handleWhatsApp = () => {
    const text = generateWhatsAppMessage(view);
    const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  return (
    <section className="card p-2.5 border border-slate-200/90 shadow-2xs flex items-center justify-center gap-3">
      <button
        type="button"
        onClick={handleWhatsApp}
        className="inline-flex h-11 w-14 items-center justify-center rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-xs transition active:scale-[0.97]"
        title="Share scorecard on WhatsApp"
        aria-label="Share scorecard on WhatsApp"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
          <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
        </svg>
      </button>

      {!view?.isOffline && (
        <button
          type="button"
          onClick={onOpenQr}
          className="inline-flex h-11 w-14 items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-xs transition active:scale-[0.97]"
          title="Fan Live QR Code"
          aria-label="Fan Live QR Code"
        >
          <QrCode className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
    </section>
  );
}

export default function MatchPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { isSuper } = useAuth();
  const { features } = useMenuConfig() || {};
  const [userLiveUpdates, setUserLiveUpdates] = useState(
    () => typeof window === 'undefined' || localStorage.getItem('cricket_live_updates') !== 'false'
  );
  useEffect(() => {
    const syncPref = () => setUserLiveUpdates(localStorage.getItem('cricket_live_updates') !== 'false');
    window.addEventListener('storage', syncPref);
    window.addEventListener('cricket-live-pref-change', syncPref);
    return () => {
      window.removeEventListener('storage', syncPref);
      window.removeEventListener('cricket-live-pref-change', syncPref);
    };
  }, []);

  const adminLiveEnabled = features?.liveMatchEnabled !== false;
  const liveSyncEnabled = Boolean(adminLiveEnabled && userLiveUpdates);
  const liveSyncInterval = Math.max(1, Math.min(6, Number(features?.liveBallSyncInterval) || 1));

  const isOffline = Boolean(id?.startsWith('offline_'));
  const [offlineView, setOfflineView] = useState(() => (isOffline ? getOfflineMatchView(id) : null));
  useEffect(() => {
    if (isOffline) {
      setOfflineView(getOfflineMatchView(id));
    }
  }, [isOffline, id]);
  const [poll, setPoll] = useState(0);
  const { data: rawServerView, error, loading, reload } = useFetch(
    isOffline ? null : `/matches/${id}`,
    {
      poll,
      revalidate: Boolean(!isOffline && liveSyncEnabled),
    }
  );
  const [onlineView, setOnlineView] = useState(() => rawServerView);
  const [busy, setBusy] = useState(false);
  const [actError, setActError] = useState('');

  useEffect(() => {
    if (actError) notify.error(actError);
  }, [actError]);

  const view = isOffline ? offlineView : (onlineView || rawServerView);
  const setData = isOffline ? setOfflineView : setOnlineView;

  useEffect(() => {
    if (!view) return;
    const st = view?.match?.status;
    if (st === 'pending') {
      setPoll(4000);
    } else if (view.canManage || st === 'completed' || st === 'declined' || st === 'abandoned') {
      setPoll(0);
    } else {
      setPoll(liveSyncEnabled ? 4000 : 0);
    }
  }, [view?.canManage, view?.match?.status, liveSyncEnabled]); // eslint-disable-line react-hooks/exhaustive-deps

  const queueSyncRef = useRef(null);
  useEffect(() => {
    if (!isOffline && rawServerView) {
      if (queueSyncRef.current) queueSyncRef.current(rawServerView);
      else setOnlineView(rawServerView);
    }
  }, [isOffline, rawServerView]);

  // Runs an action (API or offline storage), replaces the view with the updated state.
  const act = async (fn) => {
    setBusy(true);
    setActError('');
    try {
      const res = await fn();
      if (res?.match) {
        if (!isOffline && queueSyncRef.current) queueSyncRef.current(res);
        else setData(res);
      }
      return { ok: true, res };
    } catch (e) {
      setActError(e.message);
      return { ok: false, error: e };
    } finally {
      setBusy(false);
    }
  };

  const onlineQueueProps = useBallQueue({
    matchId: id,
    view,
    setData: setOnlineView,
    setActError,
    liveSyncEnabled,
    syncInterval: liveSyncInterval,
  });
  queueSyncRef.current = onlineQueueProps?.syncServerView;

  const offlineViewRef = useRef(offlineView);
  offlineViewRef.current = offlineView;

  const offlineQueueProps = useMemo(() => {
    if (!isOffline) return null;
    return {
      queue: [],
      syncStatus: 'synced',
      sendBall: (candidate) => {
        const curr = offlineViewRef.current;
        const currIdx = (curr?.match?.currentInnings || 1) - 1;
        const currState = curr?.innings?.[currIdx]?.state;
        if (currState?.completed) return false;
        try {
          const updated = recordOfflineBall(id, candidate);
          offlineViewRef.current = updated;
          setOfflineView(updated);
          return true;
        } catch (e) {
          if (e.message === 'Innings is already complete') return false;
          setActError(e.message);
          return false;
        }
      },
      undoBall: () => {
        try {
          const updated = undoOfflineBall(id);
          offlineViewRef.current = updated;
          setOfflineView(updated);
          return true;
        } catch (e) {
          setActError(e.message);
          return false;
        }
      },
      flushQueue: () => Promise.resolve({ ok: true }),
    };
  }, [isOffline, id]);

  const queueProps = isOffline ? offlineQueueProps : onlineQueueProps;

  if (loading && !view && !isOffline) return <SkeletonScorecard />;
  if (error && !isOffline) return <ErrorBox message={error} onRetry={reload} />;
  if (!view?.match) return <ErrorBox message="Match data not available" onRetry={reload} />;
  const { match } = view;

  let body;
  if (match.status === 'completed' || match.status === 'abandoned') body = <ResultView view={view} />;
  else if (match.status === 'declined') body = <DeclinedView view={view} />;
  else if (match.status === 'pending') body = <PendingApprovalView view={view} act={act} busy={busy} id={id} />;
  else if (match.status === 'scheduled') body = <SetupView view={view} act={act} busy={busy} id={id} />;
  else {
    const inn = view.innings[match.currentInnings - 1];
    if (match.currentInnings === 1 && inn?.state.completed) body = <TargetView view={view} act={act} busy={busy} id={id} queueProps={queueProps} />;
    else body = <LiveView view={view} act={act} busy={busy} id={id} queueProps={queueProps} />;
  }

  return (
    <div className="space-y-2.5 sm:space-y-4">
      <div className="flex items-center gap-2">
        <Link to={match.tournament ? `/tournaments/${match.tournament}` : '/matches'} className="btn btn-ghost !p-1.5 sm:!p-2" aria-label="Back"><ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" /></Link>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-base sm:text-lg font-bold text-slate-900 leading-tight">{match.homeTeam.name} vs {match.awayTeam.name}</h1>
          <p className="text-[11px] sm:text-xs text-slate-500 truncate">{match.format} · {match.overs} overs{match.tournament && match.tournamentRound ? ` · ${match.tournamentRound}` : ''}{match.venue ? ` · ${match.venue}` : ''}{match.date ? ` · ${fmtDate(match.date)}` : ''}</p>
        </div>
        <StatusBadge status={match.status} />
      </div>
      <ErrorBox message={actError} />
      {body}
      {view.canManage && (match.status !== 'completed' || isSuper) && <ManagerTools view={view} act={act} busy={busy} id={id} nav={nav} />}
    </div>
  );
}

const Banner = ({ tone = 'blue', children }) => (
  <div className={`rounded-xl p-4 text-sm font-medium ${tone === 'green' ? 'bg-green-50 text-green-800 ring-1 ring-green-200' : tone === 'amber' ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-300' : tone === 'red' ? 'bg-rose-50 text-rose-800 ring-1 ring-rose-200' : tone === 'slate' ? 'bg-slate-200 text-slate-700' : 'bg-blue-50 text-blue-800 ring-1 ring-blue-200'}`}>{children}</div>
);

// ---------------------------------------------------------------- pending opponent approval
function PendingApprovalView({ view, act, busy, id }) {
  const { match } = view;
  const tossTeam = match.toss.winner === match.homeTeam.id ? match.homeTeam : match.awayTeam;
  const { data: awayData, loading: awayLoading, error: awayErr, reload: reloadAway } = useFetch(
    view.canRespondApproval && match?.awayTeam?.id ? `/teams/${match.awayTeam.id}` : null,
    { useCache: false }
  );
  const [awayIds, setAwayIds] = useState([]);
  const [xiErr, setXiErr] = useState('');
  const awayPlayers = awayData?.players || [];

  useEffect(() => {
    if (awayPlayers.length > 0 && awayIds.length === 0) {
      setAwayIds(awayPlayers.slice(0, XI).map((p) => p.id));
    }
  }, [awayPlayers.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleAwayPlayer = (pid) => {
    setXiErr('');
    setAwayIds((prev) => {
      if (prev.includes(pid)) return prev.filter((x) => x !== pid);
      if (prev.length >= XI) return prev;
      return [...prev, pid];
    });
  };

  const handleConfirmAccept = () => {
    if (awayIds.length !== XI) {
      const msg = `Select ${XI} players for ${match.awayTeam.name} (${awayIds.length}/${XI} selected)`;
      setXiErr(msg);
      notify.error(msg);
      return;
    }
    act(() => api(`/matches/${id}/respond`, { method: 'POST', body: { status: 'accepted', awayPlayerIds: awayIds } }));
  };

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <div className="flex items-center justify-around gap-2 text-center">
          {[match.homeTeam, match.awayTeam].map((t, i) => (
            <div key={t.id} className="flex flex-1 flex-col items-center gap-1">
              <TeamLogo team={t} size={56} />
              <span className="font-semibold text-slate-900">{t.name}</span>
              <span className={`badge ${i === 0 ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>
                {i === 0 ? 'Host / Challenger' : 'Opponent'}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-4 text-center text-sm text-slate-600">
          {tossTeam.name} won the toss and chose to {match.toss.decision} first.
        </p>
      </div>

      {Array.isArray(match.xi?.home) && match.xi.home.length > 0 && (
        <section className="card p-3.5 space-y-2 border border-slate-200/80">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-black text-slate-800">{match.homeTeam.name} · Playing 11</span>
            <span className="badge bg-emerald-100 text-emerald-800 text-[10px] font-bold">{match.xi.home.length} Players</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {match.xi.home.map((p) => (
              <span key={p.id} className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                {p.name}
              </span>
            ))}
          </div>
        </section>
      )}

      {view.canRespondApproval ? (
        <section className="card border-2 border-amber-300 bg-amber-50/70 p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex items-start gap-2.5">
            <Clock className="h-5 w-5 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
            <div>
              <h2 className="font-black text-slate-900 text-sm sm:text-base">
                Match Request from {match.homeTeam.name}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                <strong>{match.homeTeam.name}</strong> has invited <strong>{match.awayTeam.name}</strong> ({match.format} · {match.overs} overs). Choose your <strong>{XI} players</strong> below to accept.
              </p>
            </div>
          </div>

          <ErrorBox message={xiErr || awayErr} onRetry={awayErr ? reloadAway : undefined} />

          <div className="rounded-xl border border-amber-200 bg-white p-3 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-800">{match.awayTeam.name} · Playing 11</span>
              <span className={`badge ${awayIds.length === XI ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                {awayIds.length}/{XI} selected
              </span>
            </div>
            {awayLoading && awayPlayers.length === 0 ? (
              <SkeletonList count={4} />
            ) : (
              <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto">
                {awayPlayers.map((p) => {
                  const checked = awayIds.includes(p.id);
                  const disabled = !checked && awayIds.length >= XI;
                  return (
                    <li key={p.id}>
                      <label className={`flex items-center gap-2.5 py-2 text-xs sm:text-sm ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-pitch-600"
                          checked={checked}
                          disabled={disabled || busy}
                          onChange={() => toggleAwayPlayer(p.id)}
                        />
                        <span className="flex-1 font-medium text-slate-900">{p.name}</span>
                        <span className="text-xs text-slate-500">{p.role}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="button"
              disabled={busy || awayIds.length !== XI}
              onClick={handleConfirmAccept}
              className="btn btn-green flex-1 font-bold text-sm"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Confirm 11 &amp; Accept
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => act(() => api(`/matches/${id}/respond`, { method: 'POST', body: { status: 'declined' } }))}
              className="btn btn-outline flex-1 font-bold text-sm text-red-600 border-red-200 hover:bg-red-50"
            >
              <X className="h-4 w-4" /> Decline Match
            </button>
          </div>
        </section>
      ) : (
        <Banner tone="amber">
          <div className="flex items-start gap-2.5">
            <Clock className="h-5 w-5 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
            <div>
              <p className="font-bold text-amber-950">Upcoming · Waiting for Opponent Approval</p>
              <p className="text-xs text-amber-800 mt-0.5">
                A match request with your Playing 11 has been sent to <strong>{match.awayTeam.name}</strong>. Once they pick their 11 and accept, scoring starts.
              </p>
            </div>
          </div>
        </Banner>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- opponent declined
function DeclinedView({ view }) {
  const { match } = view;
  return (
    <div className="space-y-4">
      <div className="card p-5 text-center space-y-3 border border-rose-200 bg-rose-50/40">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-100 text-rose-600">
          <X className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-black text-slate-900">Opponent Declined the Match</h2>
        <p className="text-xs sm:text-sm text-slate-600 max-w-md mx-auto">
          <strong>{match.awayTeam.name}</strong> declined this match request against <strong>{match.homeTeam.name}</strong>.
        </p>
        <div className="pt-2">
          <Link to="/matches" className="btn btn-outline text-xs font-bold">
            Back to Matches
          </Link>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- scheduled: choose the playing XI
const XI = 11;
let guestSeed = 0;

function SetupView({ view, act, busy, id }) {
  const { match } = view;
  const fixedXI = match.fixedXI !== false;
  const tossTeam = match.toss.winner === match.homeTeam.id ? match.homeTeam : match.awayTeam;
  const [home, setHome] = useState({ ids: [], guests: [] });
  const [away, setAway] = useState({ ids: [], guests: [] });
  const [showSquadEditor, setShowSquadEditor] = useState(fixedXI);
  const [tournamentRound, setTournamentRound] = useState(match.tournamentRound || 'Round 1');
  const autoStartRef = useRef(false);
  useEffect(() => {
    if (match.tournamentRound) setTournamentRound(match.tournamentRound);
  }, [match.tournamentRound]);

  // In default Open Squad mode, skip the 15-player picker screen and start the match directly
  useEffect(() => {
    if (!fixedXI && view.canManage && !match.tournament && !autoStartRef.current) {
      autoStartRef.current = true;
      act(() =>
        api(`/matches/${id}/start`, {
          method: 'POST',
          body: { fixedXI: false, home: { playerIds: [], guests: [] }, away: { playerIds: [], guests: [] } },
        })
      );
    }
  }, [fixedXI, view.canManage, match.tournament, id]); // eslint-disable-line react-hooks/exhaustive-deps

  const count = (v) => v.ids.length + v.guests.length;
  const ready = fixedXI
    ? (count(home) === XI && count(away) === XI)
    : showSquadEditor
    ? (count(home) >= 2 && count(away) >= 2)
    : true;
  const payload = (v) => ({ playerIds: v.ids, guests: v.guests.map(({ name, role }) => ({ name, role })) });

  if (!fixedXI && view.canManage && !match.tournament && busy && !showSquadEditor) {
    return (
      <div className="card p-8 text-center space-y-3">
        <Loader2 className="h-7 w-7 animate-spin text-pitch-600 mx-auto" />
        <p className="text-sm font-bold text-slate-800">Starting match…</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="card p-4">
        <div className="flex items-center justify-around gap-2 text-center">
          {[match.homeTeam, match.awayTeam].map((t, i) => (
            <div key={t.id} className="flex flex-1 flex-col items-center gap-1">
              <TeamLogo team={t} size={56} />
              <span className="font-semibold text-slate-900">{t.name}</span>
              {i === 0 && <span className="badge bg-green-100 text-green-700">Host Team</span>}
            </div>
          ))}
        </div>
        <p className="mt-4 text-center text-sm text-slate-600">{tossTeam.name} won the toss and chose to {match.toss.decision} first.</p>
      </div>

      {view.canManage ? (
        <>
          {fixedXI && (
            <Banner tone="blue">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  Fixed 11 Mode: Choose the playing {XI} for both teams, then start the match. Need someone who is not in the list? Use &quot;Add new player&quot;.
                </span>
                {match.allowUserPlayingXiSetting && (
                  <Link to="/settings" className="text-xs font-bold underline shrink-0">
                    Change in Settings
                  </Link>
                )}
              </div>
            </Banner>
          )}
          {match.tournament && (
            <div className="card p-3.5 border-amber-200 bg-amber-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <span className="text-xs font-black text-amber-900 block">
                  🏆 Tournament Stage / Round
                </span>
                <span className="text-[11px] text-amber-800/80">
                  Confirm match stage before starting ({match.tournamentName || 'Tournament'})
                </span>
              </div>
              <div className="w-full sm:w-56 shrink-0">
                <DropdownSelect
                  value={tournamentRound}
                  onChange={setTournamentRound}
                  options={TOURNAMENT_ROUND_OPTIONS.includes(tournamentRound)
                    ? TOURNAMENT_ROUND_OPTIONS
                    : [tournamentRound, ...TOURNAMENT_ROUND_OPTIONS]}
                  buttonClassName="text-xs font-bold bg-white border-amber-300"
                />
              </div>
            </div>
          )}
          {(fixedXI || showSquadEditor) && (
            <div className="grid gap-3 lg:grid-cols-2">
              <XISide
                team={match.homeTeam}
                editable={view.canEditTeams.home}
                fixedXI={fixedXI}
                presetIds={(match.xi?.home || []).filter((p) => !p.guest && p.id).map((p) => p.id)}
                value={home}
                onChange={setHome}
              />
              <XISide
                team={match.awayTeam}
                editable={view.canEditTeams.away}
                fixedXI={fixedXI}
                presetIds={(match.xi?.away || []).filter((p) => !p.guest && p.id).map((p) => p.id)}
                value={away}
                onChange={setAway}
              />
            </div>
          )}
          <div className="flex items-center gap-2">
            <button className="btn btn-green flex-1" disabled={busy || !ready}
              onClick={() => act(() => api(`/matches/${id}/start`, {
                method: 'POST',
                body: {
                  fixedXI,
                  home: showSquadEditor ? payload(home) : { playerIds: [], guests: [] },
                  away: showSquadEditor ? payload(away) : { playerIds: [], guests: [] },
                  ...(match.tournament ? { tournamentRound } : {}),
                },
              }))}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />} Start Match
            </button>
            {!fixedXI && (
              <button
                type="button"
                onClick={() => setShowSquadEditor((v) => !v)}
                className="btn btn-outline text-xs shrink-0"
              >
                {showSquadEditor ? 'Hide Squad' : 'Edit Squad'}
              </button>
            )}
          </div>
          {!ready && (
            <p className="text-center text-xs text-slate-500">
              {fixedXI
                ? `Select exactly ${XI} players for each team to start (${match.homeTeam.name} ${count(home)}/${XI}, ${match.awayTeam.name} ${count(away)}/${XI}).`
                : `Select at least 2 players for each team to start (${match.homeTeam.name}: ${count(home)}, ${match.awayTeam.name}: ${count(away)}).`}
            </p>
          )}
        </>
      ) : <Banner>This match has not started yet.</Banner>}
    </div>
  );
}

function XISide({ team, editable, fixedXI = true, presetIds = [], value, onChange }) {
  const { data, error, loading, reload } = useFetch(`/teams/${team.id}`);
  const [addOpen, setAddOpen] = useState(false);
  const inited = useRef(false);
  const players = data?.players || [];
  const count = value.ids.length + value.guests.length;

  useEffect(() => {
    if (data && !inited.current) {
      inited.current = true;
      if (data.players.length > 0) {
        const validPreset = (presetIds || []).filter((pid) => data.players.some((p) => p.id === pid));
        const list = validPreset.length > 0
          ? data.players.filter((p) => validPreset.includes(p.id))
          : fixedXI
          ? data.players.slice(0, XI)
          : data.players;
        onChange({ ...value, ids: list.map((p) => p.id) });
      }
    }
  }, [data, fixedXI]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (pid) => {
    if (value.ids.includes(pid)) onChange({ ...value, ids: value.ids.filter((x) => x !== pid) });
    else if (!fixedXI || count < XI) onChange({ ...value, ids: [...value.ids, pid] });
  };
  const removeGuest = (gid) => onChange({ ...value, guests: value.guests.filter((g) => g.id !== gid) });

  const addPlayer = async ({ name, role, jerseyNumber }) => {
    const taken = [...players.map((p) => p.name), ...value.guests.map((g) => g.name)].some((n) => n.toLowerCase() === name.toLowerCase());
    if (taken) throw new Error(`There is already a player named ${name}`);
    if (editable) {
      const res = await api(`/teams/${team.id}/players`, { method: 'POST', body: { name, role, jerseyNumber } });
      await reload();
      if (!fixedXI || count < XI) onChange({ ...value, ids: [...value.ids, res.player.id] });
    } else {
      onChange({ ...value, guests: [...value.guests, { id: `g-${guestSeed++}`, name, role }] });
    }
  };

  return (
    <section className="card p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="font-bold text-slate-900">{team.name}</h2>
        {fixedXI ? (
          <span className={`badge ${count === XI ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-800'}`}>{count}/{XI} selected</span>
        ) : (
          <span className={`badge ${count >= 2 ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-800'}`}>{count} playing (Open)</span>
        )}
      </div>
      {loading && !data ? <SkeletonList count={4} /> : error ? <ErrorBox message={error} onRetry={reload} /> : (
        <>
          <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {players.map((p) => {
              const checked = value.ids.includes(p.id);
              const full = fixedXI && !checked && count >= XI;
              return (
                <li key={p.id}>
                  <label className={`flex items-center gap-3 py-2 text-sm ${full ? 'opacity-50' : 'cursor-pointer'}`}>
                    <input type="checkbox" className="h-4 w-4 accent-pitch-600" checked={checked} disabled={full} onChange={() => toggle(p.id)} />
                    <span className="flex-1 font-medium text-slate-900">{p.name}</span>
                    <span className="text-xs text-slate-500">{p.role}{p.jerseyNumber != null ? ` · #${p.jerseyNumber}` : ''}</span>
                  </label>
                </li>
              );
            })}
            {value.guests.map((g) => (
              <li key={g.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="flex h-4 w-4 items-center justify-center rounded bg-pitch-600 text-white"><UserPlus className="h-3 w-3" aria-hidden /></span>
                <span className="flex-1 font-medium text-slate-900">{g.name} <span className="badge bg-blue-100 text-blue-700">this match only</span></span>
                <span className="text-xs text-slate-500">{g.role}</span>
                <button type="button" onClick={() => removeGuest(g.id)} className="text-slate-400 hover:text-red-600" aria-label={`Remove ${g.name}`}><X className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
          {fixedXI && count >= XI && players.length > XI && <p className="mt-2 text-xs text-slate-500">11 selected. Untick a player to choose someone else.</p>}
          <button type="button" className="btn btn-outline mt-3 w-full" onClick={() => setAddOpen(true)}><UserPlus className="h-4 w-4" /> Add new player</button>
          <p className="mt-1 text-xs text-slate-500">{editable ? `New players are saved into ${team.name}.` : `${team.name} is not your team, so a new player is added for this match only.`}</p>
        </>
      )}
      <AddPlayerModal open={addOpen} onClose={() => setAddOpen(false)} teamName={team.name} onAdd={addPlayer} />
    </section>
  );
}

function AddPlayerModal({ open, onClose, teamName, onAdd, sides, activeSide, onSideChange }) {
  const [f, setF] = useState({ name: '', role: 'Batsman', jersey: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setF({ name: '', role: 'Batsman', jersey: '' }); setErr(''); } }, [open]);
  const submit = async (e) => {
    e.preventDefault();
    if (!f.name.trim()) return setErr('Enter the player name');
    setBusy(true);
    setErr('');
    try {
      await onAdd({ name: f.name.trim(), role: f.role, jerseyNumber: f.jersey === '' ? null : Number(f.jersey) });
      onClose();
    } catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title={`Add player to ${teamName}`} overflowVisible>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <ErrorBox message={err} />
        {Array.isArray(sides) && sides.length === 2 && (
          <div>
            <label className="label">Select Team</label>
            <div className="grid grid-cols-2 gap-2">
              {sides.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => onSideChange?.(s.key)}
                  className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                    activeSide === s.key
                      ? 'border-pitch-600 bg-pitch-50 text-pitch-900 ring-1 ring-pitch-500'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <div><label className="label" htmlFor="np-name">Player name <span className="text-red-500">*</span></label><input id="np-name" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={60} /></div>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="np-role">Role</label>
            <DropdownSelect id="np-role" value={f.role} onChange={(v) => setF({ ...f, role: v })} options={['Batsman', 'Bowler', 'All-rounder', 'Wicket Keeper']} />
          </div>
          <div><label className="label" htmlFor="np-jersey">Jersey no (optional)</label><input id="np-jersey" inputMode="numeric" className="input" value={f.jersey} onChange={(e) => setF({ ...f, jersey: e.target.value.replace(/\D/g, '') })} /></div>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Add player</button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- target page
function TargetView({ view, act, busy, id, queueProps }) {
  const { match } = view;
  const first = view.innings[0];
  const s = first.state;
  const battedFirst = teamOf(view, first.battingTeam);
  const chasing = teamOf(view, first.bowlingTeam);
  const target = s.runs + 1;
  const [undoOpen, setUndoOpen] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const [syncWaitMsg, setSyncWaitMsg] = useState('');

  const handleStartSecondInnings = async () => {
    if (view.isOffline) {
      await act(() => startOfflineSecondInnings(id));
      return;
    }

    if (queueProps?.liveSyncEnabled === false && queueProps?.startSecondInningsLocally) {
      queueProps.startSecondInningsLocally();
      return;
    }

    setContinuing(true);
    setSyncWaitMsg('');
    try {
      if (queueProps?.flushQueue) {
        const synced = await queueProps.flushQueue();
        if (!synced?.ok) {
          setSyncWaitMsg(synced?.error || 'Could not start 2nd innings. Please try again.');
          return;
        }
      }
      await act(() => api(`/matches/${id}/continue`, { method: 'POST' }));
    } finally {
      setContinuing(false);
    }
  };

  return (
    <div className="mx-auto max-w-md space-y-4">
      <div className="rounded-2xl bg-gradient-to-b from-navy-900 to-navy-700 p-5 text-center text-white">
        <p className="text-sm text-slate-300">{battedFirst.name} finished on</p>
        <p className="text-3xl font-extrabold">{s.runs}/{s.wickets} <span className="text-base font-medium text-slate-300">({s.overs} ov)</span></p>
      </div>
      <div className="card p-6 text-center">
        <Crosshair className="mx-auto h-9 w-9 text-pitch-600" aria-hidden />
        <p className="mt-1 text-lg font-bold text-slate-900">Target</p>
        <p className="text-6xl font-extrabold text-slate-900">{target}</p>
        <p className="text-lg font-semibold text-slate-700">Runs</p>
        <p className="mt-3 text-slate-600"><span className="font-semibold">{chasing.name}</span> need {target} runs in {match.overs} overs</p>

        {syncWaitMsg && (
          <p className="mt-2 text-xs font-semibold text-amber-700">{syncWaitMsg}</p>
        )}

        {view.canManage ? (
          <>
            <button
              className="btn btn-green mt-5 w-full text-base font-bold shadow-md"
              disabled={busy || continuing}
              onClick={handleStartSecondInnings}
            >
              {continuing || busy ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  <span>Starting 2nd Innings…</span>
                </>
              ) : (
                <>
                  <Play className="h-5 w-5" />
                  <span>Start 2nd Innings</span>
                </>
              )}
            </button>
            <button className="btn btn-ghost mt-2 w-full" disabled={continuing || busy} onClick={() => setUndoOpen(true)}><Undo2 className="h-4 w-4" /> Undo last ball</button>
          </>
        ) : <p className="mt-4 text-sm text-slate-500">Waiting for the second innings to start.</p>}
      </div>
      <ConfirmDialog open={undoOpen} title="Undo last ball?" message="The last ball of the first innings will be removed. This is recorded in the audit log." confirmLabel="Undo last ball" busy={busy}
        onCancel={() => setUndoOpen(false)} onConfirm={async () => {
          setUndoOpen(false);
          playUndoSound();
          if (queueProps?.undoBall) {
            await queueProps.undoBall();
          } else {
            await act(() => api(`/matches/${id}/balls/last`, { method: 'DELETE' }));
          }
        }} />
      <ScorecardTabs view={view} />
    </div>
  );
}

// ---------------------------------------------------------------- live scoring
function LiveView({ view, act, busy, id, queueProps }) {
  const { match } = view;
  const inn = view.innings[match.currentInnings - 1];
  const st = inn.state;
  const batting = teamOf(view, inn.battingTeam);
  const bowling = teamOf(view, inn.bowlingTeam);
  const manage = view.canManage;
  const { t } = useTranslation();
  const { queue, syncStatus, sendBall, undoBall } = queueProps || { queue: [], syncStatus: 'synced', sendBall: () => {}, undoBall: () => {} };

  const [extra, setExtra] = useState(null);
  const [extraRuns, setExtraRuns] = useState(0); // runs on a wide / no ball / bye / leg bye ball, chosen before confirming
  const [wicketType, setWicketType] = useState(null); // 'runout' when opened from the Run Out button
  const [sel, setSel] = useState({ striker: '', nonStriker: '', bowler: '' });
  const [wicketOpen, setWicketOpen] = useState(false);
  const [undoOpen, setUndoOpen] = useState(false);
  const [endOpen, setEndOpen] = useState(false);
  const [endForce, setEndForce] = useState(false);
  const [tieWinner, setTieWinner] = useState('');
  const [tieDecision, setTieDecision] = useState('draw');
  const [showCard, setShowCard] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isSoundEnabled());
  const [qrOpen, setQrOpen] = useState(false);
  const [addPlayerSide, setAddPlayerSide] = useState(null); // null | 'home' | 'away'
  const [editingPlayer, setEditingPlayer] = useState(null);
  const [strikeSwapped, setStrikeSwapped] = useState(false);
  const [changingBowler, setChangingBowler] = useState(false);
  const [bowlerOverride, setBowlerOverride] = useState('');
  const [changingBatter, setChangingBatter] = useState(null); // null | 'striker' | 'nonStriker'
  const [strikerOverride, setStrikerOverride] = useState('');
  const [nonStrikerOverride, setNonStrikerOverride] = useState('');
  const [scoreboardExpanded, setScoreboardExpanded] = useState(true);
  const [oversExpanded, setOversExpanded] = useState(false);
  const [dismissedPromptKey, setDismissedPromptKey] = useState('');
  const [manualPickerOpen, setManualPickerOpen] = useState(false);
  const [xiModalSide, setXiModalSide] = useState(null); // null | 'home' | 'away'
  const [undoSavedSel, setUndoSavedSel] = useState(null);
  const canAddSquadPlayer = Boolean(manage && !st.completed);
  const canChangePlayingXI = Boolean(manage && !st.completed && !view.isOffline);
  const battingSide = inn.battingTeam === match.homeTeam.id ? 'home' : 'away';
  const bowlingSide = battingSide === 'home' ? 'away' : 'home';

  useEffect(() => {
    setUndoSavedSel(null);
  }, [match.currentInnings]);

  useEffect(() => {
    setStrikeSwapped(false);
    setChangingBowler(false);
    setBowlerOverride('');
    setChangingBatter(null);
    setStrikerOverride('');
    setNonStrikerOverride('');
    setManualPickerOpen(false);
  }, [match.currentInnings, st.balls.length, st.striker, st.nonStriker]);

  useEffect(() => {
    const validIds = new Set([...(match.xi?.home || []), ...(match.xi?.away || [])].map((p) => p.id));
    setSel((prev) => {
      const nextS = prev.striker && validIds.has(prev.striker) ? prev.striker : '';
      const nextNS = prev.nonStriker && validIds.has(prev.nonStriker) ? prev.nonStriker : '';
      const nextB = prev.bowler && validIds.has(prev.bowler) ? prev.bowler : '';
      if (nextS === prev.striker && nextNS === prev.nonStriker && nextB === prev.bowler) return prev;
      return { striker: nextS, nonStriker: nextNS, bowler: nextB };
    });
  }, [match.xi]);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setSoundEnabled(next);
  };

  const baseStriker = strikerOverride || st.striker || sel.striker;
  const baseNonStriker = nonStrikerOverride || st.nonStriker || sel.nonStriker;
  const striker = strikeSwapped && baseStriker && baseNonStriker ? baseNonStriker : baseStriker;
  const nonStriker = strikeSwapped && baseStriker && baseNonStriker ? baseStriker : baseNonStriker;
  const bowler = bowlerOverride || st.bowler || sel.bowler;
  const nameOf = (list, pid) => (list || []).find((p) => p.id === pid)?.name;
  const ready = !st.completed && striker && nonStriker && bowler && striker !== nonStriker;
  const hasBalls = st.balls.length > 0;
  const needsSelectionPrompt = Boolean(manage && !st.completed && !ready);
  const selectionPromptKey = needsSelectionPrompt
    ? `${inn.number}:${st.balls.length}:${st.striker || '_'}:${st.nonStriker || '_'}:${st.bowler || '_'}`
    : '';
  const anotherModalBlocking = Boolean(
    wicketOpen || undoOpen || endOpen || editingPlayer || addPlayerSide || qrOpen || xiModalSide
  );
  const isMandatorySelection = Boolean(needsSelectionPrompt && !changingBowler && !changingBatter);
  const playerModalOpen =
    Boolean(manage && !st.completed && !anotherModalBlocking) &&
    (Boolean(changingBowler || changingBatter) ||
      isMandatorySelection ||
      (needsSelectionPrompt && (manualPickerOpen || dismissedPromptKey !== selectionPromptKey)));

  const promptTitle = changingBatter
    ? 'Change Batter (Injury / Replace)'
    : changingBowler
    ? 'Change Bowler'
    : !hasBalls
    ? 'Select Opening Players'
    : !st.bowler && (!st.striker || !st.nonStriker)
    ? `Select Next Batter & Bowler (Over ${st.currentOver + 1})`
    : !st.bowler
    ? `Select Next Bowler (Over ${st.currentOver + 1})`
    : 'Select Next Batter';

  // Fixed-height Batters at crease: keep "-" placeholder rows before selection so scoreboard never jumps
  const displayBatters = useMemo(() => {
    const buildBatterRow = (pid, onStrike, fallbackName) => {
      const existing = st.battingCard.find((b) => b.id === pid && !b.out);
      if (existing) return { ...existing, onStrike };
      const pName = nameOf(st.availableBatters, pid) || nameOf(batting?.players, pid) || fallbackName;
      return {
        id: pid,
        name: pName,
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        strikeRate: 0,
        onStrike,
        out: false,
      };
    };

    const rows = [];
    if (striker) {
      rows.push(buildBatterRow(striker, true, 'Striker'));
    } else if (!st.completed) {
      rows.push({ id: '_ph_striker', name: '-', isPlaceholder: true });
    }

    if (nonStriker && nonStriker !== striker) {
      rows.push(buildBatterRow(nonStriker, false, 'Non-striker'));
    } else if (!st.completed) {
      rows.push({ id: '_ph_nonstriker', name: '-', isPlaceholder: true });
    }
    return rows;
  }, [striker, nonStriker, st.completed, st.battingCard, st.availableBatters, batting?.players]);

  // Fixed-height Active Bowler: keep "-" placeholder row before selection so scoreboard never jumps
  const displayBowlingCard = useMemo(() => {
    if (!bowler) {
      return st.completed ? [] : [{ id: '_ph_bowler', name: '-', isPlaceholder: true }];
    }
    const existing = st.bowlingCard.find((b) => b.id === bowler);
    if (existing) {
      return [existing];
    }
    const bName = (bowler === st.bowler ? st.bowlerName : '') || nameOf(st.eligibleBowlers, bowler) || nameOf(bowling?.players, bowler) || 'Bowler';
    return [{
      id: bowler,
      name: bName,
      overs: '0.0',
      maidens: 0,
      runs: 0,
      wickets: 0,
      economy: 0,
    }];
  }, [bowler, st.completed, st.bowlingCard, st.bowlerName, st.eligibleBowlers, bowling?.players]);
  const rrr = st.target != null && st.ballsRemaining > 0 ? ((st.runsRequired / st.ballsRemaining) * 6).toFixed(2) : null;
  const firstInnings = view.innings[0]?.state;
  const isTied = match.currentInnings === 2 && firstInnings && st.runs === firstInnings.runs;
  const needsTieWinner = isTied && tieDecision === 'super_over';

  const send = (runs, wicket, ex = extra) => {
    const allowBowlerChange = Boolean(bowlerOverride && st.bowler && bowlerOverride !== st.bowler);
    const allowBatterChange = Boolean(
      (strikerOverride && st.striker && strikerOverride !== st.striker) ||
      (nonStrikerOverride && st.nonStriker && nonStrikerOverride !== st.nonStriker)
    );
    const candidate = {
      striker,
      nonStriker,
      bowler,
      runs,
      extra: ex,
      wicket: wicket || null,
      ...(allowBowlerChange ? { allowBowlerChange: true } : {}),
      ...(allowBatterChange ? { allowBatterChange: true } : {}),
    };
    const accepted = sendBall(candidate);
    if (!accepted) return false;
    playBallSound(candidate);
    setExtra(null);
    setExtraRuns(0);
    setStrikeSwapped(false);
    setChangingBowler(false);
    setBowlerOverride('');
    setChangingBatter(null);
    setStrikerOverride('');
    setNonStrikerOverride('');
    setSel({ striker: '', nonStriker: '', bowler: '' });
    setUndoSavedSel(null);
    return true;
  };

  const handleUndo = async () => {
    setUndoOpen(false);
    const prevBall = st.balls?.[st.balls.length - 1];
    const saved = {
      striker: striker || prevBall?.striker || '',
      nonStriker: nonStriker || prevBall?.nonStriker || '',
      bowler: bowler || prevBall?.bowler || '',
    };
    setUndoSavedSel(saved);
    playUndoSound();
    const res = await undoBall();
    if (res === false || res?.ok === false) setUndoSavedSel(null);
  };

  const batterOptions = (exclude) => st.availableBatters.filter((p) => p.id !== exclude);

  const endMatch = async () => {
    const winnerToSend = isTied && tieDecision === 'super_over' ? tieWinner : undefined;
    const r = await act(async () => {
      if (view.isOffline) {
        return finishOfflineMatch(id, { tieBreakWinner: winnerToSend });
      }
      if (queueProps && (queueProps.liveSyncEnabled === false || queueProps.hasLocalFlow) && queueProps.completeMatchLocally) {
        return queueProps.completeMatchLocally({ force: endForce || undefined, tieBreakWinner: winnerToSend });
      }
      if (queueProps?.flushQueue) {
        const synced = await queueProps.flushQueue();
        if (!synced?.ok) {
          throw new Error(synced?.error || 'Could not finish match. Please try again.');
        }
      }
      return api(`/matches/${id}/finish`, { method: 'POST', body: { force: endForce || undefined, tieBreakWinner: winnerToSend } });
    });
    setEndOpen(false);
    if (r.ok && !view.isOffline && r.res?.match?.id) {
      seedCache(`/matches/${id}`, r.res);
      invalidateCache(['/matches', '/stats', '/tournaments', '/teams']);
    }
    if (!r.ok && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openPlayerEditor = (p, kind) => {
    if (!manage || st.completed || p.isPlaceholder) return;
    const allXi = [...(match.xi?.home || []), ...(match.xi?.away || []), ...(batting?.players || []), ...(bowling?.players || [])];
    const xiEntry = allXi.find((x) => (x.id || x.player) === p.id);
    const slotKey =
      kind === 'bowler'
        ? 'bowler'
        : p.id === striker
        ? 'striker'
        : p.id === nonStriker
        ? 'nonStriker'
        : null;
    const isUnbowledSelection =
      (slotKey === 'striker' && !st.striker && p.id === sel.striker) ||
      (slotKey === 'nonStriker' && !st.nonStriker && p.id === sel.nonStriker) ||
      (slotKey === 'bowler' && !st.bowler && p.id === sel.bowler);

    setEditingPlayer({
      id: p.id,
      name: xiEntry?.name || p.name,
      role: xiEntry?.role || 'Batsman',
      jerseyNumber: xiEntry?.jerseyNumber ?? '',
      kind,
      slotKey,
      isUnbowledSelection,
    });
  };

  return (
    <div className="space-y-2.5 sm:space-y-3.5">
      {/* ─── Compact Live Scoreboard (One-Screen Ready) ─── */}
      <section className="overflow-hidden rounded-2xl bg-navy-900 text-white shadow-md">
        <div className="flex items-center justify-between gap-2 bg-navy-950 px-3 py-1.5 text-xs sm:text-sm">
          <span className="text-slate-300 font-medium truncate">
            Innings {inn.number} ·{' '}
            {canChangePlayingXI ? (
              <button
                type="button"
                onClick={() => setXiModalSide(bowlingSide)}
                className="font-bold text-white hover:text-amber-300 underline decoration-white/30 underline-offset-2 transition cursor-pointer"
                title={`Change Playing 11 for ${bowling.name}`}
              >
                {bowling.name}
              </button>
            ) : (
              bowling.name
            )}{' '}
            bowling
          </span>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {canChangePlayingXI && (
              <button
                type="button"
                onClick={() => setXiModalSide(battingSide)}
                className="inline-flex items-center gap-1 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 px-2 py-0.5 text-[10.5px] sm:text-xs font-bold text-amber-200 transition cursor-pointer"
                title="Change Playing 11 (swap unused player with squad bench)"
              >
                <Users className="h-3 w-3 text-amber-300 shrink-0" />
                <span>Playing 11</span>
              </button>
            )}
            {!view.isOffline && queueProps?.liveSyncEnabled && syncStatus === 'error' && queue.length > 0 && (
              <button
                type="button"
                onClick={() => queueProps?.flushQueue?.()}
                className="inline-flex items-center gap-1 rounded-full bg-rose-500/25 hover:bg-rose-500/40 px-2 py-0.5 text-[11px] text-rose-200 cursor-pointer"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={toggleSound}
              className={`p-1 rounded-md transition ${soundOn ? 'text-pitch-400 hover:bg-white/10' : 'text-slate-500 hover:bg-white/10'}`}
              title={soundOn ? 'Mute sounds' : 'Enable sounds'}
              aria-label={soundOn ? 'Mute sounds' : 'Enable sounds'}
            >
              {soundOn ? <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" /> : <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4" />}
            </button>
            {view.isOffline || !queueProps?.liveSyncEnabled ? (
              <span className="rounded-full bg-white/10 text-slate-200 border border-white/15 text-[10px] sm:text-xs font-semibold py-0.5 px-2">
                Offline
              </span>
            ) : (
              <span className="badge bg-red-600 text-white text-[10px] sm:text-xs py-0.5 px-2">
                <span className="mr-1 h-1.5 w-1.5 animate-pulse rounded-full bg-white" />LIVE
              </span>
            )}
          </div>
        </div>
        <div className="space-y-1.5 p-2.5 sm:p-3.5">
          <div className="flex items-end justify-between gap-2">
            <div className="min-w-0">
              {canChangePlayingXI ? (
                <button
                  type="button"
                  onClick={() => setXiModalSide(battingSide)}
                  className="group flex flex-wrap items-center gap-1.5 text-left rounded-lg px-1 -mx-1 py-0.5 hover:bg-white/10 transition cursor-pointer"
                  title={`Tap to change Playing 11 for ${batting.name}`}
                >
                  <TeamLogo team={batting} size={24} />
                  <h2 className="text-sm sm:text-base font-bold leading-tight truncate group-hover:text-amber-200 transition">{batting.name}</h2>
                  {batting.id === match.homeTeam.id && <span className="badge bg-pitch-600/30 text-pitch-400 text-[9.5px] py-0.2 px-1.5">Your team</span>}
                  <span className="rounded-md bg-white/10 border border-white/15 px-1.5 py-0.2 text-[9.5px] font-bold text-slate-200 group-hover:border-amber-300/50 group-hover:text-amber-200">
                    Change XI
                  </span>
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  <TeamLogo team={batting} size={24} /><h2 className="text-sm sm:text-base font-bold leading-tight truncate">{batting.name}</h2>
                  {batting.id === match.homeTeam.id && <span className="badge bg-pitch-600/30 text-pitch-400 text-[9.5px] py-0.2 px-1.5">Your team</span>}
                </div>
              )}
              <p className="mt-0.5 text-2xl sm:text-3xl font-black tracking-tight">{st.runs}/{st.wickets} <span className="text-sm sm:text-base font-medium text-slate-300">({st.overs} ov)</span></p>
            </div>
            <div className="text-right text-[11px] sm:text-xs text-slate-300 shrink-0">
              {st.completed ? <p className="font-semibold text-white">Innings complete</p> : <p className="text-xs sm:text-sm font-bold text-white">Over {Math.min(st.currentOver + 1, st.maxOvers)} of {st.maxOvers}</p>}
              <p>RR <span className="font-semibold text-white">{st.runRate.toFixed(2)}</span> · {st.ballsRemaining}b left</p>
            </div>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Overs completed" aria-valuemin={0} aria-valuemax={st.maxOvers * 6} aria-valuenow={st.legalBalls}>
            <div className="h-full rounded-full bg-pitch-500" style={{ width: `${Math.min(100, (st.legalBalls / (st.maxOvers * 6)) * 100)}%` }} />
          </div>

          {st.target != null && (
            <p className="rounded-lg bg-white/10 px-2.5 py-1 text-xs sm:text-sm">
              Target <span className="font-bold">{st.target}</span> · need <span className="font-bold text-pitch-400">{st.runsRequired}</span> from <span className="font-bold">{st.ballsRemaining}</span> balls{rrr && <> · RRR <span className="font-bold">{rrr}</span></>}
            </p>
          )}

          {/* Collapsible Batters · Bowler · Current Over Header */}
          <button
            type="button"
            onClick={() => setScoreboardExpanded((v) => !v)}
            className="w-full flex items-center justify-between gap-2 rounded-lg bg-white/8 hover:bg-white/12 px-2.5 py-1 text-[11px] font-bold text-slate-200 transition cursor-pointer"
          >
            <span className="truncate">
              Live Match Details · Batters · Bowler · Over
            </span>
            {scoreboardExpanded ? (
              <ChevronUp className="h-4 w-4 text-pitch-300 shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 text-pitch-300 shrink-0" />
            )}
          </button>

          {scoreboardExpanded && (
            <div className="space-y-1.5">
              {/* Batters at crease (shows immediately upon choosing, before first ball!) */}
              {displayBatters.length > 0 && (
                <BatTable
                  dark
                  state={{ ...st, battingCard: displayBatters }}
                  onEditPlayer={manage && !st.completed ? openPlayerEditor : undefined}
                />
              )}

              {/* Active Bowler (shows immediately upon choosing, before first ball!) */}
              {displayBowlingCard.length > 0 && (
                <BowlTable
                  dark
                  state={{ ...st, bowler: bowler, bowlingCard: displayBowlingCard }}
                  onEditPlayer={manage && !st.completed ? openPlayerEditor : undefined}
                />
              )}

              {/* Current Over Balls Strip */}
              <CurrentOverStrip dark state={st} />
            </div>
          )}
        </div>
      </section>

      {manage && !st.completed && (
        <>
          {ready && (
            <>
              {/* ─── Compact Quick Action Controls Pill ─── */}
              <div className="rounded-xl bg-blue-50/90 border border-blue-200/70 px-2.5 py-1.5 text-xs text-blue-950 font-medium shadow-2xs space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold shrink-0">Ov {st.currentOver + 1}.{(st.legalBalls % 6) + 1}</span>
                  <span className="truncate text-right text-[11.5px]">
                    <strong className="text-pitch-700">{nameOf(st.battingCard, striker) || nameOf(st.availableBatters, striker)}*</strong> vs {(bowler === st.bowler ? st.bowlerName : '') || nameOf(st.eligibleBowlers, bowler) || nameOf(bowling?.players, bowler)}
                  </span>
                </div>
                <div className={`grid gap-1.5 ${canAddSquadPlayer && hasBalls ? 'grid-cols-4' : 'grid-cols-3'}`}>
                  <button
                    type="button"
                    onClick={() => setStrikeSwapped((v) => !v)}
                    className={`rounded-lg border py-1 px-1 text-[10.5px] font-bold text-center transition active:scale-95 ${
                      strikeSwapped ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                    title="Swap striker & non-striker"
                  >
                    ⇄ Swap
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChangingBowler(false);
                      setChangingBatter((v) => (v ? null : 'striker'));
                    }}
                    className={`rounded-lg border py-1 px-1 text-[10.5px] font-bold text-center transition active:scale-95 truncate ${
                      changingBatter ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                    title="Replace striker/non-striker (Injury / Sub)"
                  >
                    Change Batter
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChangingBatter(null);
                      setDismissedPromptKey('');
                      setManualPickerOpen(true);
                      if (!st.bowler) {
                        setSel((prev) => ({ ...prev, bowler: '' }));
                      } else {
                        setChangingBowler(true);
                      }
                    }}
                    className={`rounded-lg border py-1 px-1 text-[10.5px] font-bold text-center transition active:scale-95 truncate ${
                      changingBowler ? 'bg-amber-100 text-amber-900 border-amber-300' : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                    }`}
                    title="Change bowler"
                  >
                    Change Bowler
                  </button>
                  {canAddSquadPlayer && hasBalls && (
                    <button
                      type="button"
                      onClick={() => setAddPlayerSide(battingSide)}
                      className="rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 py-1 px-1 text-[10.5px] font-bold text-center transition active:scale-95 truncate"
                      title="Add player to squad"
                    >
                      + Player
                    </button>
                  )}
                </div>
              </div>

              {/* ─── Stable Scoring Keypad (Shown only after players are confirmed) ─── */}
              <section className="card space-y-2 p-2.5 sm:p-3 shadow-xs touch-manipulation select-none" aria-label="Scoring controls">
                <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                  {EXTRA_BUTTONS.map(([v, label]) => (
                    <button key={v} type="button" aria-pressed={extra === v} onClick={() => { setExtra(extra === v ? null : v); setExtraRuns(0); }}
                      className={`btn transition-none touch-manipulation select-none !py-2 !px-1 text-xs sm:text-sm font-bold rounded-xl ${extra === v ? 'bg-amber-400 text-amber-950 ring-2 ring-amber-500' : 'bg-slate-100 text-slate-800 hover:bg-slate-200'}`}>{label}</button>
                  ))}
                </div>

                {extra ? (
                  <div className="space-y-2.5 rounded-xl bg-amber-50 p-2.5 ring-1 ring-amber-200">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs sm:text-sm font-semibold text-amber-900">
                        {EXTRA_LABEL[extra]}: runs scored {(extra === 'wide' || extra === 'noball') && <span className="font-normal">(+1 extra auto)</span>}
                      </p>
                      <button
                        type="button"
                        onClick={() => { setExtra(null); setExtraRuns(0); }}
                        className="inline-flex items-center gap-1 rounded-lg bg-white border border-amber-300 px-2 py-1 text-[11px] font-bold text-amber-900 hover:bg-amber-100 transition active:scale-95 shrink-0"
                      >
                        <ArrowLeft className="h-3 w-3" /> Back
                      </button>
                    </div>
                    <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
                      {RUN_BUTTONS.map((r) => (
                        <button key={r} type="button" aria-pressed={extraRuns === r} onClick={() => setExtraRuns(r)}
                          className={`btn transition-none touch-manipulation select-none !px-0 !py-2 text-base font-black rounded-xl ${extraRuns === r ? 'bg-amber-500 text-amber-950 ring-2 ring-amber-700' : 'bg-white text-slate-800 ring-1 ring-slate-300 hover:bg-slate-50'}`}>{r}</button>
                      ))}
                    </div>
                    <p className="text-center text-xs font-medium text-amber-900">
                      {EXTRA_LABEL[extra]}{extraRuns ? ` + ${extraRuns} run${extraRuns > 1 ? 's' : ''}` : ''} = <span className="font-bold">{extraRuns + (extra === 'wide' || extra === 'noball' ? 1 : 0)} for the team</span>
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => send(extraRuns, null)} className="btn transition-none touch-manipulation select-none btn-green !py-2 text-xs sm:text-sm font-bold">Add this ball</button>
                      <button type="button" onClick={() => { setWicketType('runout'); setWicketOpen(true); }} className="btn transition-none touch-manipulation select-none btn-danger !py-2 text-xs sm:text-sm font-bold">+ Run out / Wicket</button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
                    {RUN_BUTTONS.map((r) => (
                      <button key={r} type="button" onClick={() => send(r)}
                        className={`btn transition-none touch-manipulation select-none !px-0 !py-2.5 sm:!py-3 text-lg font-black rounded-xl ${r === 4 ? 'bg-blue-600 text-white hover:bg-blue-700' : r === 6 ? 'bg-pitch-600 text-white hover:bg-pitch-700' : 'bg-navy-800 text-white hover:bg-navy-700'}`}>
                        {r}
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  <button type="button" onClick={() => { setWicketType(null); setWicketOpen(true); }} className="btn transition-none touch-manipulation select-none btn-danger !py-2 text-xs sm:text-sm font-bold">
                    <WicketStumpsIcon />
                    <span>{t('scoring.wicket')}</span>
                  </button>
                  <button type="button" onClick={() => { setWicketType('runout'); setWicketOpen(true); }} className="btn transition-none touch-manipulation select-none border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 !py-2 text-xs sm:text-sm font-bold">
                    <RunOutIcon />
                    <span>{t('scoring.runOut')}</span>
                  </button>
                  <button type="button" disabled={busy || (!hasBalls && queue.length === 0)} onClick={() => setUndoOpen(true)} className="btn transition-none touch-manipulation select-none btn-outline !py-2 text-xs sm:text-sm font-bold relative">
                    <Undo2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    <span>{t('scoring.undo')}</span>
                    {queue.length > 0 && (
                      <span className="ml-1 rounded-full bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-bold text-amber-700 animate-pulse">
                        {queue.length}
                      </span>
                    )}
                  </button>
                </div>
              </section>
            </>
          )}

          {/* ─── Last 10 Balls Strip (Always visible once balls are bowled) ─── */}
          {hasBalls && <LastTenBallsStrip state={st} />}

          {/* ─── Match History & Previous Overs (Collapsible with side arrow) ─── */}
          {hasBalls && (
            <section className="card p-2.5 sm:p-3 space-y-1.5">
              <button
                type="button"
                onClick={() => setOversExpanded((v) => !v)}
                className="w-full flex items-center justify-between gap-2 text-left text-xs font-extrabold text-slate-800 cursor-pointer"
              >
                <span>Overs &amp; Extras ({st.extras?.total || 0} ext)</span>
                {oversExpanded ? (
                  <ChevronUp className="h-4 w-4 text-slate-500 shrink-0" />
                ) : (
                  <ChevronDown className="h-4 w-4 text-slate-500 shrink-0" />
                )}
              </button>
              {oversExpanded && (
                <div className="pt-1 border-t border-slate-100 space-y-1.5">
                  <ExtrasLine state={st} />
                  <PreviousOversList state={st} />
                </div>
              )}
            </section>
          )}
        </>
      )}

      {manage && st.completed && match.currentInnings === 2 && (
        isTied ? (
          <section className="card space-y-4 border-2 border-amber-500 bg-amber-50/50 p-5 shadow-sm">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-xl text-white">
                🤝
              </span>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Match Tied! Scores are Level</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Both teams completed their innings on <strong className="text-slate-900">{st.runs} runs</strong>. Choose how you want to settle the match result:
                </p>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-amber-200">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className={`flex cursor-pointer flex-col rounded-xl border-2 p-3 transition ${tieDecision === 'draw' ? 'border-blue-600 bg-blue-50/80 shadow-sm' : 'border-slate-200 bg-white hover:bg-slate-50'}`}>
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="tie_opt"
                      className="accent-blue-600"
                      checked={tieDecision === 'draw'}
                      onChange={() => { setTieDecision('draw'); setTieWinner(''); }}
                    />
                    <span className="font-bold text-sm text-slate-900">🤝 Declare Match Drawn / Tied</span>
                  </div>
                  <span className="text-xs text-slate-500 mt-1 pl-6">
                    Declare match as an official Draw / Tie with equal points.
                  </span>
                </label>

                <label className={`flex cursor-pointer flex-col rounded-xl border-2 p-3 transition ${tieDecision === 'super_over' ? 'border-amber-600 bg-amber-100/70 shadow-sm' : 'border-slate-200 bg-white hover:bg-slate-50'}`}>
                  <div className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="tie_opt"
                      className="accent-amber-600"
                      checked={tieDecision === 'super_over'}
                      onChange={() => setTieDecision('super_over')}
                    />
                    <span className="font-bold text-sm text-slate-900">⚡ Decide via Super Over</span>
                  </div>
                  <span className="text-xs text-slate-500 mt-1 pl-6">
                    Play a Super Over and select the winning team below.
                  </span>
                </label>
              </div>

              {tieDecision === 'super_over' && (
                <div className="rounded-xl border border-amber-300 bg-white p-3.5 space-y-2">
                  <label className="label font-bold text-slate-900">
                    Who won the Super Over?
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {[match.homeTeam, match.awayTeam].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTieWinner(t.id)}
                        className={`btn text-xs font-bold py-2.5 transition ${tieWinner === t.id ? 'btn-green ring-2 ring-emerald-500' : 'btn-outline text-slate-700 hover:bg-slate-100'}`}
                      >
                        🏆 {t.name}
                      </button>
                    ))}
                  </div>
                  {!tieWinner && (
                    <p className="text-xs text-amber-700 font-medium">Please select which team won the Super Over before finishing.</p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-2">
                <button
                  className="btn btn-green font-bold"
                  disabled={busy || (tieDecision === 'super_over' && !tieWinner)}
                  onClick={() => { setEndForce(false); setEndOpen(true); }}
                >
                  <Trophy className="h-4 w-4" /> Finish & Publish Result
                </button>
                <button className="btn btn-outline" disabled={busy || !hasBalls} onClick={() => setUndoOpen(true)}>
                  <Undo2 className="h-4 w-4" /> Undo Last Ball
                </button>
              </div>
            </div>
          </section>
        ) : (
          <section className="card space-y-3 border-l-4 border-pitch-600 p-4">
            <h3 className="font-bold text-slate-900">Innings complete</h3>
            <p className="text-sm text-slate-600">The second innings is over. End the match to publish the result.</p>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-green" disabled={busy} onClick={() => { setEndForce(false); setEndOpen(true); }}><Trophy className="h-4 w-4" /> End Match</button>
              <button className="btn btn-outline" disabled={busy || !hasBalls} onClick={() => setUndoOpen(true)}><Undo2 className="h-4 w-4" /> Undo Last Ball</button>
            </div>
          </section>
        )
      )}

      {manage && match.currentInnings === 2 && !st.completed && (
        <button className="btn btn-ghost w-full text-slate-500" onClick={() => { setEndForce(true); setEndOpen(true); }}>End match early</button>
      )}

      {!manage && <Banner>Live scores refresh automatically every few seconds.</Banner>}

      {/* 📢 Live Match Sharing & Fan QR Code Dock */}
      <MatchLiveShareBar view={view} id={id} onOpenQr={() => setQrOpen(true)} />

      <QRCodeModal open={qrOpen} onClose={() => setQrOpen(false)} match={match} matchId={id} />

      <button
        type="button"
        className="btn btn-outline w-full flex items-center justify-center gap-2 font-bold text-xs sm:text-sm text-slate-700 bg-white hover:bg-slate-50 border-slate-200/90 shadow-2xs rounded-xl !py-2.5"
        onClick={() => setShowCard(!showCard)}
      >
        <FileText className="h-4 w-4 text-slate-500" />
        <span>{showCard ? 'Hide Full Scorecard & Commentary' : 'Show Full Scorecard & Commentary'}</span>
      </button>
      {showCard && <ScorecardTabs view={view} />}

      {/* Live Fan Chat & Reactions */}
      <LiveMatchChat matchId={id} isLive={match.status === 'live'} defaultCollapsed={true} />

      <PlayerSelectModal
        open={playerModalOpen}
        isMandatory={isMandatorySelection}
        onClose={() => {
          setChangingBowler(false);
          setChangingBatter(null);
          setManualPickerOpen(false);
          if (selectionPromptKey) setDismissedPromptKey(selectionPromptKey);
        }}
        state={st}
        inn={inn}
        batting={batting}
        bowling={bowling}
        battingSide={battingSide}
        bowlingSide={bowlingSide}
        currentStriker={striker}
        currentNonStriker={nonStriker}
        currentBowler={bowler}
        suggestedStriker={undoSavedSel?.striker || ''}
        suggestedNonStriker={undoSavedSel?.nonStriker || ''}
        suggestedBowler={undoSavedSel?.bowler || ''}
        changingBowler={changingBowler}
        changingBatter={changingBatter}
        onChangeBatterEnd={setChangingBatter}
        canAddSquadPlayer={canAddSquadPlayer}
        canChangePlayingXI={canChangePlayingXI}
        onEditPlaying11={(targetSide) => setXiModalSide(targetSide || battingSide)}
        onOpenUndo={hasBalls ? () => setUndoOpen(true) : undefined}
        onOpenAddPlayer={(side) => setAddPlayerSide(side)}
        onConfirmSelection={({ striker: nextS, nonStriker: nextNS, bowler: nextB }) => {
          setSel((prev) => ({
            striker: !st.striker ? (nextS || prev.striker) : prev.striker,
            nonStriker: !st.nonStriker ? (nextNS || prev.nonStriker) : prev.nonStriker,
            bowler: !st.bowler ? (nextB || prev.bowler) : prev.bowler,
          }));
          setUndoSavedSel(null);
          setManualPickerOpen(false);
        }}
        onConfirmReplaceBatter={({ endKey, playerId }) => {
          const editingStrikerEnd = endKey === 'striker';
          const updatesBaseNonStriker = strikeSwapped ? editingStrikerEnd : !editingStrikerEnd;
          if (!st.striker && !updatesBaseNonStriker) {
            setSel((prev) => ({ ...prev, striker: playerId }));
          } else if (!st.nonStriker && updatesBaseNonStriker) {
            setSel((prev) => ({ ...prev, nonStriker: playerId }));
          } else if (updatesBaseNonStriker) {
            setNonStrikerOverride(playerId);
          } else {
            setStrikerOverride(playerId);
          }
          setUndoSavedSel(null);
          setChangingBatter(null);
          setManualPickerOpen(false);
        }}
        onConfirmChangeBowler={(bowlerId) => {
          if (!st.bowler) {
            setSel((prev) => ({ ...prev, bowler: bowlerId }));
          } else {
            setBowlerOverride(bowlerId);
          }
          setUndoSavedSel(null);
          setChangingBowler(false);
          setManualPickerOpen(false);
        }}
      />

      <WicketModal open={wicketOpen} onClose={() => setWicketOpen(false)} initialExtra={extra} initialRuns={extra ? extraRuns : 0} initialType={wicketType} busy={busy}
        names={{ striker: nameOf(st.battingCard, striker) || nameOf(st.availableBatters, striker), nonStriker: nameOf(st.battingCard, nonStriker) || nameOf(st.availableBatters, nonStriker) }}
        onSubmit={(runs, wicket, ex) => { send(runs, wicket, ex); setWicketOpen(false); }} />

      {canAddSquadPlayer && (
        <AddPlayerModal
          open={!!addPlayerSide}
          onClose={() => setAddPlayerSide(null)}
          teamName={addPlayerSide === 'away' ? match.awayTeam.name : match.homeTeam.name}
          sides={[
            { key: 'home', label: match.homeTeam.name },
            { key: 'away', label: match.awayTeam.name },
          ]}
          activeSide={addPlayerSide}
          onSideChange={setAddPlayerSide}
          onAdd={async ({ name, role, jerseyNumber }) => {
            const side = addPlayerSide || battingSide;
            const r = await act(() => {
              if (view.isOffline) {
                return addOfflineMatchPlayer(id, { side, name, role });
              }
              return api(`/matches/${id}/players`, {
                method: 'POST',
                body: { side, name, role, jerseyNumber },
              });
            });
            if (!r.ok) throw new Error(r.error?.message || 'Could not add player');
          }}
        />
      )}

      <EditMatchPlayerModal
        player={editingPlayer}
        isOffline={Boolean(view.isOffline)}
        onClose={() => setEditingPlayer(null)}
        onChangeSelection={(slotKey) => {
          if (slotKey) setSel((prev) => ({ ...prev, [slotKey]: '' }));
          setEditingPlayer(null);
        }}
        onSave={async ({ name, role, jerseyNumber }) => {
          const targetId = editingPlayer.id;
          const r = await act(() => {
            if (view.isOffline) {
              return updateOfflineMatchPlayer(id, targetId, { name });
            }
            return api(`/matches/${id}/players/${targetId}`, {
              method: 'PATCH',
              body: { name, role, jerseyNumber },
            });
          });
          if (!r.ok) throw new Error(r.error?.message || 'Could not update player');
        }}
      />

      {canChangePlayingXI && (
        <ChangePlaying11Modal
          open={Boolean(xiModalSide)}
          initialSide={xiModalSide || battingSide}
          onClose={() => setXiModalSide(null)}
          view={view}
          match={match}
          act={act}
          busy={busy}
        />
      )}

      <ConfirmDialog open={undoOpen} title="Undo last ball?" confirmLabel="Undo last ball" busy={busy} onCancel={() => setUndoOpen(false)}
        message="The last ball will be removed and the scorecard recalculated."
        onConfirm={handleUndo} />

      <ConfirmDialog
        open={endOpen}
        title={endForce ? 'End match early?' : isTied ? 'Confirm match result' : 'End match?'}
        confirmLabel="Confirm & Finish"
        busy={busy}
        onCancel={() => setEndOpen(false)}
        message={
          endForce
            ? 'The second innings is still in progress. The result will be calculated from the current scores.'
            : isTied
            ? tieDecision === 'super_over'
              ? `Finalise match with ${match.homeTeam.id === tieWinner ? match.homeTeam.name : match.awayTeam.name} winning the Super Over?`
              : 'Finalise match as an official Draw / Tie?'
            : 'This finalises the match result.'
        }
        onConfirm={endMatch}
      />
    </div>
  );
}

function PlayerSelectModal({
  open,
  isMandatory = false,
  onClose,
  state,
  inn,
  batting,
  bowling,
  battingSide,
  bowlingSide,
  currentStriker,
  currentNonStriker,
  currentBowler,
  suggestedStriker = '',
  suggestedNonStriker = '',
  suggestedBowler = '',
  changingBowler,
  changingBatter,
  onChangeBatterEnd,
  canAddSquadPlayer,
  canChangePlayingXI,
  onEditPlaying11,
  onOpenUndo,
  onOpenAddPlayer,
  onConfirmSelection,
  onConfirmReplaceBatter,
  onConfirmChangeBowler,
}) {
  const hasBalls = (state.balls || []).length > 0;
  const needStriker = !changingBatter && !changingBowler && !state.striker;
  const needNonStriker = !changingBatter && !changingBowler && !state.nonStriker;
  const needBowler = Boolean(changingBowler || (!changingBatter && !state.bowler));
  const needAnyBatter = Boolean(changingBatter || needStriker || needNonStriker);
  const isBowlerOnly = needBowler && !needAnyBatter;
  const isOpening = !hasBalls && needStriker && needNonStriker && needBowler;

  const [draftStriker, setDraftStriker] = useState('');
  const [draftNonStriker, setDraftNonStriker] = useState('');
  const [draftBowler, setDraftBowler] = useState('');
  const [replaceId, setReplaceId] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const eligibleBowlerList = changingBowler
    ? (bowling?.players || []).filter((p) => p.id !== (state.bowler || ''))
    : (state.eligibleBowlers?.length ? state.eligibleBowlers : (bowling?.players || []));

  useEffect(() => {
    if (!open) {
      setSubmitted(false);
      return;
    }
    setSubmitted(false);
    const eligibleIds = new Set(eligibleBowlerList.map((p) => p.id));
    const availIds = new Set((state.availableBatters || []).map((p) => p.id));
    const nextB = changingBowler
      ? ''
      : state.bowler ||
        currentBowler ||
        (suggestedBowler && eligibleIds.has(suggestedBowler) ? suggestedBowler : '');
    const nextS =
      state.striker ||
      currentStriker ||
      (suggestedStriker && availIds.has(suggestedStriker) ? suggestedStriker : '');
    const nextNS =
      state.nonStriker ||
      currentNonStriker ||
      (suggestedNonStriker && availIds.has(suggestedNonStriker) && suggestedNonStriker !== nextS ? suggestedNonStriker : '');
    setDraftStriker(nextS);
    setDraftNonStriker(nextNS);
    setDraftBowler(nextB);
    setReplaceId('');
  }, [open, state.striker, state.nonStriker, state.bowler, currentStriker, currentNonStriker, currentBowler, suggestedStriker, suggestedNonStriker, suggestedBowler, changingBowler, changingBatter]);

  const availBatters = state.availableBatters || [];
  const bowlingStatsById = useMemo(() => {
    const m = new Map();
    (state.bowlingCard || []).forEach((b) => m.set(b.id, b));
    return m;
  }, [state.bowlingCard]);
  const bowlingMetaById = useMemo(() => {
    const m = new Map();
    (bowling?.players || []).forEach((p) => m.set(p.id, p));
    return m;
  }, [bowling?.players]);
  const battingMetaById = useMemo(() => {
    const m = new Map();
    (batting?.players || []).forEach((p) => m.set(p.id, p));
    return m;
  }, [batting?.players]);

  const lastOverBowlerName =
    state.lastOverBowler
      ? (bowlingMetaById.get(state.lastOverBowler)?.name || bowlingStatsById.get(state.lastOverBowler)?.name || '')
      : '';

  const nameLookup = (pid) =>
    battingMetaById.get(pid)?.name ||
    bowlingMetaById.get(pid)?.name ||
    state.battingCard?.find((b) => b.id === pid)?.name ||
    availBatters.find((p) => p.id === pid)?.name ||
    bowlingStatsById.get(pid)?.name ||
    '';

  const replaceBatterOptions = availBatters.filter(
    (p) => p.id !== currentStriker && p.id !== currentNonStriker
  );

  const { t } = useTranslation();
  const title = changingBatter
    ? t('scoring.changeBatter')
    : changingBowler
    ? t('scoring.changeBowler')
    : isOpening
    ? t('scoring.choosePlayers')
    : isBowlerOnly
    ? t('scoring.selectNextBowler')
    : needBowler && needAnyBatter
    ? t('scoring.batterAndNextBowler')
    : t('scoring.selectNextBatter');

  const strikerErr = submitted && needStriker && !draftStriker
    ? (hasBalls ? 'Please choose new striker' : 'Please choose striker')
    : '';
  const nonStrikerErr = submitted && needNonStriker && !draftNonStriker
    ? 'Please choose non-striker'
    : submitted && needStriker && needNonStriker && draftStriker === draftNonStriker
    ? 'Striker and non-striker must be different'
    : '';
  const bowlerErr = submitted && needBowler && !draftBowler
    ? (changingBowler ? 'Please choose replacement bowler' : hasBalls ? 'Please choose next bowler' : 'Please choose opening bowler')
    : '';
  const replaceErr = submitted && changingBatter && !replaceId
    ? 'Please choose incoming batter'
    : '';

  const canSubmit = changingBatter
    ? Boolean(replaceId)
    : changingBowler
    ? Boolean(draftBowler)
    : (!needStriker || Boolean(draftStriker)) &&
      (!needNonStriker || Boolean(draftNonStriker)) &&
      (!needBowler || Boolean(draftBowler)) &&
      (!needStriker || !needNonStriker || draftStriker !== draftNonStriker);

  const handleConfirm = () => {
    if (!canSubmit) {
      setSubmitted(true);
      const missingMsg =
        (changingBatter && !replaceId && 'Please select the incoming batter') ||
        (needStriker && !draftStriker && 'Please select Striker') ||
        (needNonStriker && !draftNonStriker && 'Please select Non-Striker') ||
        (needStriker && needNonStriker && draftStriker === draftNonStriker && 'Choose two different batters') ||
        (needBowler && !draftBowler && (hasBalls ? 'Please select Next Bowler' : 'Please select Opening Bowler')) ||
        'Please complete the highlighted selection';
      notify.error(missingMsg);
      return;
    }
    setSubmitted(false);
    if (changingBatter) {
      onConfirmReplaceBatter({ endKey: changingBatter, playerId: replaceId });
      return;
    }
    if (changingBowler) {
      onConfirmChangeBowler(draftBowler);
      return;
    }
    onConfirmSelection({
      striker: draftStriker,
      nonStriker: draftNonStriker,
      bowler: draftBowler,
    });
  };

  const confirmLabel = changingBatter
    ? t('scoring.confirm')
    : changingBowler
    ? t('scoring.confirm')
    : isOpening
    ? t('scoring.confirmStart')
    : isBowlerOnly
    ? t('scoring.startOver', { over: state.currentOver + 1 })
    : t('scoring.confirm');

  const bowlerDropdownOptions = eligibleBowlerList.map((p) => {
    const stats = bowlingStatsById.get(p.id);
    return {
      value: p.id,
      label: stats ? `${p.name} (${stats.overs} ov · ${stats.runs}R · ${stats.wickets}W)` : p.name,
    };
  });

  const preferredEditSide = needStriker || needNonStriker || changingBatter ? battingSide : bowlingSide;

  return (
    <Modal open={open} onClose={onClose} title={title} compact flush overflowVisible persistent={isMandatory}>
      {/* Compact Navy Header */}
      <div className="rounded-t-2xl bg-gradient-to-r from-navy-950 via-navy-900 to-slate-900 text-white px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-amber-400 text-slate-950">
            <Crosshair className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-black text-white truncate">{title}</h2>
            <p className="text-[10.5px] text-slate-300 truncate">
              {changingBatter
                ? `Innings ${inn.number} · ${batting.name}`
                : changingBowler
                ? `Current: ${nameLookup(state.bowler) || '-'}`
                : isOpening
                ? `${batting.name} vs ${bowling.name}`
                : isBowlerOnly
                ? `Over ${state.currentOver} done${lastOverBowlerName ? ` · Last: ${lastOverBowlerName}` : ''}`
                : `${batting.name} batting`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {canChangePlayingXI && (
            <button
              type="button"
              onClick={() => onEditPlaying11?.(preferredEditSide)}
              className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 px-2 py-1 text-[10.5px] font-bold text-amber-200 transition cursor-pointer"
              title="Edit Team Playing 11"
            >
              <Users className="h-3 w-3 text-amber-300" />
              <span>Playing 11</span>
            </button>
          )}
          {hasBalls && canAddSquadPlayer && (
            <button
              type="button"
              onClick={() => onOpenAddPlayer(preferredEditSide)}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 px-2 py-1 text-[10.5px] font-bold text-emerald-200 transition cursor-pointer"
            >
              <UserPlus className="h-3 w-3" />
              <span>Add</span>
            </button>
          )}
          {!isMandatory && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Compact Body */}
      <div className="p-3.5 space-y-2.5 text-sm">
        {submitted && !canSubmit && (
          <div className="rounded-xl border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-700" role="alert">
            Please select the highlighted field{((strikerErr ? 1 : 0) + (nonStrikerErr ? 1 : 0) + (bowlerErr ? 1 : 0)) > 1 ? 's' : ''} below to continue.
          </div>
        )}
        {/* Mid-Innings Replacement Batter */}
        {changingBatter && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              {[
                ['striker', `Striker: ${nameLookup(currentStriker) || '-'}`],
                ['nonStriker', `Non-Striker: ${nameLookup(currentNonStriker) || '-'}`],
              ].map(([endKey, endLabel]) => (
                <button
                  key={endKey}
                  type="button"
                  onClick={() => onChangeBatterEnd(endKey)}
                  className={`rounded-lg border px-2 py-1.5 text-[11px] font-bold truncate transition cursor-pointer ${
                    changingBatter === endKey
                      ? 'bg-amber-100 border-amber-400 text-amber-950'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {endLabel}
                </button>
              ))}
            </div>
            {replaceBatterOptions.length > 0 ? (
              <div>
                <label className="label text-[11px] font-bold text-slate-700" htmlFor="modal-replace-batter">
                  Incoming Batter
                </label>
                <DropdownSelect
                  id="modal-replace-batter"
                  value={replaceId}
                  onChange={setReplaceId}
                  options={replaceBatterOptions.map((p) => ({ value: p.id, label: p.name }))}
                  placeholder="Select incoming batter"
                  error={Boolean(replaceErr)}
                />
                {replaceErr && <p className="mt-1 text-[11px] font-bold text-red-600">{replaceErr}</p>}
              </div>
            ) : (
              <p className="text-xs text-amber-800 font-medium">
                No unused batters left.{hasBalls ? ' Tap + Add above to add a substitute.' : ''}
              </p>
            )}
          </div>
        )}

        {/* Striker & Non-Striker Dropdowns */}
        {!changingBatter && (needStriker || needNonStriker) && (
          <div className="space-y-2">
            {needStriker && (
              <div>
                <label className="label text-[11px] font-bold text-slate-700" htmlFor="modal-sel-striker">
                  {hasBalls ? 'New Batter (Striker)' : 'Striker (Facing ball)'} <span className="text-red-500">*</span>
                </label>
                <DropdownSelect
                  id="modal-sel-striker"
                  value={draftStriker}
                  onChange={setDraftStriker}
                  options={availBatters.filter((p) => p.id !== draftNonStriker && p.id !== currentNonStriker).map((p) => ({ value: p.id, label: p.name }))}
                  placeholder="Select striker"
                  error={Boolean(strikerErr)}
                />
                {strikerErr && <p className="mt-1 text-[11px] font-bold text-red-600">{strikerErr}</p>}
              </div>
            )}
            {needNonStriker && (
              <div>
                <label className="label text-[11px] font-bold text-slate-700" htmlFor="modal-sel-non">
                  {hasBalls && !needStriker ? 'New Batter (Non-Striker)' : 'Non-Striker'} <span className="text-red-500">*</span>
                </label>
                <DropdownSelect
                  id="modal-sel-non"
                  value={draftNonStriker}
                  onChange={setDraftNonStriker}
                  options={availBatters.filter((p) => p.id !== draftStriker && p.id !== currentStriker).map((p) => ({ value: p.id, label: p.name }))}
                  placeholder="Select non-striker"
                  error={Boolean(nonStrikerErr)}
                />
                {nonStrikerErr && <p className="mt-1 text-[11px] font-bold text-red-600">{nonStrikerErr}</p>}
              </div>
            )}
          </div>
        )}

        {/* Bowler Dropdown (Opening, Next Bowler, or Change Bowler) */}
        {needBowler && (
          <div>
            <label className="label text-[11px] font-bold text-slate-700" htmlFor="modal-sel-bowler">
              {changingBowler ? t('scoring.replacementBowler') : hasBalls ? t('scoring.nextBowler', { over: state.currentOver + 1 }) : t('scoring.openingBowler')} <span className="text-red-500">*</span>
            </label>
            <DropdownSelect
              id="modal-sel-bowler"
              value={draftBowler}
              onChange={setDraftBowler}
              options={bowlerDropdownOptions}
              placeholder={t('scoring.selectBowler')}
              menuClassName="max-h-48"
              error={Boolean(bowlerErr)}
            />
            {bowlerErr && <p className="mt-1 text-[11px] font-bold text-red-600">{bowlerErr}</p>}
          </div>
        )}

        {/* Recent Balls shown below in a compact single-row scroller when balls have been bowled */}
        {hasBalls && <LastTenBallsStrip state={state} />}

        {/* Footer Action Bar */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
          {!isMandatory && (
            <button type="button" onClick={onClose} className="btn btn-outline !py-2 !px-3 text-xs font-bold">
              {t('scoring.cancel')}
            </button>
          )}
          {isMandatory && hasBalls && onOpenUndo && (
            <button
              type="button"
              onClick={onOpenUndo}
              className="btn btn-outline !py-2 !px-2.5 text-xs font-bold shrink-0"
              title={t('scoring.undoLastBall')}
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>{t('scoring.undo')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleConfirm}
            className={`btn btn-green !py-2 !px-4 text-xs sm:text-sm font-black ${isMandatory ? 'flex-1' : ''}`}
          >
            <Check className="h-4 w-4 shrink-0" />
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

// One dialog for everything that can happen together on a ball:
// e.g. Wide + 2 runs + Run out, No ball + 1 run + Run out, Bye + 1 + Run out, or a plain wicket.
function WicketModal({ open, onClose, initialExtra, initialRuns = 0, initialType = null, names, busy, onSubmit }) {
  const [ex, setEx] = useState(null);
  const [type, setType] = useState('bowled');
  const [dismissed, setDismissed] = useState('striker');
  const [runs, setRuns] = useState(0);
  const [fielder, setFielder] = useState('');
  const types = ALLOWED[ex || 'none'];

  useEffect(() => {
    if (open) {
      const allowed = ALLOWED[initialExtra || 'none'];
      setEx(initialExtra || null);
      setType(initialType && allowed.includes(initialType) ? initialType : allowed[0]);
      setDismissed('striker'); setRuns(initialRuns || 0); setFielder('');
    }
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const pickExtra = (v) => {
    setEx(v);
    if (!ALLOWED[v || 'none'].includes(type)) setType(ALLOWED[v || 'none'][0]);
  };

  const isRunOut = type === 'runout';
  const canPickDismissed = isRunOut || type === 'retiredout';
  const usedRuns = isRunOut ? runs : 0;
  const teamRuns = usedRuns + (ex === 'wide' || ex === 'noball' ? 1 : 0);
  const outName = canPickDismissed && dismissed === 'nonStriker' ? names.nonStriker : names.striker;
  const preview = [ex ? EXTRA_LABEL[ex] : 'Normal ball', usedRuns ? `${usedRuns} run${usedRuns > 1 ? 's' : ''}` : null, `${WICKET_LABELS[type]} (${outName || 'batter'})`].filter(Boolean).join(' + ');

  const submit = (e) => {
    e.preventDefault();
    onSubmit(usedRuns, { type, dismissed: canPickDismissed ? dismissed : 'striker', fielder: fielder.trim() || undefined }, ex);
  };

  return (
    <Modal open={open} onClose={onClose} title="Wicket">
      <form onSubmit={submit} className="space-y-4">
        <fieldset>
          <legend className="label">What kind of ball was it?</legend>
          <div className="flex flex-wrap gap-2">
            {[[null, 'Normal'], ['wide', 'Wide'], ['noball', 'No Ball'], ['bye', 'Bye'], ['legbye', 'Leg Bye']].map(([v, l]) => (
              <button key={l} type="button" onClick={() => pickExtra(v)} aria-pressed={ex === v}
                className={`btn !py-1.5 ${ex === v ? 'bg-amber-400 text-amber-950' : 'bg-slate-100 text-slate-800 hover:bg-slate-200'}`}>{l}</button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="label">How was the batter out?</legend>
          <div className="grid grid-cols-2 gap-2">
            {types.map((t) => (
              <label key={t} className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-sm ${type === t ? 'border-red-500 bg-red-50' : 'border-slate-200'}`}>
                <input type="radio" name="wtype" className="accent-red-600" checked={type === t} onChange={() => setType(t)} /> {WICKET_LABELS[t]}
              </label>
            ))}
          </div>
          {ex && <p className="mt-1 text-xs text-slate-500">On a {EXTRA_LABEL[ex].toLowerCase()}, only {types.map((t) => WICKET_LABELS[t].toLowerCase()).join(', ')} {types.length === 1 ? 'is' : 'are'} possible.</p>}
        </fieldset>
        {canPickDismissed && (
          <>
            <fieldset>
              <legend className="label">Who is out?</legend>
              <div className="grid grid-cols-2 gap-2">
                {[['striker', names.striker], ['nonStriker', names.nonStriker]].map(([v, n]) => (
                  <label key={v} className={`flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-sm ${dismissed === v ? 'border-red-500 bg-red-50' : 'border-slate-200'}`}>
                    <input type="radio" name="wout" className="accent-red-600" checked={dismissed === v} onChange={() => setDismissed(v)} /> <span>{n}<span className="block text-xs text-slate-500">{v === 'striker' ? 'Striker' : 'Non-striker'}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
            {isRunOut && (
              <div>
                <label className="label" htmlFor="w-runs">{ex === 'wide' || ex === 'noball' ? `Runs run before the run out (the 1 ${EXTRA_LABEL[ex].toLowerCase()} run is added automatically)` : 'Runs completed before the run out'}</label>
                <DropdownSelect id="w-runs" value={runs} onChange={(v) => setRuns(Number(v))} options={[0, 1, 2, 3, 4, 5, 6].map((r) => ({ value: r, label: String(r) }))} />
              </div>
            )}
          </>
        )}
        {['caught', 'stumped', 'runout'].includes(type) && (
          <div>
            <label className="label" htmlFor="w-fielder">{type === 'stumped' ? 'Wicket keeper (optional)' : 'Fielder (optional)'}</label>
            <input id="w-fielder" className="input" value={fielder} onChange={(e) => setFielder(e.target.value)} maxLength={60} />
          </div>
        )}
        <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
          <p className="font-semibold">{preview}</p>
          <p className="text-xs text-slate-500">Team score goes up by {teamRuns} run{teamRuns === 1 ? '' : 's'}{ex === 'wide' || ex === 'noball' ? '. This ball does not count in the over.' : '.'}</p>
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn btn-danger" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Confirm wicket</button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------- result
function ResultView({ view }) {
  const { t } = useTranslation();
  const { match } = view;
  const isAbandoned = match.status === 'abandoned';
  const [downloading, setDownloading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);
  const [posterLoading, setPosterLoading] = useState(false);
  const r = match.result || {};
  const home = match.homeTeam;
  const away = match.awayTeam;
  const scoreOf = (team) => view.innings.find((i) => i.battingTeam === team.id)?.state;
  const won = r.winner === home.id;
  const lost = r.winner === away.id;
  const winnerTeam = !isAbandoned && r.winner ? (won ? home : away) : null;
  const headline = isAbandoned
    ? t('result.matchAbandoned')
    : r.byTieBreak
    ? t('result.wonSuperOver', { team: winnerTeam ? winnerTeam.name : t('result.winner') })
    : r.winner
    ? t('result.wonMatch', { team: won ? home.name : away.name })
    : t('result.tiedDrawn');
  const pom = match.playerOfMatch;

  const handleDownload = () => {
    setDownloading(true);
    try {
      downloadScorecardImage(view);
    } finally {
      setTimeout(() => setDownloading(false), 800);
    }
  };

  const handleDownloadPDF = async () => {
    setPdfLoading(true);
    try {
      await downloadScorecardPDF(view);
    } catch (err) {
      console.error('PDF export failed:', err);
    } finally {
      setTimeout(() => setPdfLoading(false), 800);
    }
  };

  const handleDownloadPoster = () => {
    setPosterLoading(true);
    try {
      downloadMatchPoster(view);
    } finally {
      setTimeout(() => setPosterLoading(false), 800);
    }
  };

  return (
    <div className="w-full max-w-xl mx-auto space-y-3.5 sm:space-y-4">
      {/* 1. Full Responsive Winning Post Card */}
      <section
        className={`relative overflow-hidden rounded-2xl sm:rounded-3xl p-4 sm:p-6 text-center text-white shadow-lg ${
          isAbandoned
            ? 'bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 border border-slate-700'
            : 'bg-gradient-to-br from-navy-950 via-slate-900 to-emerald-950 border border-amber-400/25'
        }`}
      >
        {/* Subtle stadium glow */}
        {!isAbandoned && (
          <>
            <div className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 h-44 w-72 rounded-full bg-amber-500/15 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-16 right-0 h-36 w-56 rounded-full bg-emerald-500/15 blur-3xl" />
          </>
        )}

        {/* Responsive Match Metadata Pill Strip */}
        <div className="relative flex flex-wrap items-center justify-center gap-1.5 text-[10px] sm:text-xs font-bold text-slate-300 mb-3">
          <span
            className={`rounded-full px-2.5 py-0.5 uppercase tracking-wider font-black border ${
              isAbandoned
                ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35'
            }`}
          >
            {isAbandoned ? t('result.matchAbandoned') : r.byTieBreak ? t('result.superOverResult') : t('result.officialResult')}
          </span>
          {match.format && (
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 border border-white/10">
              {match.format} · {match.overs} Ov
            </span>
          )}
          {match.venue && (
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 border border-white/10 truncate max-w-[200px]">
              {match.venue}
            </span>
          )}
        </div>

        {/* Trophy / Status Icon */}
        {isAbandoned ? (
          <div className="mx-auto flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-2xl bg-slate-800 text-amber-400 border border-amber-400/30 text-2xl sm:text-3xl mb-2">
            ⚠️
          </div>
        ) : (
          <div className="relative inline-block mb-1.5">
            <Trophy
              className={`mx-auto h-12 w-12 sm:h-16 sm:w-16 anim-trophy-float ${
                !r.winner
                  ? 'text-amber-400'
                  : lost
                  ? 'text-amber-300 drop-shadow-[0_0_10px_rgba(251,191,36,0.35)]'
                  : 'text-amber-400 drop-shadow-[0_0_14px_rgba(251,191,36,0.55)]'
              }`}
              aria-hidden
            />
            {r.winner && (
              <span className="absolute -top-0.5 -right-1.5 flex h-3.5 w-3.5 sm:h-4 sm:w-4">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-3.5 w-3.5 sm:h-4 sm:w-4 bg-amber-500" />
              </span>
            )}
          </div>
        )}

        <h2 className="relative mt-1 text-xl sm:text-2xl md:text-3xl font-black tracking-tight leading-tight break-words px-1">
          {headline}
        </h2>

        {(r.summary || isAbandoned) && (
          <div className="relative mt-2 inline-flex items-center justify-center rounded-full bg-white/10 border border-white/15 px-3.5 py-1 text-xs sm:text-sm font-bold text-emerald-200 max-w-full">
            <span className="break-words">
              {r.summary || t('result.abandonedNote')}
            </span>
          </div>
        )}

        {!isAbandoned && !r.winner && (
          <p className="mt-1.5 text-[11px] sm:text-xs text-amber-200/90 font-medium">
            {t('result.equalScoresDraw')}
          </p>
        )}
        {!isAbandoned && r.byTieBreak && (
          <p className="mt-1.5 text-[11px] sm:text-xs text-amber-200/90 font-medium">
            {t('result.superOverDecided')}
          </p>
        )}

        {/* Responsive Team Score Cards (1-col mobile horizontal -> 2-col sm+ side-by-side) */}
        <div className="relative mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 text-left">
          {[home, away].map((tTeam) => {
            const s = scoreOf(tTeam);
            const isWin = !isAbandoned && r.winner === tTeam.id;
            return (
              <div
                key={tTeam.id}
                className={`rounded-xl sm:rounded-2xl border p-3 sm:p-3.5 transition-all flex items-center justify-between gap-2.5 sm:flex-col sm:items-stretch sm:text-center ${
                  isWin
                    ? 'border-emerald-400/90 bg-emerald-950/50 shadow-sm ring-1 ring-emerald-400/30'
                    : 'border-white/15 bg-white/5'
                }`}
              >
                <div className="flex items-center gap-2.5 sm:justify-center min-w-0 flex-1 sm:flex-initial">
                  <TeamLogo team={tTeam} size={36} className="rounded-lg border border-white/20 shrink-0" />
                  <div className="min-w-0 flex-1 sm:flex-initial text-left sm:text-center">
                    <p className="text-xs sm:text-sm font-black text-white truncate">{tTeam.name}</p>
                    {isWin && (
                      <span className="mt-0.5 inline-flex items-center gap-1 rounded-full bg-emerald-400 text-slate-950 text-[9.5px] font-black uppercase px-2 py-0.2">
                        🏆 {t('result.winner')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="shrink-0 text-right sm:text-center sm:pt-1 sm:border-t sm:border-white/10">
                  <p className="text-xl sm:text-2xl md:text-3xl font-black tracking-tight tabular-nums leading-none">
                    {s ? `${s.runs}/${s.wickets}` : '-'}
                  </p>
                  <p className="text-[11px] sm:text-xs text-slate-300 mt-1 font-medium">
                    {s ? `(${s.overs} ov · RR ${s.runRate ?? 0})` : t('result.yetToBat')}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Responsive Player of the Match Card */}
        {pom && (
          <div className="relative mt-3.5 rounded-xl sm:rounded-2xl border border-amber-400/35 bg-amber-500/10 p-3 sm:p-3.5 flex flex-col xs:flex-row sm:flex-row sm:items-center justify-between gap-2 text-left">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 border border-amber-400/40">
                <Crown className="h-4.5 w-4.5 sm:h-5 sm:w-5 animate-pulse" aria-hidden />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  {t('result.playerOfMatch')}
                </p>
                <p className="text-sm sm:text-base font-black text-white truncate">{pom.name}</p>
                {pom.summary && <p className="text-[11px] sm:text-xs text-slate-300 break-words">{pom.summary}</p>}
              </div>
            </div>
            {pom.points && (
              <div className="shrink-0 self-start sm:self-center">
                <span className="badge bg-amber-400/20 text-amber-300 border border-amber-400/30 font-bold text-xs">
                  {pom.points} pts
                </span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. Responsive Export, PDF Preview & Share Card */}
      <div className="rounded-2xl bg-white p-3.5 sm:p-4 border border-slate-200 shadow-xs space-y-3">
        <div className={`grid gap-2 ${isAbandoned ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'}`}>
          <button
            type="button"
            onClick={() => setPdfPreviewOpen(true)}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50/70 hover:bg-indigo-100/70 px-2 py-2.5 text-center transition active:scale-[0.98] cursor-pointer"
          >
            <Eye className="h-4 w-4 text-indigo-600" />
            <span className="text-[11px] sm:text-xs font-bold text-slate-900 leading-tight">{t('result.viewPdf')}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPDF}
            disabled={pdfLoading}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50/70 hover:bg-rose-100/70 px-2 py-2.5 text-center transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            {pdfLoading ? <Loader2 className="h-4 w-4 animate-spin text-rose-600" /> : <FileText className="h-4 w-4 text-rose-600" />}
            <span className="text-[11px] sm:text-xs font-bold text-slate-900 leading-tight">{t('result.downloadPdf')}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="flex flex-col items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100/70 px-2 py-2.5 text-center transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            {downloading ? <Loader2 className="h-4 w-4 animate-spin text-emerald-600" /> : <ImageIcon className="h-4 w-4 text-emerald-600" />}
            <span className="text-[11px] sm:text-xs font-bold text-slate-900 leading-tight">{t('result.scorecardImage')}</span>
          </button>

          {!isAbandoned && (
            <button
              type="button"
              onClick={handleDownloadPoster}
              disabled={posterLoading}
              className="flex flex-col items-center justify-center gap-1 rounded-xl border border-amber-200 bg-amber-50/70 hover:bg-amber-100/70 px-2 py-2.5 text-center transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {posterLoading ? <Loader2 className="h-4 w-4 animate-spin text-amber-600" /> : <Trophy className="h-4 w-4 text-amber-600" />}
              <span className="text-[11px] sm:text-xs font-bold text-slate-900 leading-tight">{t('result.winnerPoster')}</span>
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <WhatsAppShareButton view={view} label={t('result.whatsappShare')} className="w-full sm:w-auto justify-center" />
          <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:ml-auto">
            <Link to={`/matches/${match.id}/scorecard`} className="btn btn-green !py-2 !px-3 text-xs font-bold shadow-xs text-center">
              {t('result.fullScorecard')}
            </Link>
            <Link to="/" className="btn btn-outline !py-2 !px-3 text-xs text-center">
              {t('result.home')}
            </Link>
          </div>
        </div>
      </div>

      <PdfPreviewModal
        open={pdfPreviewOpen}
        onClose={() => setPdfPreviewOpen(false)}
        view={view}
      />
    </div>
  );
}

// ---------------------------------------------------------------- admin tools
function ManagerTools({ view, act, busy, id, nav }) {
  const { match } = view;
  const { isSuper, isAdmin } = useAuth();
  const { features } = useMenuConfig() || {};
  const [dialog, setDialog] = useState(null);
  const [editOpen, setEditOpen] = useState(false);
  const [reason, setReason] = useState('');
  const totalLegalBalls = (view.innings || []).reduce((sum, inn) => sum + (inn?.state?.legalBalls || 0), 0);
  const withinLiveWindow = isSuper || match.status !== 'live' || isWithinLiveMatchDeleteWindow(match, totalLegalBalls);
  const canDeleteThis = withinLiveWindow && (
    view.isOffline ? true : Boolean(view.canDelete)
  );
  const items = [];
  if (match.status === 'scheduled' || match.status === 'pending') items.push(['edit', 'Edit match details']);
  if (match.status === 'scheduled' || match.status === 'live') items.push(['abandon', 'Abandon match']);
  if (match.status === 'completed') items.push(['reopen', 'Reopen to correct the score']);
  if (canDeleteThis) items.push(['delete', 'Delete match']);

  const handleAction = (k) => {
    if (k === 'edit') setEditOpen(true);
    else setDialog(k);
  };

  const handleSaveDetails = async (body) => {
    const r = await act(() => api(`/matches/${id}`, { method: 'PUT', body }));
    if (r.ok) setEditOpen(false);
  };

  const run = async () => {
    if (view.isOffline) {
      if (dialog === 'delete') {
        deleteOfflineMatch(id);
        nav('/matches');
      } else if (dialog === 'abandon') {
        await act(() => {
          const m = getOfflineMatch(id);
          if (m) {
            m.status = 'abandoned';
            saveOfflineMatch(m);
          }
          return getOfflineMatchView(id);
        });
        setDialog(null);
      }
      return;
    }
    if (dialog === 'abandon') {
      const r = await act(() => api(`/matches/${id}`, { method: 'PUT', body: { status: 'abandoned' } }));
      if (r.ok) setDialog(null);
    } else if (dialog === 'reopen') {
      const r = await act(() => api(`/matches/${id}/reopen`, { method: 'POST', body: { reason } }));
      if (r.ok) { setDialog(null); setReason(''); }
    } else if (dialog === 'delete') {
      const r = await act(() => api(`/matches/${id}`, { method: 'DELETE' }));
      if (r.ok) nav('/matches');
    }
  };

  if (items.length === 0) return null;

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-3">
      <p className="mb-2 text-xs font-semibold text-slate-500">Match administration</p>
      <div className="flex flex-wrap gap-2">
        {items.map(([k, label]) => (
          <button
            key={k}
            className={`btn btn-outline !py-1.5 ${k === 'delete' ? 'text-red-600' : k === 'edit' ? 'text-emerald-700 font-bold border-emerald-300 bg-emerald-50/50' : ''}`}
            onClick={() => handleAction(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {editOpen && (
        <EditMatchDialog
          open={editOpen}
          onClose={() => setEditOpen(false)}
          match={match}
          onSave={handleSaveDetails}
          busy={busy}
        />
      )}

      <ConfirmDialog open={!!dialog} danger={dialog === 'delete' || dialog === 'abandon'} busy={busy} onCancel={() => setDialog(null)} onConfirm={run}
        title={{ abandon: 'Abandon match?', reopen: 'Reopen this match?', delete: 'Delete match?' }[dialog] || ''}
        confirmLabel={{ abandon: 'Abandon', reopen: 'Reopen match', delete: 'Delete match' }[dialog] || 'Confirm'}
        message={{
          abandon: 'The match will be marked as abandoned and scoring stops.',
          reopen: 'The result will be cleared so you can adjust scores and re-finish the match.',
          delete: 'This permanently deletes the match and every ball scored.',
        }[dialog] || ''}>
        {dialog === 'reopen' && (
          <div className="mt-3">
            <label className="label" htmlFor="reopen-reason">Reason for the correction</label>
            <textarea id="reopen-reason" rows={2} className="input" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        )}
      </ConfirmDialog>
    </section>
  );
}

function ChangePlaying11Modal({ open, initialSide = 'home', onClose, view, match, act, busy }) {
  const [side, setSide] = useState(initialSide || 'home');
  const [selectedIds, setSelectedIds] = useState([]);
  const [keepGuestIds, setKeepGuestIds] = useState([]);
  const [newGuests, setNewGuests] = useState([]);
  const [addOpen, setAddOpen] = useState(false);
  const [localErr, setLocalErr] = useState('');

  useEffect(() => {
    if (open) {
      setSide(initialSide || 'home');
      setLocalErr('');
      setAddOpen(false);
    }
  }, [open, initialSide]);

  const team = side === 'away' ? match.awayTeam : match.homeTeam;
  const fixedXI = match.fixedXI !== false;
  const canEditTeamRoster = Boolean(view.canEditTeams?.[side]);

  const { data: teamData, loading, error: loadErr, reload } = useFetch(
    open && team?.id ? `/teams/${team.id}` : null,
    { useCache: false }
  );

  // Determine which players have already batted or bowled across ALL innings of this match
  const usedPlayerIds = useMemo(() => {
    const s = new Set();
    for (const inn of (view.innings || [])) {
      const st = inn?.state;
      if (!st) continue;
      if (st.striker) s.add(st.striker);
      if (st.nonStriker) s.add(st.nonStriker);
      if (st.bowler) s.add(st.bowler);
      (st.battingCard || []).forEach((b) => { if (b.id) s.add(b.id); });
      (st.bowlingCard || []).forEach((b) => { if (b.id) s.add(b.id); });
      (st.balls || []).forEach((b) => {
        if (b.striker) s.add(b.striker);
        if (b.nonStriker) s.add(b.nonStriker);
        if (b.bowler) s.add(b.bowler);
      });
    }
    return s;
  }, [view.innings]);

  const currentSideXI = match.xi?.[side] || [];
  const rosterPlayers = teamData?.players || [];
  const existingGuests = useMemo(
    () => currentSideXI.filter((p) => p.guest),
    [currentSideXI]
  );

  // Sync checkboxes whenever modal opens or side switches
  useEffect(() => {
    if (!open) return;
    const rosterIdSet = new Set(rosterPlayers.map((p) => p.id));
    const currentRosterPicked = [];
    const currentGuestPicked = [];
    for (const entry of currentSideXI) {
      if (entry.guest) {
        currentGuestPicked.push(entry.id);
      } else if (!rosterPlayers.length || rosterIdSet.has(entry.id)) {
        currentRosterPicked.push(entry.id);
      }
    }
    setSelectedIds(currentRosterPicked);
    setKeepGuestIds(currentGuestPicked);
    setNewGuests([]);
    setLocalErr('');
  }, [open, side, teamData, currentSideXI.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const totalCount = selectedIds.length + keepGuestIds.length + newGuests.length;

  const toggleRosterPlayer = (pid) => {
    setLocalErr('');
    if (selectedIds.includes(pid)) {
      if (usedPlayerIds.has(pid)) {
        const msg = 'Players who have already batted or bowled cannot be removed from Playing 11.';
        setLocalErr(msg);
        notify.error(msg);
        return;
      }
      setSelectedIds((prev) => prev.filter((x) => x !== pid));
    } else {
      if (fixedXI && totalCount >= XI) {
        const msg = `Playing 11 is full (${XI}/${XI}). Untick an unused player first (e.g. Player 11), then select Player 12.`;
        setLocalErr(msg);
        notify.info(msg);
        return;
      }
      setSelectedIds((prev) => [...prev, pid]);
    }
  };

  const toggleExistingGuest = (gid) => {
    setLocalErr('');
    if (keepGuestIds.includes(gid)) {
      if (usedPlayerIds.has(gid)) {
        const msg = 'Players who have already batted or bowled cannot be removed from Playing 11.';
        setLocalErr(msg);
        notify.error(msg);
        return;
      }
      setKeepGuestIds((prev) => prev.filter((x) => x !== gid));
    } else if (!fixedXI || totalCount < XI) {
      setKeepGuestIds((prev) => [...prev, gid]);
    }
  };

  const removeNewGuest = (gid) => {
    setLocalErr('');
    setNewGuests((prev) => prev.filter((g) => g.id !== gid));
  };

  const handleAddSubstitute = async ({ name, role, jerseyNumber }) => {
    const taken = [
      ...rosterPlayers.map((p) => p.name),
      ...existingGuests.map((g) => g.name),
      ...newGuests.map((g) => g.name),
    ].some((n) => String(n || '').trim().toLowerCase() === name.toLowerCase());
    if (taken) throw new Error(`There is already a player named ${name}`);

    if (canEditTeamRoster && !team?.isGuest) {
      const res = await api(`/teams/${team.id}/players`, {
        method: 'POST',
        body: { name, role, jerseyNumber },
      });
      await reload();
      if (res?.player?.id && (!fixedXI || totalCount < XI)) {
        setSelectedIds((prev) => (prev.includes(res.player.id) ? prev : [...prev, res.player.id]));
      }
    } else {
      const nextGuest = { id: `ng-${guestSeed++}`, name, role };
      setNewGuests((prev) => [...prev, nextGuest]);
    }
  };

  const handleSave = async () => {
    if (fixedXI && totalCount !== XI) {
      const msg = `${team.name}: select exactly ${XI} players for Playing 11 (${totalCount}/${XI} selected).`;
      setLocalErr(msg);
      notify.error(msg);
      return;
    }
    if (!fixedXI && totalCount < 2) {
      const msg = `${team.name}: select at least 2 players.`;
      setLocalErr(msg);
      notify.error(msg);
      return;
    }
    const r = await act(() =>
      api(`/matches/${match.id}/playing-xi`, {
        method: 'PUT',
        body: {
          side,
          playerIds: selectedIds,
          keepGuestIds,
          guests: newGuests.map(({ name, role }) => ({ name, role })),
        },
      })
    );
    if (r.ok) {
      notify.success(`Playing 11 updated for ${team.name}!`);
      onClose?.();
    }
  };

  // Merge roster players + any non-guest XI entries not present in fetched roster (fallback)
  const displayedRoster = rosterPlayers.length > 0
    ? rosterPlayers
    : currentSideXI.filter((p) => !p.guest);

  return (
    <Modal open={open} onClose={onClose} title="Change Playing 11" medium>
      <div className="space-y-3 text-sm">
        {/* Team Switcher Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
          {[
            ['home', match.homeTeam],
            ['away', match.awayTeam],
          ].map(([sKey, tObj]) => {
            const active = side === sKey;
            return (
              <button
                key={sKey}
                type="button"
                disabled={busy}
                onClick={() => setSide(sKey)}
                className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-black transition cursor-pointer ${
                  active
                    ? 'bg-navy-900 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                }`}
              >
                <TeamLogo team={tObj} size={18} />
                <span className="truncate">{tObj?.name}</span>
              </button>
            );
          })}
        </div>

        {/* Counter & Quick Guidance */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-slate-600 font-medium">
            Untick an unused player &amp; pick a substitute from squad
          </span>
          <span
            className={`badge font-black ${
              (fixedXI ? totalCount === XI : totalCount >= 2)
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {fixedXI ? `${totalCount}/${XI} Playing` : `${totalCount} Playing`}
          </span>
        </div>

        <ErrorBox message={localErr || loadErr} onRetry={loadErr ? reload : undefined} />

        {/* Squad Checkboxes List */}
        {loading && displayedRoster.length === 0 ? (
          <SkeletonList count={4} />
        ) : (
          <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white px-3">
            {displayedRoster.map((p) => {
              const checked = selectedIds.includes(p.id);
              const isLocked = checked && usedPlayerIds.has(p.id);
              const atCap = fixedXI && !checked && totalCount >= XI;
              return (
                <li key={p.id}>
                  <label
                    className={`flex items-center gap-2.5 py-2 text-xs sm:text-sm ${
                      isLocked || atCap ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-pitch-600"
                      checked={checked}
                      disabled={isLocked || busy}
                      onChange={() => toggleRosterPlayer(p.id)}
                    />
                    <span className="flex-1 font-semibold text-slate-900 truncate">{p.name}</span>
                    {isLocked && (
                      <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600 shrink-0">
                        Played
                      </span>
                    )}
                    <span className="text-[11px] text-slate-500 shrink-0">
                      {p.role}{p.jerseyNumber != null ? ` · #${p.jerseyNumber}` : ''}
                    </span>
                  </label>
                </li>
              );
            })}

            {existingGuests.map((g) => {
              const checked = keepGuestIds.includes(g.id);
              const isLocked = checked && usedPlayerIds.has(g.id);
              return (
                <li key={g.id}>
                  <label className={`flex items-center gap-2.5 py-2 text-xs sm:text-sm ${isLocked ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}>
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-pitch-600"
                      checked={checked}
                      disabled={isLocked || busy}
                      onChange={() => toggleExistingGuest(g.id)}
                    />
                    <span className="flex-1 font-semibold text-slate-900 truncate">
                      {g.name} <span className="badge bg-blue-100 text-blue-700 text-[10px]">Guest</span>
                    </span>
                    {isLocked && (
                      <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600 shrink-0">
                        Played
                      </span>
                    )}
                    <span className="text-[11px] text-slate-500 shrink-0">{g.role}</span>
                  </label>
                </li>
              );
            })}

            {newGuests.map((g) => (
              <li key={g.id} className="flex items-center gap-2.5 py-2 text-xs sm:text-sm">
                <span className="flex h-4 w-4 items-center justify-center rounded bg-pitch-600 text-white shrink-0">
                  <Check className="h-3 w-3" />
                </span>
                <span className="flex-1 font-semibold text-slate-900 truncate">
                  {g.name} <span className="badge bg-emerald-100 text-emerald-700 text-[10px]">New</span>
                </span>
                <span className="text-[11px] text-slate-500 shrink-0">{g.role}</span>
                <button
                  type="button"
                  onClick={() => removeNewGuest(g.id)}
                  className="text-slate-400 hover:text-red-600 cursor-pointer"
                  aria-label={`Remove ${g.name}`}
                >
                  <X className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
          <button
            type="button"
            disabled={busy}
            onClick={() => setAddOpen(true)}
            className="btn btn-outline !py-1.5 !px-3 text-xs font-bold"
          >
            <UserPlus className="h-3.5 w-3.5" /> Add Player
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button type="button" onClick={onClose} disabled={busy} className="btn btn-outline !py-1.5 !px-3 text-xs">
              Cancel
            </button>
            <button
              type="button"
              disabled={busy || (fixedXI ? totalCount !== XI : totalCount < 2)}
              onClick={handleSave}
              className="btn btn-green !py-1.5 !px-4 text-xs sm:text-sm font-black"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              <span>Save Playing 11</span>
            </button>
          </div>
        </div>
      </div>

      <AddPlayerModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        teamName={team?.name || 'Team'}
        onAdd={handleAddSubstitute}
      />
    </Modal>
  );
}

function EditMatchPlayerModal({ player, isOffline, onClose, onSave, onChangeSelection }) {
  const [f, setF] = useState({ name: '', role: 'Batsman', jersey: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (player) {
      setF({
        name: player.name || '',
        role: player.role || 'Batsman',
        jersey: player.jerseyNumber !== undefined && player.jerseyNumber !== null ? String(player.jerseyNumber) : '',
      });
      setErr('');
    }
  }, [player]);

  const submit = async (e) => {
    e.preventDefault();
    if (!f.name.trim()) return setErr('Enter the player name');
    setBusy(true);
    setErr('');
    try {
      await onSave({
        name: f.name.trim(),
        role: f.role,
        jerseyNumber: f.jersey === '' ? null : Number(f.jersey),
      });
      onClose();
    } catch (x) {
      setErr(x.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={!!player} onClose={onClose} title={`Edit ${player?.kind === 'bowler' ? 'Bowler' : 'Batter'}`} overflowVisible>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <ErrorBox message={err} />
        <div>
          <label className="label" htmlFor="edit-player-name">Player Name</label>
          <input
            id="edit-player-name"
            className="input font-semibold"
            maxLength={60}
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
            required
          />
        </div>
        {!isOffline && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="edit-player-role">Role</label>
              <DropdownSelect
                id="edit-player-role"
                value={f.role}
                onChange={(v) => setF({ ...f, role: v })}
                options={['Batsman', 'Bowler', 'All-rounder', 'Wicket Keeper']}
              />
            </div>
            <div>
              <label className="label" htmlFor="edit-player-jersey">Jersey # (optional)</label>
              <input
                id="edit-player-jersey"
                className="input"
                type="number"
                min={0}
                max={999}
                value={f.jersey}
                onChange={(e) => setF({ ...f, jersey: e.target.value })}
              />
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          {player?.isUnbowledSelection ? (
            <button
              type="button"
              onClick={() => onChangeSelection?.(player.slotKey)}
              className="btn btn-outline text-xs"
            >
              Choose Different {player.kind === 'bowler' ? 'Bowler' : 'Batter'}
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2 ml-auto">
            <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
            <button className="btn btn-green font-bold" disabled={busy}>
              {busy ? 'Saving…' : 'Save Player'}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function EditMatchDialog({ open, onClose, match, onSave, busy }) {
  const [name, setName] = useState(match.name || '');
  const [venue, setVenue] = useState(match.venue || '');
  const [date, setDate] = useState(match.date ? new Date(match.date).toISOString().slice(0, 10) : '');
  const [format, setFormat] = useState(match.format || 'T20');
  const [overs, setOvers] = useState(match.overs || 20);
  const [tossWinner, setTossWinner] = useState(match.toss?.winner || match.homeTeam?.id);
  const [tossDecision, setTossDecision] = useState(match.toss?.decision || 'bat');
  const [tournamentRound, setTournamentRound] = useState(match.tournamentRound || 'Round 1');

  const handleSubmit = async (e) => {
    e.preventDefault();
    await onSave({
      name: name.trim(),
      venue: venue.trim(),
      date: date || undefined,
      format,
      overs: Number(overs) || 20,
      tossWinner,
      tossDecision,
      ...(match.tournament ? { tournamentRound } : {}),
    });
  };

  return (
    <Modal open={open} onClose={onClose} title="Edit Match Details">
      <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
        <div>
          <label className="label">Match Name *</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Format</label>
            <DropdownSelect
              value={format}
              onChange={(val) => {
                setFormat(val);
                if (val === 'T10') setOvers(10);
                else if (val === 'T20') setOvers(20);
                else if (val === 'ODI') setOvers(50);
              }}
              options={[
                { value: 'T10', label: 'T10 (10 Overs)' },
                { value: 'T20', label: 'T20 (20 Overs)' },
                { value: 'ODI', label: 'ODI (50 Overs)' },
                { value: 'Custom', label: 'Custom Overs' },
              ]}
            />
          </div>
          <div>
            <label className="label">Overs</label>
            <input
              type="number"
              className="input font-semibold"
              min={1}
              max={50}
              value={overs}
              disabled={format !== 'Custom'}
              onChange={(e) => setOvers(e.target.value)}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Toss Winner</label>
            <DropdownSelect
              value={tossWinner}
              onChange={setTossWinner}
              options={[
                { value: match.homeTeam?.id, label: `${match.homeTeam?.name} (Home)` },
                { value: match.awayTeam?.id, label: `${match.awayTeam?.name} (Away)` },
              ]}
            />
          </div>
          <div>
            <label className="label">Elected To</label>
            <DropdownSelect
              value={tossDecision}
              onChange={setTossDecision}
              options={[
                { value: 'bat', label: 'Bat First' },
                { value: 'bowl', label: 'Bowl First' },
              ]}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Venue / Ground</label>
            <input className="input" value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="e.g. Ground 1" />
          </div>
          <div>
            <label className="label">Date</label>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
        {match.tournament && (
          <div>
            <label className="label">Tournament Round / Stage</label>
            <DropdownSelect
              value={tournamentRound}
              onChange={setTournamentRound}
              options={TOURNAMENT_ROUND_OPTIONS.includes(tournamentRound)
                ? TOURNAMENT_ROUND_OPTIONS
                : [tournamentRound, ...TOURNAMENT_ROUND_OPTIONS]}
            />
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2 pt-2 border-t">
          <button type="button" className="btn btn-outline" onClick={onClose}>Cancel</button>
          <button type="submit" disabled={busy} className="btn btn-green flex items-center gap-1.5 font-bold">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>Save Changes</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
