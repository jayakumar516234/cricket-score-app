import { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import {
  X,
  Loader2,
  Users,
  Shield,
  Trophy,
  Zap,
  ChevronDown,
  ChevronUp,
  Coins,
  Check,
  Edit2,
  MapPin,
  RotateCw,
  Sparkles,
  Radio,
} from 'lucide-react';
import { api } from '../api.js';
import { useFetch, seedCache, invalidateCache } from '../useFetch.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useMenuConfig } from '../context/MenuConfigContext.jsx';
import { ErrorBox, SkeletonForm, TeamLogo, DropdownSelect, Modal, notify } from '../components/ui.jsx';
import { SubscriptionPlanCard } from '../components/SubscriptionPlanCard.jsx';
import { playCoinFlipSound, playCoinWinSound } from '../utils/audio.js';
import { createOfflineMatch, getOfflineTeams } from '../utils/offlineStorage.js';

export default function CreateMatch() {
  const nav = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, isSuper } = useAuth();
  const { features } = useMenuConfig() || {};
  const showOfflineFeature = Boolean(features?.offlineModeEnabled);
  const isAdmin = isSuper || user?.role === 'admin';

  const { data, loading, error } = useFetch('/teams?limit=100', { useCache: false });
  const { data: subData, reload: reloadSub } = useFetch(
    features?.subscriptionEnabled && !isAdmin ? '/subscriptions/me' : null
  );
  const activeLiveMatch = data?.activeLiveMatch;
  const liveMatchBlocked = Boolean(activeLiveMatch && !isSuper);
  const subInfo = subData?.subscription;
  const subUsage = subData?.usage;
  const subQuota = subData?.quota;
  const monthlyMatchBlocked = Boolean(
    features?.subscriptionEnabled &&
    !isAdmin &&
    (subQuota
      ? !subQuota.allowed
      : (subInfo &&
         !subInfo.unlimitedMatches &&
         subInfo.monthlyMatchLimit !== null &&
         (subUsage?.monthlyMatchesUsed ?? 0) >= subInfo.monthlyMatchLimit &&
         (subInfo.matchCredits ?? 0) <= 0))
  );
  const usingCreditNow = Boolean(features?.subscriptionEnabled && !isAdmin && subQuota?.consumesCredit);
  const [upgradeOpen, setUpgradeOpen] = useState(false);

  const [f, setF] = useState(() => {
    let savedOvers = 10;
    let savedVenue = '';
    try {
      const ov = Number(localStorage.getItem('cricket_last_overs'));
      if (Number.isInteger(ov) && ov >= 1 && ov <= 100) savedOvers = ov;
      savedVenue = localStorage.getItem('cricket_last_venue') || '';
    } catch {}
    const fmt = savedOvers === 20 ? 'T20' : savedOvers === 10 ? 'T10' : savedOvers === 50 ? 'ODI' : 'Custom';
    return {
      name: '',
      homeTeam: searchParams.get('home') || '',
      awayTeam: searchParams.get('away') || '',
      guestTeamName: 'Guest XI',
      format: fmt,
      overs: savedOvers,
      date: '',
      venue: savedVenue,
      tossWinner: '',
      tossDecision: 'bat',
      tieBreaker: 'tie',
      mode: (showOfflineFeature && typeof window !== 'undefined' && localStorage.getItem('cricket_scoring_mode') === 'offline') ? 'offline' : 'online',
    };
  });

  // Force online mode when offline mode is disabled globally
  useEffect(() => {
    if (!showOfflineFeature && f.mode !== 'online') {
      setF((p) => ({ ...p, mode: 'online' }));
    }
  }, [showOfflineFeature, f.mode]);

  const defaultGuestList = () =>
    Array.from({ length: 11 }, (_, i) => ({
      name: `Player ${i + 1}`,
      role: i < 4 ? 'Batsman' : i === 4 ? 'Wicket Keeper' : i < 7 ? 'All-rounder' : 'Bowler',
    }));

  const [guestPlayers, setGuestPlayers] = useState(defaultGuestList);
  const [guestPlayersDirty, setGuestPlayersDirty] = useState(false);

  const [coinModalOpen, setCoinModalOpen] = useState(false);
  const [guestModalOpen, setGuestModalOpen] = useState(false);
  const [guestModalError, setGuestModalError] = useState('');
  const [showMoreSettings, setShowMoreSettings] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  // Flip Coin is only shown if enabled in Settings (default: false / OFF)
  const showCoinFlip = typeof window !== 'undefined' && localStorage.getItem('cricket_coin_flip') === 'true';

  const set = (patch) => setF((p) => ({ ...p, ...patch }));

  const offlineTeamsList = useMemo(() => {
    const list = getOfflineTeams();
    if (list.length === 0) {
      const t1 = {
        id: 'local_team_1',
        name: 'Team Alpha',
        isLocal: true,
        canManage: true,
        playerCount: 11,
        players: Array.from({ length: 11 }, (_, i) => ({
          name: `Alpha Player ${i + 1}`,
          role: i < 4 ? 'Batsman' : i === 4 ? 'Wicket Keeper' : i < 7 ? 'All-rounder' : 'Bowler',
        })),
      };
      const t2 = {
        id: 'local_team_2',
        name: 'Team Beta',
        isLocal: true,
        canManage: true,
        playerCount: 11,
        players: Array.from({ length: 11 }, (_, i) => ({
          name: `Beta Player ${i + 1}`,
          role: i < 4 ? 'Batsman' : i === 4 ? 'Wicket Keeper' : i < 7 ? 'All-rounder' : 'Bowler',
        })),
      };
      return [t1, t2];
    }
    return list;
  }, []);

  const combinedTeams = useMemo(() => {
    const onlineList = data?.items || [];
    if (showOfflineFeature && f.mode === 'offline') {
      return [...offlineTeamsList, ...onlineList];
    }
    return onlineList;
  }, [data, f.mode, offlineTeamsList, showOfflineFeature]);

  // "Your Team (Home)" must ONLY contain the user's own registered squad:
  // - Never include guest teams or opponent teams
  // - Never include dummy local teams unless offline mode is enabled
  // - For regular users (non-admin), ONLY their own registered team (t.isOwn)
  // - For admin/superadmin, their own team or official non-guest teams they manage
  const myTeams = useMemo(
    () =>
      (combinedTeams || []).filter((t) => {
        if (t.isGuest || t.isOpponent) return false;
        if (t.isLocal && !showOfflineFeature) return false;
        if ((t.playerCount || 11) < 11) return false;
        if (!isAdmin) {
          return Boolean(t.isOwn || (user?._id && String(t.createdBy?._id || t.createdBy) === String(user._id)));
        }
        return t.canManage !== false;
      }),
    [combinedTeams, isAdmin, showOfflineFeature, user?._id]
  );

  // Fetch connections for selected homeTeam if not admin
  const { data: connData, loading: connLoading } = useFetch(
    f.homeTeam && !isAdmin && f.mode !== 'offline' ? `/teams/${f.homeTeam}/connections` : null
  );

  useEffect(() => {
    if (!f.homeTeam && myTeams.length > 0) {
      set({ homeTeam: myTeams[0].id });
    }
  }, [myTeams, f.homeTeam]);

  const opponents = useMemo(() => {
    if (isAdmin || (showOfflineFeature && f.mode === 'offline')) {
      return (combinedTeams || []).filter((t) => t.id !== f.homeTeam && (t.playerCount || 11) >= 11);
    }
    if (!f.homeTeam) return [];
    const connectedList = connData?.connected?.map((c) => c.team) || [];
    // Also include guest teams created by this user from combinedTeams
    const myGuests = (combinedTeams || []).filter((t) => (t.isGuest || t.isOpponent) && t.id !== f.homeTeam);
    const map = new Map();
    for (const t of [...connectedList, ...myGuests]) {
      if (t && t.id && (t.playerCount || 11) >= 11) {
        map.set(t.id, t);
      }
    }
    return Array.from(map.values());
  }, [isAdmin, showOfflineFeature, f.mode, combinedTeams, f.homeTeam, connData]);

  // Options for opponent select dropdown (Regular opponents + Saved Guest Opponents + New Guest XI)
  const opponentOptions = useMemo(() => {
    const regular = [];
    const savedGuests = [];

    opponents.forEach((t) => {
      if (t.isGuest) {
        savedGuests.push({
          value: t.id,
          label: `👤 ${t.name} (Guest${t.code ? ` · ${t.code}` : ''})`,
        });
      } else {
        regular.push({
          value: t.id,
          label: `${t.name} (${t.playerCount || 11}p)`,
        });
      }
    });

    const list = [...regular, ...savedGuests];
    list.push({
      value: 'guest',
      label: '➕ New Guest XI (New Opponent)',
    });
    return list;
  }, [opponents]);

  // Auto-default awayTeam to last played/selected opponent for this homeTeam, or first opponent or 'guest'
  useEffect(() => {
    if (f.homeTeam && !connLoading && !f.awayTeam) {
      try {
        const lastAway = localStorage.getItem(`cricket_last_opponent_${f.homeTeam}`);
        if (lastAway && (lastAway === 'guest' || opponents.some((t) => t.id === lastAway))) {
          set({ awayTeam: lastAway });
          return;
        }
      } catch {}
      if (opponents.length > 0) {
        set({ awayTeam: opponents[0].id });
      } else {
        set({ awayTeam: 'guest' });
      }
    }
  }, [f.homeTeam, connLoading, opponents, f.awayTeam]);

  const home = combinedTeams.find((t) => t.id === f.homeTeam);
  const awayDoc =
    (combinedTeams || []).find((t) => t.id === f.awayTeam) ||
    connData?.connected?.map((c) => c.team).find((t) => t.id === f.awayTeam);
  const isOpponentGuest = f.awayTeam === 'guest' || Boolean(awayDoc?.isGuest);
  const requiresOpponentApproval = Boolean(
    f.mode !== 'offline' &&
    awayDoc &&
    !isOpponentGuest &&
    !isAdmin &&
    (!awayDoc.createdBy || String(awayDoc.createdBy) !== String(user?.id || user?._id || ''))
  );
  const effectiveAway = isOpponentGuest
    ? {
        id: f.awayTeam === 'guest' ? 'guest' : awayDoc?.id,
        name: f.guestTeamName.trim() || awayDoc?.name || 'Guest XI',
        isGuest: true,
      }
    : awayDoc;

  const [homePlayerIds, setHomePlayerIds] = useState([]);
  const [homePlayers, setHomePlayers] = useState([]);
  const [homeXiExpanded, setHomeXiExpanded] = useState(false);

  const { data: homeTeamDetail, loading: homeTeamLoading } = useFetch(
    requiresOpponentApproval && f.homeTeam ? `/teams/${f.homeTeam}` : null,
    { useCache: false }
  );

  useEffect(() => {
    const list = homeTeamDetail?.players || [];
    setHomePlayers(list);
    setHomePlayerIds(list.slice(0, 11).map((p) => p.id));
  }, [homeTeamDetail, f.homeTeam]);

  const toggleHomeXiPlayer = (pid) => {
    setErrors((prev) => ({ ...prev, homePlayerIds: '' }));
    setHomePlayerIds((prev) => {
      if (prev.includes(pid)) return prev.filter((x) => x !== pid);
      if (prev.length >= 11) return prev;
      return [...prev, pid];
    });
  };

  // When an existing guest team is selected, fetch its fresh squad so saved player names load accurately
  const { data: awayTeamData } = useFetch(
    f.awayTeam && f.awayTeam !== 'guest' && awayDoc?.isGuest ? `/teams/${f.awayTeam}` : null,
    { useCache: false }
  );

  useEffect(() => {
    setGuestPlayersDirty(false);
    if (f.awayTeam === 'guest') {
      setGuestPlayers(defaultGuestList());
    }
  }, [f.awayTeam]);

  useEffect(() => {
    if (!guestPlayersDirty && f.awayTeam && f.awayTeam !== 'guest' && awayTeamData?.players && awayTeamData.players.length >= 2) {
      setGuestPlayers(
        awayTeamData.players.map((p, idx) => ({
          name: p.name || `Player ${idx + 1}`,
          role: p.role || (idx < 4 ? 'Batsman' : idx === 4 ? 'Wicket Keeper' : idx < 7 ? 'All-rounder' : 'Bowler'),
        }))
      );
    }
  }, [awayTeamData, f.awayTeam, guestPlayersDirty]);

  // Auto-sync guest team name if selecting an existing guest team
  useEffect(() => {
    if (f.awayTeam === 'guest') {
      if (!f.guestTeamName || f.guestTeamName === awayDoc?.name) {
        set({ guestTeamName: 'Guest XI' });
      }
    } else if (awayDoc?.isGuest && awayDoc.name) {
      set({ guestTeamName: awayDoc.name });
    }
  }, [f.awayTeam, awayDoc]);

  // Auto-select toss winner to home team if empty
  useEffect(() => {
    if (!f.tossWinner && home) {
      set({ tossWinner: home.id });
    }
  }, [home, f.tossWinner]);

  // Precise Toss Winner state tracking
  const isHomeWinner = f.tossWinner && home && String(f.tossWinner) === String(home.id);
  const isAwayWinner =
    f.tossWinner &&
    effectiveAway &&
    (f.tossWinner === 'guest' || String(f.tossWinner) === String(effectiveAway.id));
  const tossWinnerTeam = isHomeWinner ? home : isAwayWinner ? effectiveAway : null;

  const handleOversChange = (e) => {
    const raw = e.target.value.replace(/\D/g, '');
    const num = raw === '' ? '' : Math.min(100, Math.max(1, Number(raw)));
    set({
      overs: num,
      format: num === 20 ? 'T20' : num === 10 ? 'T10' : num === 50 ? 'ODI' : 'Custom',
    });
  };

  const handlePresetClick = (ov) => {
    set({
      overs: ov,
      format: ov === 20 ? 'T20' : ov === 10 ? 'T10' : ov === 50 ? 'ODI' : 'Custom',
    });
  };

  // Fun Interactive Coin Toss Spin
  const spinTossCoin = () => {
    if (!home || !effectiveAway || isSpinningCoin) return;
    setIsSpinningCoin(true);
    let counter = 0;
    const interval = setInterval(() => {
      counter++;
      set({ tossWinner: counter % 2 === 0 ? home.id : effectiveAway.id });
      if (counter >= 10) {
        clearInterval(interval);
        // Random final winner
        const winner = Math.random() < 0.5 ? home.id : effectiveAway.id;
        set({ tossWinner: winner });
        setIsSpinningCoin(false);
      }
    }, 80);
  };

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (!f.homeTeam) er.homeTeam = 'Choose your team';
    if (!f.awayTeam) er.awayTeam = 'Choose opponent team';
    if (f.homeTeam && f.awayTeam !== 'guest' && f.homeTeam === f.awayTeam) {
      er.awayTeam = 'Opponent must be a different team';
    }
    const finalOvers = Number(f.overs);
    if (f.format === 'Custom' && (!Number.isInteger(finalOvers) || finalOvers < 1 || finalOvers > 100)) {
      er.overs = 'Enter overs (1 - 100)';
    }
    if (!f.tossWinner) er.tossWinner = 'Select toss winner';

    if (isOpponentGuest) {
      const seenNames = new Set();
      for (let i = 0; i < guestPlayers.length; i++) {
        const pName = (guestPlayers[i].name || '').trim();
        if (!pName) {
          er.guestTeam = `Player ${i + 1} name cannot be empty`;
          break;
        }
        const key = pName.toLowerCase();
        if (seenNames.has(key)) {
          er.guestTeam = `Two players have duplicate name: "${pName}"`;
          break;
        }
        seenNames.add(key);
      }
    }

    if (requiresOpponentApproval) {
      if (homeTeamLoading && homePlayers.length === 0) {
        er.homePlayerIds = `Loading ${home?.name || 'your team'}'s squad... Please wait a moment and try again`;
      } else if (homePlayers.length < 11) {
        er.homePlayerIds = `${home?.name || 'Your team'} needs at least 11 players in Squad before sending a match request`;
      } else if (homePlayerIds.length !== 11) {
        er.homePlayerIds = `Select 11 players for ${home?.name || 'your team'} before sending the match request (${homePlayerIds.length}/11 selected)`;
      }
    }

    setErrors(er);
    const firstErr =
      er.homeTeam ||
      er.awayTeam ||
      er.overs ||
      er.tossWinner ||
      er.guestTeam ||
      er.homePlayerIds ||
      '';
    setFormError(firstErr);
    if (Object.keys(er).length) {
      if (firstErr) notify.error(firstErr);
      return;
    }
    setBusy(true);

    try {
      if (liveMatchBlocked) {
        const msg = `You currently have a live match in progress ("${activeLiveMatch.name}"). Complete or end that match before starting a new one.`;
        setFormError(msg);
        notify.error(msg);
        setBusy(false);
        return;
      }
      if (f.mode !== 'offline' && monthlyMatchBlocked) {
        setUpgradeOpen(true);
        const msg = `Monthly free matches finished. Buy 1 match for ₹${subInfo?.perMatchPrice ?? 5}, 22 matches for ₹100, or subscribe to Monthly Unlimited.`;
        setFormError(msg);
        notify.error(msg);
        setBusy(false);
        return;
      }

      const isGuest = f.awayTeam === 'guest';
      const body = {
        name: f.name,
        homeTeam: f.homeTeam,
        awayTeam: isGuest ? 'guest' : f.awayTeam,
        isGuestOpponent: isGuest,
        guestTeam: isGuest
          ? {
              name: f.guestTeamName.trim() || 'Guest XI',
              players: guestPlayers.map((p, idx) => ({
                name: p.name.trim() || `Player ${idx + 1}`,
                role: p.role,
              })),
            }
          : isOpponentGuest
          ? {
              name: f.guestTeamName.trim() || awayDoc?.name || 'Guest XI',
              ...(guestPlayersDirty
                ? {
                    players: guestPlayers.map((p, idx) => ({
                      name: p.name.trim() || `Player ${idx + 1}`,
                      role: p.role,
                    })),
                  }
                : {}),
            }
          : undefined,
        format: Number(f.overs) === 20 ? 'T20' : Number(f.overs) === 10 ? 'T10' : Number(f.overs) === 50 ? 'ODI' : 'Custom',
        overs: Number(f.overs) || 20,
        date: f.date ? new Date(f.date).toISOString() : undefined,
        venue: f.venue,
        tossWinner: f.tossWinner === 'guest' ? 'guest' : f.tossWinner,
        tossDecision: f.tossDecision,
        tieBreaker: f.tieBreaker,
        ...(requiresOpponentApproval ? { homePlayerIds } : {}),
      };

      if (f.mode === 'offline') {
        let homeDoc = home || { id: 'home_local', name: 'Home Team', players: [] };
        let awayDocFinal = effectiveAway || { id: 'away_local', name: 'Opponent', players: [] };
        if ((!homeDoc.players || !homeDoc.players.length) && f.homeTeam && !String(f.homeTeam).startsWith('local_')) {
          const hd = await api(`/teams/${f.homeTeam}`).catch(() => null);
          if (hd?.players?.length) homeDoc = { ...homeDoc, players: hd.players };
        }
        if (isGuest) {
          awayDocFinal = {
            ...awayDocFinal,
            players: guestPlayers.map((p, idx) => ({ id: `g_${idx + 1}`, name: p.name.trim() || `Player ${idx + 1}`, role: p.role })),
          };
        } else if ((!awayDocFinal.players || !awayDocFinal.players.length) && f.awayTeam && !String(f.awayTeam).startsWith('local_')) {
          const ad = await api(`/teams/${f.awayTeam}`).catch(() => null);
          if (ad?.players?.length) awayDocFinal = { ...awayDocFinal, players: ad.players };
        }
        const offlineMatch = createOfflineMatch({
          name: f.name || `${homeDoc.name} vs ${awayDocFinal.name}`,
          homeTeam: homeDoc,
          awayTeam: awayDocFinal,
          format: Number(f.overs) === 20 ? 'T20' : Number(f.overs) === 10 ? 'T10' : Number(f.overs) === 50 ? 'ODI' : 'Custom',
          overs: Number(f.overs) || 10,
          venue: f.venue,
          tossWinner: f.tossWinner === 'guest' ? awayDocFinal.id : f.tossWinner || homeDoc.id,
          tossDecision: f.tossDecision || 'bat',
          ownerUserId: user?.id || user?._id || null,
        });
        nav(`/matches/${offlineMatch.id}`);
        return;
      }

      const res = await api('/matches', { method: 'POST', body });
      try {
        const savedAwayId = res?.match?.awayTeam?.id || (isGuest ? 'guest' : f.awayTeam);
        localStorage.setItem(`cricket_last_opponent_${f.homeTeam}`, savedAwayId);
        if (Number(f.overs) > 0) localStorage.setItem('cricket_last_overs', String(Number(f.overs)));
        if (f.venue?.trim()) localStorage.setItem('cricket_last_venue', f.venue.trim());
      } catch {}
      // In default Open Squad mode, skip the 15-player picker screen and enter the live match directly
      let initialView = res?.match ? res : null;
      if (res?.match?.id && res?.match?.status === 'scheduled' && res?.match?.fixedXI === false) {
        const started = await api(`/matches/${res.match.id}/start`, {
          method: 'POST',
          body: { fixedXI: false, home: { playerIds: [], guests: [] }, away: { playerIds: [], guests: [] } },
        }).catch(() => null);
        if (started?.match) initialView = started;
      }
      if (initialView?.match?.id) {
        seedCache(`/matches/${initialView.match.id}`, initialView);
      }
      invalidateCache('/matches');
      if (res?.match?.status === 'pending') {
        notify.success(`Match request sent to ${effectiveAway?.name || 'opponent'}!`);
      }
      nav(`/matches/${res.match.id}`);
    } catch (err) {
      const msg = err.message || 'Unable to start the match. Please check your details and try again.';
      setFormError(msg);
      notify.error(msg);
      setBusy(false);
    }
  };

  if (loading && myTeams.length === 0 && f.mode !== 'offline') return <SkeletonForm />;
  if (error && myTeams.length === 0 && f.mode !== 'offline') return <ErrorBox message={error} />;

  if (myTeams.length === 0 && f.mode !== 'offline') {
    return (
      <div className="mx-auto max-w-md w-full py-6 px-3">
        <div className="rounded-3xl bg-white p-6 text-center shadow-xl border border-slate-200">
          <div className="flex h-12 w-12 mx-auto items-center justify-center rounded-2xl bg-amber-50 text-amber-600 mb-3">
            <Shield className="h-6 w-6" />
          </div>
          <h1 className="font-black text-slate-900 text-lg">Create Your Team First</h1>
          <p className="mt-1 text-xs text-slate-500 max-w-xs mx-auto">
            You need a squad with at least 11 players before starting a live scoring match.
          </p>
          <Link
            to="/teams/new"
            className="btn btn-green bg-emerald-600 hover:bg-emerald-700 text-white font-black mt-4 shadow-md text-xs py-2 px-5 inline-flex items-center gap-1.5"
          >
            Create Squad Now
          </Link>
        </div>
      </div>
    );
  }

  const homeOptions = myTeams.map((t) => ({ value: t.id, label: t.name }));

  return (
    <div className="mx-auto max-w-md w-full py-1 sm:py-3 px-2 sm:px-0">
      {/* 🏟️ ARENA MATCH SETUP POPUP CARD */}
      <div className="relative overflow-hidden rounded-3xl bg-white shadow-2xl border border-slate-200/90 backdrop-blur-md">
        
        {/* Top Compact Header & Slim VS Strip */}
        <div className="relative bg-gradient-to-r from-navy-950 via-slate-900 to-navy-900 p-3 text-white overflow-hidden space-y-2.5">
          <div className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-emerald-500/20 blur-xl" />

          <div className="relative flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-tr from-emerald-500 to-pitch-400 text-navy-950 font-black">
                <Trophy className="h-4 w-4" />
              </div>
              <div>
                <h1 className="text-sm sm:text-base font-black tracking-tight text-white leading-tight">
                  Start Match
                </h1>
                <p className="text-[10px] text-slate-300">Quick 1-step setup</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => nav(-1)}
              className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition"
              aria-label="Close"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* ⚠️ MONTHLY MATCH QUOTA REACHED OR CREDIT ACTIVE BANNER */}
          {monthlyMatchBlocked && f.mode !== 'offline' && (
            <div className="rounded-xl border border-amber-400/80 bg-amber-500/15 p-2.5 text-left flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="badge bg-amber-400 text-navy-950 text-[9px] font-black uppercase px-1.5 py-0.2">
                  Free Limit Used ({subInfo?.monthlyMatchLimit ?? 5}/{subInfo?.monthlyMatchLimit ?? 5})
                </span>
                <p className="text-[11px] text-slate-200 mt-0.5 truncate">
                  ₹{subInfo?.perMatchPrice ?? 5}/match · 22 matches ₹100 · Monthly Unlimited ₹59
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUpgradeOpen(true)}
                className="btn bg-amber-400 hover:bg-amber-300 text-navy-950 font-black text-[11px] !py-1 !px-2.5 rounded-lg shrink-0"
              >
                Buy / Upgrade
              </button>
            </div>
          )}
          {!monthlyMatchBlocked && usingCreditNow && f.mode !== 'offline' && (
            <div className="rounded-xl border border-emerald-400/60 bg-emerald-500/15 p-2 text-left flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-emerald-200 truncate">
                5/5 monthly free used · Using 1 Match Credit ({subQuota?.matchCredits} left)
              </span>
              <button
                type="button"
                onClick={() => setUpgradeOpen(true)}
                className="text-[10.5px] font-black text-emerald-300 hover:underline shrink-0"
              >
                Top up
              </button>
            </div>
          )}

          {/* ⚠️ LIVE MATCH ACTIVE WARNING BANNER */}
          {liveMatchBlocked && (
            <div className="rounded-xl border border-amber-400/80 bg-amber-500/15 p-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[11px] font-bold text-amber-200 block truncate">
                  Live: {activeLiveMatch.name}
                </span>
                <span className="text-[10px] text-slate-300">End current match to start a new one</span>
              </div>
              <Link
                to={`/matches/${activeLiveMatch.id}`}
                className="btn bg-amber-400 hover:bg-amber-300 text-navy-950 font-black text-[11px] !py-1 !px-2.5 rounded-lg shrink-0"
              >
                Resume
              </Link>
            </div>
          )}

          {/* ⚔️ Slim VS Preview Bar */}
          <div className="rounded-xl bg-white/8 border border-white/10 px-2.5 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              {home ? <TeamLogo team={home} size={22} /> : <Shield className="h-4 w-4 text-emerald-400 shrink-0" />}
              <span className="text-xs font-black truncate text-white">{home?.name || 'Your Team'}</span>
            </div>

            <div className="flex flex-col items-center shrink-0 px-1">
              <span className="rounded-full bg-gradient-to-tr from-amber-500 to-rose-600 px-1.5 py-0.5 text-[9px] font-black text-white">
                VS
              </span>
              <span className="text-[9.5px] font-bold text-amber-300 mt-0.5">
                {f.overs ? `${f.overs} ov` : 'Match'}
              </span>
            </div>

            <div className="flex items-center justify-end gap-1.5 min-w-0 flex-1 text-right">
              <span className="text-xs font-black truncate text-white">{effectiveAway?.name || 'Opponent'}</span>
              {effectiveAway?.isGuest ? (
                <Users className="h-4 w-4 text-amber-400 shrink-0" />
              ) : effectiveAway ? (
                <TeamLogo team={effectiveAway} size={22} />
              ) : (
                <Shield className="h-4 w-4 text-blue-400 shrink-0" />
              )}
            </div>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={submit} noValidate className="p-3 space-y-2.5 bg-slate-50/60">
          <ErrorBox message={formError} />

          {/* ⚡ 1-Tap Instant Ground Match Bar */}
          {!liveMatchBlocked && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-2.5 py-1.5 text-[11px]">
              <span className="font-bold text-emerald-900 truncate">
                Need a quick game on the ground?
              </span>
              <button
                type="button"
                onClick={() => {
                  const defaultHome = f.homeTeam || myTeams[0]?.id || '';
                  set({
                    homeTeam: defaultHome,
                    awayTeam: 'guest',
                    guestTeamName: 'Guest XI',
                    tossWinner: defaultHome,
                    tossDecision: 'bat',
                  });
                }}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-2 py-1 text-[10.5px] font-black text-white transition"
              >
                <Zap className="h-3 w-3" /> Quick Guest XI
              </button>
            </div>
          )}

          {/* Scoring Mode Switcher: Only shown when Super Admin enables offline mode */}
          {showOfflineFeature && (
            <div className="flex items-center justify-between p-1 rounded-xl bg-white border border-slate-200 shadow-2xs gap-1">
              <button
                type="button"
                onClick={() => {
                  set({ mode: 'online' });
                  localStorage.setItem('cricket_scoring_mode', 'online');
                }}
                className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-black transition-all ${
                  f.mode === 'online'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                Live
              </button>
              <button
                type="button"
                onClick={() => {
                  set({ mode: 'offline' });
                  localStorage.setItem('cricket_scoring_mode', 'offline');
                }}
                className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-black transition-all ${
                  f.mode === 'offline'
                    ? 'bg-amber-500 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                Offline
              </button>
            </div>
          )}

          {/* 1. TEAMS SELECTION */}
          <div className="rounded-2xl border border-slate-200 bg-white p-2.5 space-y-2 shadow-2xs">
            <div className="space-y-1">
              <label htmlFor="home" className="text-[10px] font-black uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Your Team
              </label>
              <DropdownSelect
                id="home"
                value={f.homeTeam}
                onChange={(id) => set({ homeTeam: id, awayTeam: f.awayTeam === id ? '' : f.awayTeam, tossWinner: id })}
                options={homeOptions}
                placeholder="Select squad"
                error={!!errors.homeTeam}
                buttonClassName="!py-1.5 !px-2.5 text-xs sm:text-sm font-bold min-h-[36px] w-full"
              />
            </div>

            <div className="space-y-1 pt-1.5 border-t border-slate-100">
              <label htmlFor="away" className="text-[10px] font-black uppercase tracking-wider text-blue-800 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                Opponent Team
              </label>
              <DropdownSelect
                id="away"
                value={f.awayTeam}
                onChange={(id) => set({ awayTeam: id, tossWinner: f.tossWinner || f.homeTeam })}
                options={opponentOptions}
                placeholder={connLoading ? 'Loading...' : 'Select Opponent'}
                error={!!errors.awayTeam}
                buttonClassName="!py-1.5 !px-2.5 text-xs sm:text-sm font-bold min-h-[36px] w-full"
              />
            </div>

            {/* Guest Team compact bar with Edit icon (opens modal to rename team & edit players) */}
            {isOpponentGuest && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-50/90 border border-amber-200 px-2.5 py-1.5 text-xs">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Users className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                  <span className="font-bold text-slate-900 truncate">{f.guestTeamName.trim() || awayDoc?.name || 'Guest XI'}</span>
                  <span className="text-[10px] text-amber-800 font-semibold shrink-0">· {guestPlayers.length}p</span>
                </div>
                <button
                  type="button"
                  onClick={() => setGuestModalOpen(true)}
                  className="anim-edit-blink inline-flex items-center gap-1.5 rounded-lg bg-white hover:bg-amber-100 border border-amber-300 px-2.5 py-1 text-[11px] font-bold text-amber-900 transition shrink-0 cursor-pointer"
                  title="Edit guest team name & players"
                >
                  <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-600" />
                  </span>
                  <Edit2 className="h-3 w-3" />
                  <span>Edit Team</span>
                </button>
              </div>
            )}
          </div>

          {/* 2. MATCH OVERS (QUICK CHIPS + DIRECT INPUT) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-2.5 space-y-1.5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="match-overs" className="text-[10px] font-black uppercase tracking-wider text-slate-700">
                Overs
              </label>
              <div className="flex items-center gap-1">
                {[6, 8, 10, 15, 20].map((ov) => (
                  <button
                    key={ov}
                    type="button"
                    onClick={() => handlePresetClick(ov)}
                    className={`rounded-lg px-2 py-0.5 text-[11px] font-black transition ${
                      Number(f.overs) === ov
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {ov}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 bg-slate-50 border border-emerald-500/60 rounded-xl px-3 py-1.5 focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-500/20 transition">
              <input
                id="match-overs"
                type="number"
                min="1"
                max="100"
                value={f.overs}
                onChange={handleOversChange}
                placeholder="10"
                className="w-full font-black text-sm text-slate-900 bg-transparent focus:outline-none"
              />
              <span className="text-[11px] font-bold text-slate-500 shrink-0">Overs / side</span>
            </div>
            {errors.overs && <span className="text-xs text-red-600 font-bold block">{errors.overs}</span>}
          </div>

          {/* 3. TOSS & DECISION (COMPACT 2-COLUMN GRID) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-2.5 space-y-2 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-700">
                Toss Winner <span className="text-red-500">*</span>
              </span>

              {showCoinFlip && (
                <button
                  type="button"
                  onClick={() => setCoinModalOpen(true)}
                  disabled={!home || !effectiveAway}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-400 hover:bg-amber-500 px-2 py-0.5 text-[10.5px] font-black text-slate-950 transition active:scale-95"
                  title="Open 3D Coin Toss"
                >
                  <Coins className="h-3 w-3" />
                  <span>Flip Coin</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {home && (
                <button
                  type="button"
                  onClick={() => set({ tossWinner: home.id })}
                  className={`flex items-center gap-1.5 p-2 rounded-xl border transition-all min-w-0 ${
                    isHomeWinner
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-emerald-50/50 text-slate-800 border-emerald-200 hover:bg-emerald-50'
                  }`}
                >
                  <TeamLogo team={home} size={20} />
                  <span className="text-xs font-bold truncate flex-1 text-left">{home.name}</span>
                  {isHomeWinner && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              )}

              {effectiveAway && (
                <button
                  type="button"
                  onClick={() => set({ tossWinner: effectiveAway.id })}
                  className={`flex items-center gap-1.5 p-2 rounded-xl border transition-all min-w-0 ${
                    isAwayWinner
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-blue-50/50 text-slate-800 border-blue-200 hover:bg-blue-50'
                  }`}
                >
                  {effectiveAway.isGuest ? (
                    <Users className="h-4 w-4 text-amber-500 shrink-0" />
                  ) : (
                    <TeamLogo team={effectiveAway} size={20} />
                  )}
                  <span className="text-xs font-bold truncate flex-1 text-left">{effectiveAway.name}</span>
                  {isAwayWinner && <Check className="h-3.5 w-3.5 shrink-0" />}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 pt-1.5 border-t border-slate-100">
              <span className="text-[11px] font-bold text-slate-500 shrink-0">Elected:</span>
              <div className="grid grid-cols-2 gap-1.5 flex-1">
                {[
                  ['bat', '🏏 Bat'],
                  ['bowl', '⚾ Bowl'],
                ].map(([v, l]) => {
                  const active = f.tossDecision === v;
                  return (
                    <button
                      key={v}
                      type="button"
                      onClick={() => set({ tossDecision: v })}
                      className={`rounded-xl py-1.5 px-2.5 text-xs font-black border transition-all ${
                        active
                          ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {l}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 4. OPTIONAL DETAILS (CLEAN DATE & VENUE INPUTS — NO OVERLAPPING PLACEHOLDER) */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-2.5">
            <button
              type="button"
              onClick={() => setShowMoreSettings(!showMoreSettings)}
              className="flex items-center justify-between w-full text-xs font-bold text-slate-700 hover:text-slate-900 transition"
            >
              <span className="flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                <span>Venue, Date &amp; Title (Optional)</span>
              </span>
              {showMoreSettings ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {showMoreSettings && (
              <div className="mt-2.5 space-y-2 pt-2 border-t border-slate-100 animate-fadeIn">
                <input
                  value={f.name}
                  onChange={(e) => set({ name: e.target.value })}
                  placeholder="Match Title (defaults to Team A vs Team B)"
                  className="input !py-1.5 text-xs font-medium w-full"
                  maxLength={100}
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="match-venue" className="text-[10px] font-bold text-slate-500 block mb-0.5">
                      Ground / Venue
                    </label>
                    <input
                      id="match-venue"
                      value={f.venue}
                      onChange={(e) => set({ venue: e.target.value })}
                      placeholder="Enter ground name"
                      className="input !py-1.5 text-xs font-semibold text-slate-800 w-full"
                      maxLength={100}
                    />
                  </div>
                  <div>
                    <label htmlFor="match-date" className="text-[10px] font-bold text-slate-500 block mb-0.5">
                      Date &amp; Time
                    </label>
                    <input
                      id="match-date"
                      type="datetime-local"
                      value={f.date}
                      onChange={(e) => set({ date: e.target.value })}
                      className="input !py-1.5 text-xs font-semibold text-slate-800 w-full"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 5. PLAYING 11 FOR MAIN TEAM REQUEST + CTA */}
          {requiresOpponentApproval && !liveMatchBlocked && (
            <div className="rounded-2xl border border-amber-300 bg-white p-2.5 space-y-1.5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-black text-slate-900 flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                    <span className="truncate">Playing 11 · {home?.name}</span>
                  </span>
                  <span className="text-[10px] text-amber-800 block truncate">
                    Request sent to {awayDoc?.name} with your 11
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`badge text-[10px] font-bold ${homePlayerIds.length === 11 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                    {homePlayerIds.length}/11
                  </span>
                  <button
                    type="button"
                    onClick={() => setHomeXiExpanded((v) => !v)}
                    className="btn btn-outline text-[11px] !py-1 !px-2 font-bold"
                  >
                    {homeXiExpanded ? 'Done' : 'Change'}
                  </button>
                </div>
              </div>

              {homeXiExpanded && (
                homeTeamLoading && homePlayers.length === 0 ? (
                  <p className="text-[11px] text-slate-500 py-1.5">Loading squad...</p>
                ) : (
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 rounded-xl border border-slate-200 px-2.5">
                    {homePlayers.map((p) => {
                      const checked = homePlayerIds.includes(p.id);
                      const disabled = !checked && homePlayerIds.length >= 11;
                      return (
                        <label
                          key={p.id}
                          className={`flex items-center gap-2 py-1.5 text-xs ${disabled ? 'opacity-50' : 'cursor-pointer'}`}
                        >
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5 accent-pitch-600"
                            checked={checked}
                            disabled={disabled}
                            onChange={() => toggleHomeXiPlayer(p.id)}
                          />
                          <span className="flex-1 font-medium text-slate-900 truncate">{p.name}</span>
                          <span className="text-[10px] text-slate-500 shrink-0">{p.role}</span>
                        </label>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          )}

          {liveMatchBlocked ? (
            <Link
              to={`/matches/${activeLiveMatch.id}`}
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3 text-sm font-black text-white shadow-md bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 transition"
            >
              <Radio className="h-4 w-4 animate-pulse text-amber-100" />
              <span>Resume Live Match</span>
            </Link>
          ) : (
            <button
              type="submit"
              disabled={busy}
              className={`w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3 text-sm font-black text-white shadow-md active:scale-98 transition disabled:opacity-60 ${
                f.mode === 'offline'
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400'
                  : 'bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500'
              }`}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Zap className="h-4 w-4 text-yellow-200" />
              )}
              <span>
                {busy
                  ? (requiresOpponentApproval ? 'Sending request…' : 'Starting match…')
                  : f.mode === 'offline'
                  ? 'Start Offline Match'
                  : requiresOpponentApproval
                  ? 'Send Match Request'
                  : 'Start Live Scoring'}
              </span>
            </button>
          )}
        </form>
      </div>

      {/* POPUP MODAL FOR EDITING GUEST TEAM NAME & 11 PLAYERS */}
      <Modal
        open={guestModalOpen}
        onClose={() => {
          setGuestModalError('');
          setGuestModalOpen(false);
        }}
        title="Edit Guest Team"
      >
        <div className="space-y-3">
          <div>
            <label htmlFor="guest-modal-name" className="text-[11px] font-bold text-slate-700 block mb-1">
              Team Name
            </label>
            <input
              id="guest-modal-name"
              type="text"
              className="input !py-1.5 text-xs sm:text-sm font-bold text-slate-900 w-full"
              value={f.guestTeamName}
              onChange={(e) => set({ guestTeamName: e.target.value })}
              placeholder="e.g. Guest Team 1"
              maxLength={60}
            />
          </div>

          {guestModalError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
              {guestModalError}
            </div>
          )}

          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
            {guestPlayers.map((player, idx) => (
              <div key={idx} className="flex items-center gap-1.5 p-1 rounded-xl border border-slate-200 bg-slate-50/50">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200 font-mono text-[10px] font-black text-slate-600">
                  {idx + 1}
                </span>
                <input
                  type="text"
                  className="input !py-1 !px-2 flex-1 text-xs border-slate-200 font-medium bg-white"
                  value={player.name}
                  onChange={(e) => {
                    const updated = [...guestPlayers];
                    updated[idx] = { ...updated[idx], name: e.target.value };
                    setGuestPlayers(updated);
                    setGuestPlayersDirty(true);
                    if (guestModalError) setGuestModalError('');
                  }}
                  placeholder={`Player ${idx + 1}`}
                  maxLength={40}
                />
                <div className="w-28 shrink-0">
                  <DropdownSelect
                    value={player.role}
                    onChange={(val) => {
                      const updated = [...guestPlayers];
                      updated[idx] = { ...updated[idx], role: val };
                      setGuestPlayers(updated);
                      setGuestPlayersDirty(true);
                    }}
                    options={[
                      { value: 'Batsman', label: '🏏 Bat' },
                      { value: 'Bowler', label: '⚾ Bowl' },
                      { value: 'All-rounder', label: '⚡ All' },
                      { value: 'Wicket Keeper', label: '🧤 WK' },
                    ]}
                    buttonClassName="!py-1 !px-2 text-[11px] font-semibold bg-white border-slate-200"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => {
                const seen = new Set();
                for (let i = 0; i < guestPlayers.length; i++) {
                  const pName = (guestPlayers[i].name || '').trim();
                  if (!pName) {
                    setGuestModalError(`Player ${i + 1} name cannot be empty`);
                    return;
                  }
                  const key = pName.toLowerCase();
                  if (seen.has(key)) {
                    setGuestModalError(`Two players have duplicate name: "${pName}"`);
                    return;
                  }
                  seen.add(key);
                }
                setGuestModalError('');
                setGuestModalOpen(false);
              }}
              className="btn btn-green bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs py-1.5 px-4 rounded-xl"
            >
              Done
            </button>
          </div>
        </div>
      </Modal>

      {/* 🪙 3D COIN TOSS POPUP MODAL */}
      <CoinTossModal
        open={coinModalOpen}
        onClose={() => setCoinModalOpen(false)}
        home={home}
        away={effectiveAway}
        currentWinner={f.tossWinner}
        decision={f.tossDecision}
        onConfirm={(winnerId, dec) => {
          set({ tossWinner: winnerId, tossDecision: dec });
          setCoinModalOpen(false);
        }}
      />

      {Boolean(features?.subscriptionEnabled) && (
        <SubscriptionPlanCard
          features={features}
          user={user}
          externalOpen={upgradeOpen}
          onExternalClose={() => setUpgradeOpen(false)}
          onSubscribed={() => {
            reloadSub();
            setFormError('');
            setUpgradeOpen(false);
          }}
        />
      )}
    </div>
  );
}

function CoinTossModal({ open, onClose, home, away, currentWinner, decision, onConfirm }) {
  const [isFlipping, setIsFlipping] = useState(false);
  const [winner, setWinner] = useState(currentWinner || home?.id);
  const [selectedDecision, setSelectedDecision] = useState(decision || 'bat');
  const [activeSide, setActiveSide] = useState('home');
  const [rotationY, setRotationY] = useState(0);
  const [landed, setLanded] = useState(false);

  const startFlip = () => {
    if (isFlipping || !home || !away) return;
    setIsFlipping(true);
    setLanded(false);
    playCoinFlipSound();

    const pickHome = Math.random() < 0.5;
    const finalWinner = pickHome ? home.id : away.id;

    // Rapid alternating team highlight effect
    let ticks = 0;
    const interval = setInterval(() => {
      ticks++;
      setActiveSide((prev) => (prev === 'home' ? 'away' : 'home'));
      if (ticks >= 16) {
        clearInterval(interval);
      }
    }, 120);

    // 5 full spins (1800 deg) + 0 for home or 180 for away
    setRotationY((prev) => {
      const base = Math.floor(prev / 360) * 360 + 1800;
      return pickHome ? base : base + 180;
    });

    setTimeout(() => {
      setWinner(finalWinner);
      setActiveSide(pickHome ? 'home' : 'away');
      setIsFlipping(false);
      setLanded(true);
      playCoinWinSound();
    }, 2200);
  };

  useEffect(() => {
    if (open) {
      setWinner(currentWinner || home?.id);
      setSelectedDecision(decision || 'bat');
      setLanded(false);
      startFlip();
    }
  }, [open]);

  if (!open) return null;

  const winnerTeam = winner === away?.id ? away : home;
  const isHomeActive = isFlipping ? activeSide === 'home' : winner === home?.id;
  const isAwayActive = isFlipping ? activeSide === 'away' : winner === away?.id;

  const handleApply = () => {
    onConfirm(winner, selectedDecision);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-navy-950/80 backdrop-blur-md"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isFlipping) {
          handleApply();
        }
      }}
    >
      <div className="relative w-full max-w-sm sm:max-w-md overflow-hidden rounded-3xl bg-gradient-to-b from-slate-900 via-navy-900 to-slate-950 p-5 text-white shadow-2xl border border-white/10">
        {/* Glow backdrop */}
        <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-emerald-500/20 blur-2xl" />
        <div className="pointer-events-none absolute -left-12 -bottom-12 h-36 w-36 rounded-full bg-blue-500/20 blur-2xl" />

        {/* Header */}
        <div className="relative flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-400/20 text-amber-300">
              <Coins className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black tracking-tight text-white flex items-center gap-1.5">
                <span>Match Toss Arena</span>
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              </h2>
              <p className="text-[10px] text-slate-300">Live 3D Coin Toss</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isFlipping}
            onClick={handleApply}
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition disabled:opacity-40"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* ⚔️ Teams Rotating Showcase */}
        <div className="mt-4 grid grid-cols-2 gap-3">
          {/* Home Team Card */}
          <div
            className={`relative rounded-2xl p-3 text-center transition-all duration-200 border-2 ${
              isHomeActive
                ? 'bg-emerald-500/25 border-emerald-400 scale-[1.03] shadow-lg shadow-emerald-500/20'
                : 'bg-white/5 border-white/10 opacity-70 scale-95'
            }`}
          >
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-400">
              <TeamLogo team={home} size={30} />
            </div>
            <div className="mt-1.5 text-xs sm:text-sm font-black truncate text-white">
              {home?.name || 'Home Team'}
            </div>
            <span className="text-[9.5px] font-bold uppercase tracking-wider text-emerald-400 block">
              HEADS (Home)
            </span>
            {landed && winner === home?.id && (
              <span className="inline-block mt-1 badge bg-emerald-400 text-slate-950 font-black text-[9px] py-0 px-1.5 rounded-full shadow-sm">
                ✓ WON TOSS
              </span>
            )}
          </div>

          {/* Away Team Card */}
          <div
            className={`relative rounded-2xl p-3 text-center transition-all duration-200 border-2 ${
              isAwayActive
                ? 'bg-blue-500/25 border-blue-400 scale-[1.03] shadow-lg shadow-blue-500/20'
                : 'bg-white/5 border-white/10 opacity-70 scale-95'
            }`}
          >
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-blue-500/20 border border-blue-400/40 text-blue-400">
              {away?.isGuest ? (
                <Users className="h-6 w-6 text-amber-400" />
              ) : (
                <TeamLogo team={away} size={30} />
              )}
            </div>
            <div className="mt-1.5 text-xs sm:text-sm font-black truncate text-white">
              {away?.name || 'Opponent'}
            </div>
            <span className="text-[9.5px] font-bold uppercase tracking-wider text-blue-400 block">
              TAILS (Opponent)
            </span>
            {landed && winner === away?.id && (
              <span className="inline-block mt-1 badge bg-blue-400 text-slate-950 font-black text-[9px] py-0 px-1.5 rounded-full shadow-sm">
                ✓ WON TOSS
              </span>
            )}
          </div>
        </div>

        {/* 🪙 3D COIN STAGE */}
        <div className="relative my-5 flex flex-col items-center justify-center">
          <div className="[perspective:1000px]">
            <div
              className="relative h-24 w-24 sm:h-28 sm:w-28 rounded-full shadow-2xl transition-transform duration-[2200ms] ease-out [transform-style:preserve-3d]"
              style={{ transform: `rotateY(${rotationY}deg)` }}
            >
              {/* Front Face: Home Team */}
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-full border-4 border-amber-300 bg-gradient-to-tr from-emerald-700 via-emerald-500 to-amber-400 p-2 text-white shadow-inner [backface-visibility:hidden]">
                <Coins className="h-7 w-7 text-amber-200 drop-shadow" />
                <div className="text-[11px] font-black uppercase tracking-wider truncate max-w-[70px] text-center mt-0.5">
                  {home?.name?.slice(0, 10)}
                </div>
                <span className="text-[8.5px] font-bold text-amber-100 uppercase tracking-widest">Heads</span>
              </div>

              {/* Back Face: Away Team */}
              <div
                className="absolute inset-0 flex flex-col items-center justify-center rounded-full border-4 border-amber-300 bg-gradient-to-tr from-blue-800 via-indigo-600 to-amber-400 p-2 text-white shadow-inner [backface-visibility:hidden]"
                style={{ transform: 'rotateY(180deg)' }}
              >
                <Coins className="h-7 w-7 text-amber-200 drop-shadow" />
                <div className="text-[11px] font-black uppercase tracking-wider truncate max-w-[70px] text-center mt-0.5">
                  {away?.name?.slice(0, 10)}
                </div>
                <span className="text-[8.5px] font-bold text-amber-100 uppercase tracking-widest">Tails</span>
              </div>
            </div>
          </div>

          <div className="mt-3 text-center">
            {isFlipping ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-black text-amber-300 animate-pulse">
                <RotateCw className="h-3.5 w-3.5 animate-spin" />
                Flipping Coin & Choosing Winner…
              </span>
            ) : landed ? (
              <div className="rounded-xl bg-amber-400/20 border border-amber-400/40 px-3 py-1.5 text-center">
                <span className="text-xs sm:text-sm font-black text-amber-300">
                  🎉 {winnerTeam?.name} Won the Toss!
                </span>
              </div>
            ) : null}
          </div>
        </div>

        {/* Toss Decision Selector */}
        <div className="space-y-2 pt-2 border-t border-white/10">
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-300 block text-center">
            {winnerTeam?.name} Elected to:
          </label>
          <div className="grid grid-cols-2 gap-2">
            {[
              ['bat', '🏏 Bat First'],
              ['bowl', '⚾ Bowl First'],
            ].map(([v, label]) => {
              const active = selectedDecision === v;
              return (
                <button
                  key={v}
                  type="button"
                  disabled={isFlipping}
                  onClick={() => setSelectedDecision(v)}
                  className={`py-2 px-3 rounded-xl text-xs sm:text-sm font-black border transition-all min-h-[40px] ${
                    active
                      ? 'bg-gradient-to-r from-amber-400 to-amber-500 text-navy-950 border-amber-400 shadow-md font-black'
                      : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Actions */}
        <div className="mt-4 grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            disabled={isFlipping}
            onClick={startFlip}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-3 py-2 text-xs font-black text-slate-200 transition active:scale-95 min-h-[42px]"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>Flip Again 🪙</span>
          </button>

          <button
            type="button"
            disabled={isFlipping}
            onClick={handleApply}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-pitch-500 hover:from-emerald-600 hover:to-pitch-600 px-3 py-2 text-xs sm:text-sm font-black text-navy-950 shadow-md transition active:scale-95 min-h-[42px]"
          >
            <Check className="h-4 w-4" />
            <span>Confirm & Apply</span>
          </button>
        </div>
      </div>
    </div>
  );
}
