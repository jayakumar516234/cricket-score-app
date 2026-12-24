import { useState, useEffect } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  UserRound,
  BarChart3,
  Check,
  Copy,
  Share2,
  Trophy,
  KeyRound,
  ShieldCheck,
  Phone,
  UserCheck,
  Shield,
  Trash2,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useMenuConfig } from '../context/MenuConfigContext.jsx';
import { useFetch, invalidateCache } from '../useFetch.js';
import { ConfirmDialog, DropdownSelect, ErrorBox, Field, Modal, Spinner, SkeletonTeamDetail, SkeletonList, TeamLogo } from '../components/ui.jsx';
import { PlayerCardModal } from '../components/PlayerCardModal.jsx';
import { getOfflineTeams, saveOfflineTeam } from '../utils/offlineStorage.js';

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20);

export default function TeamDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user, isSuper } = useAuth();
  const { features } = useMenuConfig() || {};
  const showOfflineFeature = Boolean(features?.offlineModeEnabled);
  const isAdmin = isSuper || user?.role === 'admin';
  const isLocal = id?.startsWith('local_');
  const localDoc = isLocal ? getOfflineTeams().find((t) => t.id === id) : null;

  const { data: serverData, error, loading, reload } = useFetch(isLocal ? null : `/teams/${id}`);
  const data = isLocal && localDoc
    ? {
        team: { ...localDoc, canManage: true, isLocal: true },
        players: localDoc.players || [],
        record: { played: 0, won: 0, lost: 0, tied: 0 },
      }
    : serverData;

  const [tab, setTab] = useState('squad');
  const [copied, setCopied] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [delBusy, setDelBusy] = useState(false);
  const [delError, setDelError] = useState('');
  const [localTick, setLocalTick] = useState(0);
  const [editPlayer, setEditPlayer] = useState(null);
  const [epName, setEpName] = useState('');
  const [epRole, setEpRole] = useState('Batsman');
  const [epAge, setEpAge] = useState('');
  const [epBatting, setEpBatting] = useState('');
  const [epBowling, setEpBowling] = useState('');
  const [epBusy, setEpBusy] = useState(false);
  const [epError, setEpError] = useState('');

  const openEditPlayer = (p) => {
    setEditPlayer(p);
    setEpName(p.name || '');
    setEpRole(p.role || 'Batsman');
    setEpAge(p.age ?? '');
    setEpBatting(p.battingStyle || '');
    setEpBowling(p.bowlingStyle || '');
    setEpError('');
  };

  const handleSavePlayer = async (e) => {
    e.preventDefault();
    const trimmed = epName.trim();
    if (!trimmed) {
      setEpError('Player name is required');
      return;
    }
    if (epAge !== '' && epAge !== null && epAge !== undefined) {
      const a = Number(epAge);
      if (!Number.isInteger(a) || a < 5 || a > 100) {
        setEpError('Age must be between 5 and 100');
        return;
      }
    }
    setEpBusy(true);
    setEpError('');
    try {
      if (isLocal && localDoc) {
        const nextPlayers = (localDoc.players || []).map((p) =>
          p.id === editPlayer.id
            ? {
                ...p,
                name: trimmed,
                role: epRole,
                age: epAge === '' ? null : Number(epAge),
                battingStyle: epBatting,
                bowlingStyle: epBowling,
              }
            : p
        );
        saveOfflineTeam({ ...localDoc, players: nextPlayers });
        setLocalTick((t) => t + 1);
      } else {
        await api(`/teams/${team.id}/players/${editPlayer.id}`, {
          method: 'PUT',
          body: {
            name: trimmed,
            role: epRole,
            jerseyNumber: editPlayer.jerseyNumber ?? null,
            age: epAge === '' ? null : Number(epAge),
            battingStyle: epBatting,
            bowlingStyle: epBowling,
          },
        });
        invalidateCache(['/teams', '/stats', '/matches', '/tournaments']);
        await reload();
      }
      setEditPlayer(null);
    } catch (err) {
      setEpError(err.message || 'Failed to update player');
    } finally {
      setEpBusy(false);
    }
  };

  const handleDeleteTeam = async () => {
    setDelBusy(true);
    setDelError('');
    try {
      await api(`/teams/${id}`, { method: 'DELETE' });
      nav('/teams', { replace: true });
    } catch (err) {
      setDelError(err.message || 'Failed to delete team');
      setDelBusy(false);
    }
  };

  if (loading && !data && !isLocal) return <SkeletonTeamDetail />;
  if (error && !data && !isLocal) return <ErrorBox message={error} onRetry={reload} />;
  if (!data?.team) return <ErrorBox message={error || 'Team not found'} onRetry={reload} />;
  const { team, players = [], record = { played: 0, won: 0, lost: 0, tied: 0 } } = data;
  const canSeeCode = user?.role !== 'viewer' && (user?.role === 'superadmin' || user?.role === 'admin' || team.canManage);
  const canEditTeam = isAdmin || isLocal || team.canManage;

  return (
    <div className="space-y-2.5 sm:space-y-3">
      {delError && <ErrorBox message={delError} />}
      {/* Compact Header Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <Link to="/teams" className="btn btn-ghost !p-1.5 shrink-0" aria-label="Back to teams"><ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" /></Link>
          <TeamLogo team={team} size={36} className="h-9 w-9 rounded-xl shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight truncate">{team.name}</h1>
              {isLocal && showOfflineFeature && (
                <span className="badge bg-purple-100 text-purple-800 border border-purple-200 text-[9.5px] font-bold py-0.2 px-1.5 rounded">
                  📱 Local
                </span>
              )}
              {team.allowOnlineScoring && (
                <span className="badge bg-emerald-100 text-emerald-800 border border-emerald-200 text-[9.5px] font-bold py-0.2 px-1.5 rounded">
                  🌐 Online
                </span>
              )}
              {(team.isGuest || team.isOpponent) && !isLocal && (
                <span className="badge bg-amber-500/15 text-amber-800 border border-amber-300 text-[9.5px] font-bold py-0.2 px-1.5 rounded">
                  Guest
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 truncate">
              {players.length} players{team.location ? ` · ${team.location}` : ''}{team.description ? ` · ${team.description}` : ''}
            </p>
          </div>
        </div>
        {canEditTeam && (
          <div className="flex items-center gap-1 shrink-0">
            <Link to={`/teams/${team.id}/edit`} className="btn btn-outline text-xs !py-1.5 !px-2.5">
              <Pencil className="h-3.5 w-3.5 mr-1" /> Edit
            </Link>
            {(user?.role === 'superadmin' || user?.role === 'admin' || (!team.isOwn && team.canManage)) && (
              <button
                type="button"
                onClick={() => setDelOpen(true)}
                className="btn btn-ghost !p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                title={team.isGuest ? 'Delete Guest Team' : 'Delete Team'}
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={delOpen}
        title={`Delete ${team.name}?`}
        confirmLabel={delBusy ? 'Deleting...' : 'Delete Team'}
        busy={delBusy}
        onCancel={() => setDelOpen(false)}
        onConfirm={handleDeleteTeam}
        message={
          team.isGuest
            ? `Delete guest team "${team.name}"? The team will be removed, but all matches played with this guest team will remain saved.`
            : `This permanently deletes "${team.name}", all its players, and any matches played by this team.`
        }
      />

      {/* Compact Summary Strip: Team Code + 4 Record Counters */}
      <section className="card p-2.5 sm:p-3 space-y-2 border border-slate-200/80">
        {team.code && canSeeCode && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-pitch-200 bg-pitch-50/70 px-2.5 py-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-pitch-700 shrink-0">Team Code</span>
              <span className="font-mono text-sm sm:text-base font-black tracking-widest text-pitch-900 truncate">{team.code}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(team.code);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700 shadow-2xs border border-slate-200 hover:bg-slate-50 transition shrink-0"
              title="Copy team code"
            >
              {copied ? <Check className="h-3 w-3 text-green-600" /> : <Copy className="h-3 w-3 text-slate-500" />}
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>
        )}

        <div className="grid grid-cols-4 gap-1.5 sm:gap-2 text-center" aria-label="Match record">
          {[
            ['Played', record.played, 'border-blue-200/80 bg-blue-50/50 text-blue-700'],
            ['Won', record.won, 'border-emerald-200/80 bg-emerald-50/50 text-emerald-700'],
            ['Lost', record.lost, 'border-red-200/80 bg-red-50/50 text-red-700'],
            ['Tied', record.tied, 'border-amber-200/80 bg-amber-50/50 text-amber-700'],
          ].map(([l, v, tone]) => (
            <div key={l} className={`rounded-lg py-1.5 px-1 border ${tone.split(' ')[0]} ${tone.split(' ')[1]}`}>
              <div className={`text-base sm:text-lg font-extrabold leading-tight ${tone.split(' ')[2]}`}>{v}</div>
              <div className="text-[9.5px] sm:text-[10px] font-bold uppercase tracking-wider text-slate-500">{l}</div>
            </div>
          ))}
        </div>
      </section>

      {team.canManage && <TeamCredentialsManager team={team} />}

      {/* Tab switcher */}
      <div className="flex gap-1.5 rounded-xl bg-slate-200/70 p-1 shadow-2xs">
        <button onClick={() => setTab('squad')} className={`flex-1 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-bold transition ${tab === 'squad' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}>Squad ({players.length})</button>
        <button onClick={() => setTab('stats')} className={`flex-1 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-bold transition ${tab === 'stats' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}><BarChart3 className="mr-1 inline h-3.5 w-3.5" />Stats</button>
      </div>

      {tab === 'squad' ? (
        <section className="card overflow-hidden border border-slate-200/80">
          {/* Mobile Player Cards (< sm) */}
          <div className="divide-y divide-slate-100 sm:hidden">
            {players.map((p) => (
              <div key={p.id} className="p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="relative shrink-0">
                    {p.photo ? (
                      <img src={p.photo} alt="" className="h-10 w-10 rounded-full object-cover border border-slate-200" />
                    ) : (
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                        <UserRound className="h-5 w-5" />
                      </span>
                    )}
                    {p.jerseyNumber !== null && p.jerseyNumber !== undefined && (
                      <span className="absolute -bottom-1 -right-1 flex h-4.5 min-w-[1.125rem] px-1 items-center justify-center rounded-full bg-navy-800 text-[10px] font-bold text-white shadow-2xs">
                        #{p.jerseyNumber}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 text-sm truncate">{p.name}</div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {p.battingStyle || p.bowlingStyle ? `${p.battingStyle || ''}${p.battingStyle && p.bowlingStyle ? ' • ' : ''}${p.bowlingStyle || ''}` : p.age ? `Age ${p.age}` : 'Player'}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-2">
                  <div className="text-right">
                    <span className="badge bg-slate-100 text-slate-700 text-[11px] font-semibold">
                      {p.role}
                    </span>
                    {p.age && <div className="text-[10px] text-slate-400 mt-0.5">{p.age} yrs</div>}
                  </div>
                  {canEditTeam && (
                    <button
                      type="button"
                      onClick={() => openEditPlayer(p)}
                      className="btn btn-ghost !p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
                      aria-label={`Edit ${p.name}`}
                      title={`Edit ${p.name}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table View (>= sm) */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr><th className="p-3">#</th><th className="p-3">Player</th><th className="p-3">Role</th><th className="p-3">Age</th><th className="p-3">Batting</th><th className="p-3">Bowling</th>{canEditTeam && <th className="p-3 text-right">Edit</th>}</tr>
              </thead>
              <tbody>
                {players.map((p) => (
                  <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50/60 transition">
                    <td className="p-3 font-mono font-bold text-slate-600">{p.jerseyNumber ?? '-'}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        {p.photo ? <img src={p.photo} alt="" className="h-8 w-8 rounded-full object-cover" /> : <span className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-400"><UserRound className="h-4 w-4" /></span>}
                        <span className="font-medium text-slate-900">{p.name}</span>
                      </div>
                    </td>
                    <td className="p-3"><span className="badge bg-slate-100 text-slate-700 text-xs">{p.role}</span></td>
                    <td className="p-3">{p.age ?? '-'}</td>
                    <td className="p-3 text-xs text-slate-600">{p.battingStyle || '-'}</td>
                    <td className="p-3 text-xs text-slate-600">{p.bowlingStyle || '-'}</td>
                    {canEditTeam && (
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => openEditPlayer(p)}
                          className="btn btn-ghost !p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
                          aria-label={`Edit ${p.name}`}
                          title={`Edit ${p.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <PlayerStats teamId={team.id} teamName={team.name} teamLogo={team.logo} />
      )}

      <Modal open={!!editPlayer} onClose={() => !epBusy && setEditPlayer(null)} title="Edit Player">
        <form onSubmit={handleSavePlayer} className="space-y-3" noValidate>
          <ErrorBox message={epError} />
          <Field label="Player Name" required htmlFor="td-ep-name">
            <input
              id="td-ep-name"
              className="input"
              value={epName}
              onChange={(e) => setEpName(e.target.value)}
              maxLength={60}
              autoFocus
            />
          </Field>
          <Field label="Role" htmlFor="td-ep-role">
            <DropdownSelect
              id="td-ep-role"
              value={epRole}
              onChange={setEpRole}
              options={['Batsman', 'Bowler', 'All-rounder', 'Wicket Keeper']}
            />
          </Field>
          <Field label="Batting Style (optional)" htmlFor="td-ep-bat">
            <DropdownSelect
              id="td-ep-bat"
              value={epBatting}
              onChange={setEpBatting}
              options={['Right-hand bat', 'Left-hand bat']}
              placeholder="Select batting style"
              clearable
            />
          </Field>
          <Field label="Bowling Style (optional)" htmlFor="td-ep-bowl">
            <DropdownSelect
              id="td-ep-bowl"
              value={epBowling}
              onChange={setEpBowling}
              options={['Right-arm Bowler', 'Left-arm Bowler']}
              placeholder="Select bowling style"
              clearable
            />
          </Field>
          <Field label="Age (optional)" htmlFor="td-ep-age">
            <input
              id="td-ep-age"
              inputMode="numeric"
              className="input"
              value={epAge}
              onChange={(e) => setEpAge(e.target.value.replace(/\D/g, ''))}
            />
          </Field>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" className="btn btn-outline" disabled={epBusy} onClick={() => setEditPlayer(null)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary font-bold" disabled={epBusy}>
              {epBusy && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
              {epBusy ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// ---- Player Career Stats ----
function PlayerStats({ teamId, teamName, teamLogo }) {
  const { data, error, loading, reload } = useFetch(`/teams/${teamId}/player-stats`);
  const [view, setView] = useState('batting');
  const [selectedPlayer, setSelectedPlayer] = useState(null);

  if (loading && !data) return <SkeletonList count={4} />;
  if (error && !data) return <ErrorBox message={error} onRetry={reload} />;

  const stats = data?.stats || [];

  if (stats.length === 0) {
    return (
      <div className="card flex flex-col items-center p-8 text-center">
        <BarChart3 className="mb-3 h-10 w-10 text-slate-300" />
        <h3 className="font-semibold text-slate-700">No players found</h3>
        <p className="mt-1 text-sm text-slate-500">Add players to the squad to track Batting, Bowling and Fielding statistics.</p>
      </div>
    );
  }

  const battingList = [...stats].sort((a, b) => (b.runs - a.runs) || (b.matches - a.matches) || a.name.localeCompare(b.name));
  const bowlingList = [...stats].sort((a, b) => (b.wickets - a.wickets) || (b.legalBallsBowled - a.legalBallsBowled) || (b.matches - a.matches) || a.name.localeCompare(b.name));
  const fieldingList = [...stats].sort((a, b) => ((b.catches + b.runOuts + b.stumpings) - (a.catches + a.runOuts + a.stumpings)) || (b.matches - a.matches) || a.name.localeCompare(b.name));

  return (
    <div className="space-y-3">
      {/* Sub-tabs: Batting / Bowling / Fielding & Career Card Hint */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          {['batting', 'bowling', 'fielding'].map((v) => (
            <button key={v} onClick={() => setView(v)} className={`rounded-full px-4 py-1.5 text-xs font-semibold capitalize transition ${view === v ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{v}</button>
          ))}
        </div>
        <div className="text-[11px] text-slate-500 font-medium hidden sm:flex items-center gap-1">
          <span>💡 All {stats.length} squad players listed · Tap any player for full career card</span>
        </div>
      </div>

      <section className="card overflow-x-auto">
        {view === 'batting' && (
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="p-3">Player</th>
                <th className="p-3 text-center">M</th>
                <th className="p-3 text-center">Inn</th>
                <th className="p-3 text-center">Runs</th>
                <th className="p-3 text-center">Balls</th>
                <th className="p-3 text-center">4s</th>
                <th className="p-3 text-center">6s</th>
                <th className="p-3 text-center">HS</th>
                <th className="p-3 text-center">NO</th>
                <th className="p-3 text-center">Avg</th>
                <th className="p-3 text-center">SR</th>
              </tr>
            </thead>
            <tbody>
              {battingList.map((s) => (
                <tr key={s.id} onClick={() => setSelectedPlayer(s)} className="border-t border-slate-100 hover:bg-blue-50/60 cursor-pointer transition group">
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-900 group-hover:text-blue-600 transition">{s.name}</span>
                      {s.role && <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">{s.role}</span>}
                      <span className="text-[10px] text-blue-600 bg-blue-50 border border-blue-200/60 px-1.5 py-0.2 rounded font-medium opacity-80 group-hover:opacity-100">Card</span>
                    </div>
                  </td>
                  <td className="p-3 text-center">{s.matches}</td>
                  <td className="p-3 text-center">{s.innings}</td>
                  <td className="p-3 text-center font-semibold text-slate-900">{s.runs}</td>
                  <td className="p-3 text-center">{s.ballsFaced}</td>
                  <td className="p-3 text-center">{s.fours}</td>
                  <td className="p-3 text-center">{s.sixes}</td>
                  <td className="p-3 text-center font-semibold">{s.highestScore}</td>
                  <td className="p-3 text-center">{s.notOuts}</td>
                  <td className="p-3 text-center">{s.battingAvg ?? 'N/O'}</td>
                  <td className="p-3 text-center">{s.strikeRate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {view === 'bowling' && (
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="p-3">Player</th>
                <th className="p-3 text-center">M</th>
                <th className="p-3 text-center">Inn</th>
                <th className="p-3 text-center">Overs</th>
                <th className="p-3 text-center">Runs</th>
                <th className="p-3 text-center">Wkts</th>
                <th className="p-3 text-center">Avg</th>
                <th className="p-3 text-center">Econ</th>
              </tr>
            </thead>
            <tbody>
              {bowlingList.map((s) => (
                <tr key={s.id} onClick={() => setSelectedPlayer(s)} className="border-t border-slate-100 hover:bg-blue-50/60 cursor-pointer transition group">
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-900 group-hover:text-blue-600 transition">{s.name}</span>
                      {s.role && <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">{s.role}</span>}
                      <span className="text-[10px] text-blue-600 bg-blue-50 border border-blue-200/60 px-1.5 py-0.2 rounded font-medium opacity-80 group-hover:opacity-100">Card</span>
                    </div>
                  </td>
                  <td className="p-3 text-center">{s.matches}</td>
                  <td className="p-3 text-center">{s.bowlingInnings}</td>
                  <td className="p-3 text-center">{s.oversDisplay || '0.0'}</td>
                  <td className="p-3 text-center">{s.runsConceded}</td>
                  <td className="p-3 text-center font-semibold text-slate-900">{s.wickets}</td>
                  <td className="p-3 text-center">{s.bowlingAvg ?? '-'}</td>
                  <td className="p-3 text-center">{s.economyRate ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {view === 'fielding' && (
          <table className="w-full min-w-[28rem] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500">
              <tr>
                <th className="p-3">Player</th>
                <th className="p-3 text-center">M</th>
                <th className="p-3 text-center">Catches</th>
                <th className="p-3 text-center">Run Outs</th>
                <th className="p-3 text-center">Stumpings</th>
                <th className="p-3 text-center">Total</th>
              </tr>
            </thead>
            <tbody>
              {fieldingList.map((s) => (
                <tr key={s.id} onClick={() => setSelectedPlayer(s)} className="border-t border-slate-100 hover:bg-blue-50/60 cursor-pointer transition group">
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-900 group-hover:text-blue-600 transition">{s.name}</span>
                      {s.role && <span className="text-[10px] text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">{s.role}</span>}
                      <span className="text-[10px] text-blue-600 bg-blue-50 border border-blue-200/60 px-1.5 py-0.2 rounded font-medium opacity-80 group-hover:opacity-100">Card</span>
                    </div>
                  </td>
                  <td className="p-3 text-center">{s.matches}</td>
                  <td className="p-3 text-center">{s.catches}</td>
                  <td className="p-3 text-center">{s.runOuts}</td>
                  <td className="p-3 text-center">{s.stumpings}</td>
                  <td className="p-3 text-center font-semibold text-slate-900">{s.catches + s.runOuts + s.stumpings}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Career Player Card Modal */}
      <PlayerCardModal
        player={selectedPlayer}
        teamName={teamName}
        teamLogo={teamLogo}
        open={!!selectedPlayer}
        onClose={() => setSelectedPlayer(null)}
      />
    </div>
  );
}

// Team Credentials & Share Manager
function TeamCredentialsManager({ team }) {
  const { user } = useAuth();
  const [credTab, setCredTab] = useState('share'); // 'share' or 'admin'
  const { data, loading, error, reload } = useFetch(`/teams/${team.id}/viewer`);

  const [vCopied, setVCopied] = useState(false);

  // Team Admin form states
  const [adminModal, setAdminModal] = useState(false);
  const [aName, setAName] = useState('');
  const [aUsername, setAUsername] = useState('');
  const [aPhone, setAPhone] = useState('');
  const [aPassword, setAPassword] = useState('');
  const [showAPassword, setShowAPassword] = useState(false);
  const [aBusy, setABusy] = useState(false);
  const [aMsg, setAMsg] = useState('');
  const [aErr, setAErr] = useState('');

  const teamAdmin = data?.teamAdmin;
  const isSuperOrAdmin = user?.role === 'superadmin' || user?.role === 'admin';
  const isTeamOwner = !!user?._id && !!team?.createdBy && String(user._id) === String(team.createdBy);
  const canEditTeamAdmin = isSuperOrAdmin || isTeamOwner;

  const viewCode = team.code || team.id;
  const viewUrl = `${window.location.origin}/view/${viewCode}`;

  const copyViewLink = () => {
    navigator.clipboard?.writeText(viewUrl);
    setVCopied(true);
    setTimeout(() => setVCopied(false), 2000);
  };

  const shareWhatsApp = () => {
    const text = `🏏 Follow *${team.name}* live scores, squad and match stats!\n\n👉 Open view link:\n${viewUrl}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  const openAdminEdit = () => {
    setAErr('');
    setAMsg('');
    setShowAPassword(false);
    setAName(teamAdmin?.name || '');
    setAUsername(teamAdmin?.username || '');
    setAPhone(teamAdmin?.phone || '');
    setAPassword('');
    setAdminModal(true);
  };

  const saveAdminCredentials = async (e) => {
    e.preventDefault();
    setAErr('');
    if (!aUsername.trim() || aUsername.trim().length < 3) {
      return setAErr('Username must be at least 3 characters');
    }
    if (aPassword && aPassword.length < 4) {
      return setAErr('Password must be at least 4 characters');
    }
    setABusy(true);
    try {
      await api(`/teams/${team.id}/admin-login`, {
        method: 'PUT',
        body: {
          name: aName.trim() || undefined,
          username: aUsername.trim().toLowerCase(),
          phone: aPhone.trim() || undefined,
          ...(aPassword ? { password: aPassword } : {}),
        },
      });
      setAdminModal(false);
      setAMsg('Admin credentials updated successfully');
      reload();
    } catch (err) {
      setAErr(err.message);
    } finally {
      setABusy(false);
    }
  };

  return (
    <section className="card p-2.5 sm:p-3 border border-slate-200/80 shadow-2xs space-y-2.5">
      {/* Compact Tab Switcher: Share Link / Admin Login */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setCredTab('share')}
            className={`rounded-md px-2.5 py-1 transition ${credTab === 'share' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'}`}
          >
            🔗 Share Link
          </button>
          <button
            type="button"
            onClick={() => setCredTab('admin')}
            className={`rounded-md px-2.5 py-1 transition ${credTab === 'admin' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'}`}
          >
            🛡️ Admin Login
          </button>
        </div>
      </div>

      {loading && !data ? (
        <SkeletonList count={1} />
      ) : error ? (
        <ErrorBox message={error} onRetry={reload} />
      ) : credTab === 'share' ? (
        /* Viewer Share Link Section */
        <div className="flex items-center gap-1.5">
          <input
            readOnly
            value={viewUrl}
            onClick={(e) => e.target.select()}
            className="input font-mono text-[11px] flex-1 bg-slate-50 cursor-pointer !py-1.5"
          />
          <button
            type="button"
            onClick={copyViewLink}
            className="btn btn-outline text-[11px] !py-1.5 !px-2.5 font-bold shrink-0"
            title="Copy share link"
          >
            {vCopied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5 text-slate-500" />}
            <span className="hidden sm:inline ml-1">{vCopied ? 'Copied!' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={shareWhatsApp}
            className="btn bg-[#25D366] hover:bg-[#20ba59] text-white text-[11px] !py-1.5 !px-2.5 font-bold shrink-0"
            title="Share on WhatsApp"
          >
            <Share2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline ml-1">WhatsApp</span>
          </button>
        </div>
      ) : (
        /* Team Admin Login Section */
        <div className="space-y-3">
          {aMsg && <p className="rounded-lg bg-green-50 p-2.5 text-xs text-green-800 font-medium">{aMsg}</p>}

          {teamAdmin ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-100 font-bold text-blue-700 text-xs">
                  {(teamAdmin.name || '?').slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div className="font-bold text-slate-900 text-sm">{teamAdmin.name}</div>
                  <div className="text-xs font-mono text-slate-500">@{teamAdmin.username} {teamAdmin.phone ? `· ${teamAdmin.phone}` : ''}</div>
                </div>
              </div>

              {canEditTeamAdmin && (
                <button
                  type="button"
                  onClick={openAdminEdit}
                  className="btn btn-outline text-xs !py-1.5 !px-3 font-bold self-start sm:self-auto"
                >
                  <Pencil className="h-3.5 w-3.5 mr-1" /> Edit Admin Credentials
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500">
              No Team Admin assigned.
            </div>
          )}

          {/* Edit Team Admin Modal */}
          <Modal open={adminModal} onClose={() => setAdminModal(false)} title={`Edit Admin - ${team.name}`}>
            <form onSubmit={saveAdminCredentials} className="space-y-3" noValidate>
              <ErrorBox message={aErr} />

              <Field label="Full Name" required htmlFor="ta-name">
                <input
                  id="ta-name"
                  className="input"
                  value={aName}
                  onChange={(e) => setAName(e.target.value)}
                />
              </Field>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Username" required htmlFor="ta-user">
                  <input
                    id="ta-user"
                    autoCapitalize="none"
                    autoCorrect="off"
                    className="input font-mono"
                    value={aUsername}
                    onChange={(e) => setAUsername(e.target.value)}
                  />
                </Field>

                <Field label="Mobile Phone" htmlFor="ta-phone">
                  <input
                    id="ta-phone"
                    type="tel"
                    className="input"
                    value={aPhone}
                    onChange={(e) => setAPhone(e.target.value)}
                  />
                </Field>
              </div>

              <Field label="New Password (optional)" htmlFor="ta-pass">
                <div className="relative">
                  <input
                    id="ta-pass"
                    type={showAPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    className="input pr-10"
                    placeholder="•••••••• (leave blank to keep)"
                    value={aPassword}
                    onChange={(e) => setAPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAPassword(!showAPassword)}
                    className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  >
                    {showAPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button type="button" className="btn btn-outline" onClick={() => setAdminModal(false)}>
                  Cancel
                </button>
                <button className="btn btn-primary font-bold" disabled={aBusy}>
                  {aBusy ? 'Saving...' : 'Save Credentials'}
                </button>
              </div>
            </form>
          </Modal>
        </div>
      )}
    </section>
  );
}
