import { useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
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
  Phone,
  Trash2,
  MapPin,
  ExternalLink,
} from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useMenuConfig } from '../context/MenuConfigContext.jsx';
import { useFetch, invalidateCache } from '../useFetch.js';
import { ConfirmDialog, DropdownSelect, ErrorBox, Field, Modal, SkeletonTeamDetail, SkeletonList, TeamLogo } from '../components/ui.jsx';
import { PlayerCardModal } from '../components/PlayerCardModal.jsx';
import { getOfflineTeams, saveOfflineTeam, deleteOfflineTeam } from '../utils/offlineStorage.js';
import { formatTeamPlaceLabel, getGoogleMapsEmbedUrl, getGoogleMapsLink, hasTeamLocation, shareTeamLocationWhatsApp } from '../utils/maps.js';

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 20);

export default function TeamDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const { t } = useTranslation();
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

  const [squadScope, setSquadScope] = useState('xi'); // 'xi' (Playing 11) | 'all'
  const [showStats, setShowStats] = useState(false);
  const [statType, setStatType] = useState('batting'); // 'batting' | 'bowling' | 'fielding'
  const [selectedPlayer, setSelectedPlayer] = useState(null);
  const { data: statsData, loading: statsLoading } = useFetch(isLocal ? null : `/teams/${id}/player-stats`);
  const [copied, setCopied] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [delBusy, setDelBusy] = useState(false);
  const [delError, setDelError] = useState('');
  const [localTick, setLocalTick] = useState(0);
  const [showMapPreview, setShowMapPreview] = useState(false);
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
      if (isLocal) {
        deleteOfflineTeam(id);
      } else {
        await api(`/teams/${id}`, { method: 'DELETE' });
      }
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
    <div className="space-y-2">
      {delError && <ErrorBox message={delError} />}
      {/* Compact Header Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <Link to="/teams" className="btn btn-ghost !p-1 shrink-0" aria-label="Back to teams"><ArrowLeft className="h-4 w-4" /></Link>
          <TeamLogo team={team} size={32} className="h-8 w-8 rounded-lg shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 leading-tight truncate">{team.name}</h1>
              {(team.isGuest || team.isOpponent) && !isLocal && (
                <span className="badge bg-amber-500/15 text-amber-800 border border-amber-300 text-[9px] font-bold py-0 px-1.5 rounded">
                  Guest
                </span>
              )}
            </div>
            <p className="text-[10.5px] text-slate-500 truncate">
              {players.length} players{formatTeamPlaceLabel(team) ? ` · ${formatTeamPlaceLabel(team)}` : ''}
            </p>
          </div>
        </div>
        {canEditTeam && (
          <div className="flex items-center gap-1 shrink-0">
            <Link to={`/teams/${team.id}/edit`} className="btn btn-outline text-xs !py-1 !px-2">
              <Pencil className="h-3 w-3 mr-1" /> Edit
            </Link>
            {(team.canDelete ?? (isAdmin || (features?.allowUserDeleteTeams && (isLocal || team.canManage)))) && (
              <button
                type="button"
                onClick={() => setDelOpen(true)}
                className="btn btn-ghost !p-1 text-red-600 hover:bg-red-50 rounded-lg"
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

      {/* Ultra-Compact Record & Code Strip */}
      <section className="card p-2 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold" aria-label="Match record">
          {[
            ['P', record.played, 'bg-blue-50 text-blue-700 border-blue-200/80'],
            ['W', record.won, 'bg-emerald-50 text-emerald-700 border-emerald-200/80'],
            ['L', record.lost, 'bg-red-50 text-red-700 border-red-200/80'],
            ['T', record.tied, 'bg-amber-50 text-amber-700 border-amber-200/80'],
          ].map(([l, v, cls]) => (
            <span key={l} className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 ${cls}`}>
              <span className="text-[9.5px] opacity-80">{l}</span>
              <span className="font-black">{v}</span>
            </span>
          ))}
        </div>

        {team.code && canSeeCode && (
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(team.code);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
            className="inline-flex items-center gap-1 rounded-md border border-pitch-200 bg-pitch-50/80 px-2 py-0.5 text-[11px] font-mono font-black text-pitch-900 hover:bg-pitch-100 transition shrink-0"
            title="Copy team code"
          >
            <span>{team.code}</span>
            {copied ? <Check className="h-3 w-3 text-green-600" /> : <Copy className="h-3 w-3 text-pitch-700" />}
          </button>
        )}
      </section>

      {/* Optional Home Ground & Google Maps Card */}
      {hasTeamLocation(team) && (
        <section className="card p-2.5 border border-slate-200/80 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-50 text-rose-600 border border-rose-200">
                <MapPin className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 leading-none">
                  {t('teams.homeGroundCard')}
                </div>
                <div className="text-xs font-bold text-slate-900 truncate mt-0.5">
                  {formatTeamPlaceLabel(team) || (team.locationCoords ? `${team.locationCoords.lat}, ${team.locationCoords.lng}` : '')}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap shrink-0">
              <button
                type="button"
                onClick={() => setShowMapPreview((v) => !v)}
                className="btn btn-outline !py-1 !px-2 text-[11px] font-bold border-slate-300"
              >
                <MapPin className="h-3 w-3 text-rose-600" />
                <span>{showMapPreview ? t('teams.hideMap') : t('teams.viewMap')}</span>
              </button>
              <a
                href={getGoogleMapsLink(team)}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-outline !py-1 !px-2 text-[11px] font-bold border-blue-200 text-blue-700 hover:bg-blue-50"
                title={t('teams.openGoogleMaps')}
              >
                <span>Maps</span>
                <ExternalLink className="h-3 w-3" />
              </a>
              <button
                type="button"
                onClick={() => shareTeamLocationWhatsApp(team)}
                className="btn btn-green !py-1 !px-2.5 text-[11px] font-bold"
                title="Share ground location on WhatsApp"
              >
                <Share2 className="h-3 w-3" />
                <span>{t('teams.shareLocationWhatsapp')}</span>
              </button>
            </div>
          </div>

          {showMapPreview && (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <iframe
                title={`${team.name} Ground Map`}
                src={getGoogleMapsEmbedUrl(team)}
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                className="w-full h-48 sm:h-56 border-0 block"
              />
            </div>
          )}
        </section>
      )}

      {team.canManage && <TeamCredentialsManager team={team} />}

      {/* Unified Playing 11 / Squad + Inline Stats Option */}
      {(() => {
        const statsList = statsData?.stats || [];
        const statsById = Object.fromEntries(statsList.map((s) => [String(s.id), s]));
        const visiblePlayers = squadScope === 'xi' ? players.slice(0, 11) : players;
        const playerStatFor = (p) => statsById[String(p.id)] || {
          id: p.id, name: p.name, photo: p.photo, role: p.role, jerseyNumber: p.jerseyNumber,
          matches: 0, innings: 0, runs: 0, ballsFaced: 0, fours: 0, sixes: 0, notOuts: 0, highestScore: 0,
          bowlingInnings: 0, legalBallsBowled: 0, oversDisplay: '0.0', runsConceded: 0, wickets: 0,
          catches: 0, runOuts: 0, stumpings: 0,
        };

        return (
          <section className="card overflow-hidden border border-slate-200/80">
            {/* Toolbar inside Normal Squad: Playing 11 / All + Stats toggle */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50/90 px-2.5 py-2 border-b border-slate-200/80">
              <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-0.5 text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setSquadScope('xi')}
                  className={`rounded-md px-2.5 py-1 transition ${squadScope === 'xi' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  Playing 11 ({Math.min(11, players.length)})
                </button>
                {players.length > 11 && (
                  <button
                    type="button"
                    onClick={() => setSquadScope('all')}
                    className={`rounded-md px-2.5 py-1 transition ${squadScope === 'all' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    {t('teams.allPlayers')} ({players.length})
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowStats((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold border transition ${
                  showStats
                    ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>{t('teams.stats')}</span>
              </button>
            </div>

            {/* Stat Sub-View selector when Stats is enabled */}
            {showStats && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 bg-blue-50/50 border-b border-blue-100 text-[11px]">
                <div className="flex items-center gap-1">
                  {['batting', 'bowling', 'fielding'].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setStatType(v)}
                      className={`rounded-full px-2.5 py-0.5 font-bold capitalize transition ${
                        statType === v ? 'bg-blue-600 text-white' : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {t(`teams.${v}`)}
                    </button>
                  ))}
                </div>
                {statsLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" />}
              </div>
            )}

            {showStats ? (
              <div className="overflow-x-auto">
                {statType === 'batting' && (
                  <table className="w-full min-w-[26rem] text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] text-slate-500 border-b border-slate-100">
                      <tr>
                        <th className="p-2">Player</th>
                        <th className="p-2 text-center">M</th>
                        <th className="p-2 text-center">Inn</th>
                        <th className="p-2 text-center">Runs</th>
                        <th className="p-2 text-center">HS</th>
                        <th className="p-2 text-center">Avg</th>
                        <th className="p-2 text-center">SR</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...visiblePlayers.map(playerStatFor)]
                        .sort((a, b) => (b.runs - a.runs) || (b.matches - a.matches) || a.name.localeCompare(b.name))
                        .map((s) => (
                          <tr key={s.id} onClick={() => setSelectedPlayer(s)} className="border-t border-slate-100 hover:bg-blue-50/60 cursor-pointer transition">
                            <td className="p-2 font-semibold text-slate-900 truncate max-w-[140px]">{s.name}</td>
                            <td className="p-2 text-center">{s.matches}</td>
                            <td className="p-2 text-center">{s.innings}</td>
                            <td className="p-2 text-center font-bold text-slate-900">{s.runs}</td>
                            <td className="p-2 text-center">{s.highestScore}</td>
                            <td className="p-2 text-center">{s.battingAvg ?? 'N/O'}</td>
                            <td className="p-2 text-center">{s.strikeRate ?? 0}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                )}

                {statType === 'bowling' && (
                  <table className="w-full min-w-[24rem] text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] text-slate-500 border-b border-slate-100">
                      <tr>
                        <th className="p-2">Player</th>
                        <th className="p-2 text-center">M</th>
                        <th className="p-2 text-center">Overs</th>
                        <th className="p-2 text-center">Runs</th>
                        <th className="p-2 text-center">Wkts</th>
                        <th className="p-2 text-center">Econ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...visiblePlayers.map(playerStatFor)]
                        .sort((a, b) => (b.wickets - a.wickets) || (b.legalBallsBowled - a.legalBallsBowled) || (b.matches - a.matches) || a.name.localeCompare(b.name))
                        .map((s) => (
                          <tr key={s.id} onClick={() => setSelectedPlayer(s)} className="border-t border-slate-100 hover:bg-blue-50/60 cursor-pointer transition">
                            <td className="p-2 font-semibold text-slate-900 truncate max-w-[140px]">{s.name}</td>
                            <td className="p-2 text-center">{s.matches}</td>
                            <td className="p-2 text-center">{s.oversDisplay || '0.0'}</td>
                            <td className="p-2 text-center">{s.runsConceded}</td>
                            <td className="p-2 text-center font-bold text-slate-900">{s.wickets}</td>
                            <td className="p-2 text-center">{s.economyRate ?? '-'}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                )}

                {statType === 'fielding' && (
                  <table className="w-full min-w-[22rem] text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] text-slate-500 border-b border-slate-100">
                      <tr>
                        <th className="p-2">Player</th>
                        <th className="p-2 text-center">M</th>
                        <th className="p-2 text-center">Catches</th>
                        <th className="p-2 text-center">RO</th>
                        <th className="p-2 text-center">St</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...visiblePlayers.map(playerStatFor)]
                        .sort((a, b) => ((b.catches + b.runOuts + b.stumpings) - (a.catches + a.runOuts + a.stumpings)) || (b.matches - a.matches) || a.name.localeCompare(b.name))
                        .map((s) => (
                          <tr key={s.id} onClick={() => setSelectedPlayer(s)} className="border-t border-slate-100 hover:bg-blue-50/60 cursor-pointer transition">
                            <td className="p-2 font-semibold text-slate-900 truncate max-w-[140px]">{s.name}</td>
                            <td className="p-2 text-center">{s.matches}</td>
                            <td className="p-2 text-center font-bold text-slate-900">{s.catches}</td>
                            <td className="p-2 text-center">{s.runOuts}</td>
                            <td className="p-2 text-center">{s.stumpings}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                )}
              </div>
            ) : (
              /* Clean Playing 11 / Squad list — tap any player for full career stats card */
              <div className="divide-y divide-slate-100">
                {visiblePlayers.map((p, idx) => {
                  const st = statsById[String(p.id)];
                  return (
                    <div
                      key={p.id}
                      onClick={() => setSelectedPlayer(playerStatFor(p))}
                      className="px-2.5 py-2 flex items-center justify-between gap-2 hover:bg-slate-50/70 cursor-pointer transition"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-[10px] font-bold text-slate-600">
                          {idx + 1}
                        </span>
                        {p.photo ? (
                          <img src={p.photo} alt="" className="h-7 w-7 rounded-full object-cover border border-slate-200 shrink-0" />
                        ) : (
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-slate-400 shrink-0">
                            <UserRound className="h-3.5 w-3.5" />
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-slate-900 text-xs truncate">
                            {p.name}
                            {p.jerseyNumber != null && (
                              <span className="ml-1 text-[10px] font-mono text-slate-400">#{p.jerseyNumber}</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {p.role}{st ? ` · ${st.matches}M · ${st.runs}R · ${st.wickets}W` : ''}
                          </div>
                        </div>
                      </div>

                      {canEditTeam && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditPlayer(p);
                          }}
                          className="btn btn-ghost !p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg shrink-0"
                          aria-label={`Edit ${p.name}`}
                          title={`Edit ${p.name}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <PlayerCardModal
              player={selectedPlayer}
              teamName={team.name}
              teamLogo={team.logo}
              open={!!selectedPlayer}
              onClose={() => setSelectedPlayer(null)}
            />
          </section>
        );
      })()}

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
    <section className="card p-2 border border-slate-200/80 shadow-2xs space-y-1.5">
      {/* Compact Tab Switcher: Share Link / Admin Login */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => setCredTab('share')}
            className={`rounded-md px-2 py-0.5 transition ${credTab === 'share' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'}`}
          >
            🔗 Share
          </button>
          <button
            type="button"
            onClick={() => setCredTab('admin')}
            className={`rounded-md px-2 py-0.5 transition ${credTab === 'admin' ? 'bg-white text-slate-900 shadow-2xs font-bold' : 'text-slate-600 hover:text-slate-900'}`}
          >
            🛡️ Admin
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
