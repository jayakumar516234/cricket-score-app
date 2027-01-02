import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Loader2, Plus, Trash2, Globe, X, Pencil, MapPin } from 'lucide-react';
import { api } from '../api.js';
import { invalidateCache } from '../useFetch.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useMenuConfig } from '../context/MenuConfigContext.jsx';
import { getOfflineTeams, saveOfflineTeam } from '../utils/offlineStorage.js';
import { ErrorBox, Field, ImagePicker, SkeletonForm, DropdownSelect } from '../components/ui.jsx';
import { LocationPickerModal } from '../components/LocationPickerModal.jsx';
import { hasCoords } from '../utils/maps.js';

const ROLES = ['Batsman', 'Bowler', 'All-rounder', 'Wicket Keeper'];
const BATTING_STYLES = ['Right-hand bat', 'Left-hand bat'];
const BOWLING_STYLES = ['Right-arm Bowler', 'Left-arm Bowler'];
const MIN_SQUAD = 11;
const MAX_SQUAD = 25;
const DEFAULT_PLAYER_COUNT = 15;

let keySeed = 0;
const blankPlayer = (num = null) => ({
  _key: `new-${keySeed++}`,
  name: num ? `Player ${num}` : '',
  photo: '',
  age: '',
  role: num
    ? num <= 4 ? 'Batsman'
      : num === 5 ? 'Wicket Keeper'
      : num <= 8 ? 'All-rounder'
      : 'Bowler'
    : 'Batsman',
  battingStyle: '',
  bowlingStyle: '',
});

// Create default 15 pre-named players
const createDefaultPlayers = () =>
  Array.from({ length: DEFAULT_PLAYER_COUNT }, (_, i) => blankPlayer(i + 1));

// ---- Player Edit Popup Modal ----
function PlayerEditModal({ player, index, onSave, onClose, onRemove, canRemove, errors }) {
  const [form, setForm] = useState({ ...player });
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');

  const setF = (field, val) => {
    setModalError('');
    setForm((prev) => ({ ...prev, [field]: val }));
  };

  const handleSave = async () => {
    const trimmedName = (form.name || '').trim();
    if (!trimmedName) {
      setModalError('Player name is required');
      return;
    }
    if (form.age !== '' && form.age !== null && form.age !== undefined) {
      const a = Number(form.age);
      if (!Number.isInteger(a) || a < 5 || a > 100) {
        setModalError('Age must be between 5 and 100');
        return;
      }
    }
    setSaving(true);
    setModalError('');
    try {
      await onSave(index, { ...form, name: trimmedName });
      onClose();
    } catch (err) {
      setModalError(err?.message || 'Failed to save player');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 backdrop-blur-sm">
      <div className="card w-full max-w-md p-4 sm:p-5 shadow-xl space-y-3.5 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-navy-800 text-xs font-bold text-white">
              {index + 1}
            </span>
            <h2 className="text-base font-bold text-slate-900">Edit Player</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="btn btn-ghost !p-1 text-slate-400 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ErrorBox message={modalError} />

        {/* Form */}
        <div className="space-y-3 overflow-y-auto flex-1">
          <div className="flex justify-center">
            <ImagePicker round size={64} value={form.photo} onChange={(photo) => setF('photo', photo)} label="Add photo" />
          </div>

          <Field label="Player Name" required error={errors?.[`p${index}.name`]} htmlFor={`popup-pn${index}`}>
            <input
              id={`popup-pn${index}`}
              className={`input ${errors?.[`p${index}.name`] ? 'input-error' : ''}`}
              value={form.name}
              onChange={(e) => setF('name', e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSave();
                }
              }}
              maxLength={60}
              autoFocus
            />
          </Field>

          <Field label="Role" htmlFor={`popup-pr${index}`}>
            <DropdownSelect id={`popup-pr${index}`} value={form.role} onChange={(val) => setF('role', val)} options={ROLES} />
          </Field>

          <Field label="Batting Style (optional)" htmlFor={`popup-pb${index}`}>
            <DropdownSelect
              id={`popup-pb${index}`}
              value={form.battingStyle}
              onChange={(val) => setF('battingStyle', val)}
              options={BATTING_STYLES}
              placeholder="Select batting style"
              clearable
            />
          </Field>

          <Field label="Bowling Style (optional)" htmlFor={`popup-pw${index}`}>
            <DropdownSelect
              id={`popup-pw${index}`}
              value={form.bowlingStyle}
              onChange={(val) => setF('bowlingStyle', val)}
              options={BOWLING_STYLES}
              placeholder="Select bowling style"
              clearable
            />
          </Field>

          <Field label="Age (optional)" error={errors?.[`p${index}.age`]} htmlFor={`popup-pa${index}`}>
            <input
              id={`popup-pa${index}`}
              inputMode="numeric"
              className={`input ${errors?.[`p${index}.age`] ? 'input-error' : ''}`}
              value={form.age}
              onChange={(e) => setF('age', e.target.value.replace(/\D/g, ''))}
            />
          </Field>
        </div>

        {/* Footer */}
        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 shrink-0">
          {canRemove && (
            <button
              type="button"
              disabled={saving}
              className="btn btn-ghost text-red-600 hover:bg-red-50 text-xs !py-1.5 !px-3"
              onClick={() => { onRemove(index); onClose(); }}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1" /> Remove
            </button>
          )}
          <div className="flex-1" />
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="btn btn-outline text-xs !py-1.5 !px-3"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="btn btn-primary text-xs !py-1.5 !px-4 font-bold"
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />}
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function TeamForm() {
  const { id } = useParams();
  const { t } = useTranslation();
  const editing = !!id;
  const nav = useNavigate();
  const { user, isSuper } = useAuth();
  const { features } = useMenuConfig() || {};
  const showOfflineFeature = Boolean(features?.offlineModeEnabled);
  const isAdmin = isSuper || user?.role === 'admin';
  const isLocalTeam = editing && id.startsWith('local_');
  const isOfflineMode = showOfflineFeature && ((typeof window !== 'undefined' && localStorage.getItem('cricket_scoring_mode') === 'offline') || !navigator.onLine);

  const [loading, setLoading] = useState(editing);
  const [loadError, setLoadError] = useState('');
  const [team, setTeam] = useState({ name: '', logo: '', location: '', groundName: '', locationCoords: null, description: '', ballType: 'Leather Ball', allowOnlineScoring: false });
  const [players, setPlayers] = useState(() => editing ? Array.from({ length: MIN_SQUAD }, () => blankPlayer()) : createDefaultPlayers());
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [saveNotice, setSaveNotice] = useState('');
  const [busy, setBusy] = useState(false);

  // Popup state
  const [editingPlayerIdx, setEditingPlayerIdx] = useState(null);
  const [mapPickerOpen, setMapPickerOpen] = useState(false);

  useEffect(() => {
    if (!editing) return;
    if (isLocalTeam) {
      const local = getOfflineTeams().find((t) => t.id === id);
      if (local) {
        setTeam({
          name: local.name,
          logo: local.logo || '',
          location: local.location || '',
          groundName: local.groundName || '',
          locationCoords: local.locationCoords || null,
          description: local.description || '',
          ballType: local.ballType || 'Leather Ball',
          allowOnlineScoring: false,
        });
        if (local.players?.length) {
          setPlayers(local.players.map((p, idx) => ({ _key: p.id || `p-${idx}`, ...p })));
        }
      }
      setLoading(false);
      return;
    }

    api(`/teams/${id}`)
      .then((d) => {
        setTeam({
          name: d.team.name,
          logo: d.team.logo || '',
          location: d.team.location || '',
          groundName: d.team.groundName || '',
          locationCoords: d.team.locationCoords || null,
          description: d.team.description || '',
          ballType: d.team.ballType || 'Leather Ball',
          allowOnlineScoring: Boolean(d.team.allowOnlineScoring),
        });
        setPlayers(d.players.map((p) => ({
          _key: p.id,
          _id: p.id,
          name: p.name,
          photo: p.photo || '',
          jerseyNumber: p.jerseyNumber ?? null,
          age: p.age ?? '',
          role: p.role,
          battingStyle: p.battingStyle || '',
          bowlingStyle: p.bowlingStyle || '',
        })));
      })
      .catch((e) => {
        const local = getOfflineTeams().find((t) => t.id === id);
        if (local) {
          setTeam({ name: local.name, logo: local.logo || '', location: local.location || '', groundName: local.groundName || '', locationCoords: local.locationCoords || null, description: local.description || '', ballType: local.ballType || 'Leather Ball', allowOnlineScoring: false });
          if (local.players?.length) {
            setPlayers(local.players.map((p, idx) => ({ _key: p.id || `p-${idx}`, ...p })));
          }
        } else {
          setLoadError(e.message);
        }
      })
      .finally(() => setLoading(false));
  }, [editing, id, isLocalTeam]);

  const setP = (i, patch) => setPlayers((ps) => ps.map((p, idx) => (idx === i ? { ...p, ...patch } : p)));

  const validate = () => {
    const er = {};
    if (team.name.trim().length < 2) er.name = 'Team name is required (at least 2 characters)';
    if (players.length < MIN_SQUAD) er.count = `A team needs at least ${MIN_SQUAD} players`;
    const names = new Map();
    players.forEach((p, i) => {
      const key = p.name.trim().toLowerCase();
      if (!key) er[`p${i}.name`] = 'Player name is required';
      else if (names.has(key)) { er[`p${i}.name`] = 'Duplicate player name'; er[`p${names.get(key)}.name`] = 'Duplicate player name'; }
      else names.set(key, i);
      if (p.age !== '') {
        const a = Number(p.age);
        if (!Number.isInteger(a) || a < 5 || a > 100) er[`p${i}.age`] = 'Age must be 5-100';
      }
    });
    return er;
  };

  const submit = async (e) => {
    e.preventDefault();
    const er = validate();
    setErrors(er);
    setFormError('');
    if (Object.keys(er).length) {
      setFormError(er.count || 'Please fix the highlighted fields.');
      return;
    }
    setBusy(true);
    try {
      if (isLocalTeam || (isOfflineMode && !editing)) {
        saveOfflineTeam({
          id: editing ? id : undefined,
          name: team.name.trim(),
          logo: team.logo,
          location: team.location,
          description: team.description,
          ballType: team.ballType,
          players: players.map(({ _key, ...p }) => ({
            ...p,
            jerseyNumber: p.jerseyNumber ?? null,
            age: p.age === '' ? null : Number(p.age),
          })),
        });
        nav(editing ? `/teams/${id}` : '/teams');
        return;
      }

      const body = {
        ...team,
        players: players.map(({ _key, ...p }) => ({
          ...p,
          jerseyNumber: p.jerseyNumber ?? null,
          age: p.age === '' ? null : Number(p.age),
        })),
      };
      const res = await api(editing ? `/teams/${id}` : '/teams', { method: editing ? 'PUT' : 'POST', body });
      invalidateCache(['/teams', '/stats', '/matches', '/tournaments']);
      nav(`/teams/${res.team.id}`);
    } catch (err) {
      if (!editing && showOfflineFeature && (!navigator.onLine || err.message?.includes('network') || err.message?.includes('fetch'))) {
        saveOfflineTeam({
          name: team.name.trim(),
          logo: team.logo,
          location: team.location,
          description: team.description,
          ballType: team.ballType,
          players: players.map(({ _key, ...p }) => ({
            ...p,
            jerseyNumber: p.jerseyNumber ?? null,
            age: p.age === '' ? null : Number(p.age),
          })),
        });
        nav('/teams');
        return;
      }
      setFormError(err.message);
      setBusy(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  if (loading) return <SkeletonForm />;
  if (loadError) return <ErrorBox message={loadError} />;

  return (
    <>
      <form onSubmit={submit} noValidate className="space-y-5">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => nav(-1)} className="btn btn-ghost !p-2" aria-label="Go back"><ArrowLeft className="h-5 w-5" /></button>
          <h1 className="text-xl font-bold text-slate-900">{editing ? 'Edit My Squad' : 'Create Team'}</h1>
        </div>
        <ErrorBox message={formError} />
        {saveNotice && (
          <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800" role="status">
            {saveNotice}
          </p>
        )}

        <section className="card space-y-4 p-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <ImagePicker value={team.logo} onChange={(logo) => setTeam({ ...team, logo })} label="Add team logo" size={88} />
            <div className="flex-1 space-y-4">
              <Field label="Team Name" required error={errors.name} htmlFor="tname">
                <input id="tname" className={`input ${errors.name ? 'input-error' : ''}`} value={team.name} onChange={(e) => setTeam({ ...team, name: e.target.value })} maxLength={60} />
              </Field>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label={t('teams.locationOptional')} htmlFor="tloc">
                  <input
                    id="tloc"
                    className="input"
                    value={team.location}
                    onChange={(e) => setTeam({ ...team, location: e.target.value })}
                    placeholder="e.g. Chengalpattu / Salavakkam"
                    maxLength={80}
                  />
                </Field>
                <Field label={t('teams.groundOptional')} htmlFor="tground">
                  <input
                    id="tground"
                    className="input"
                    value={team.groundName || ''}
                    onChange={(e) => setTeam({ ...team, groundName: e.target.value })}
                    placeholder="e.g. Salavakkam Ground"
                    maxLength={100}
                  />
                </Field>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2">
                <div className="flex items-center gap-2 min-w-0 text-xs text-slate-600">
                  <MapPin className={`h-4 w-4 shrink-0 ${hasCoords(team.locationCoords) ? 'text-emerald-600' : 'text-slate-400'}`} />
                  <span className="truncate">
                    {hasCoords(team.locationCoords)
                      ? `Map Pin Saved (${team.locationCoords.lat.toFixed(4)}, ${team.locationCoords.lng.toFixed(4)})`
                      : 'Pin exact cricket ground on map (Optional)'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMapPickerOpen(true)}
                  className="btn btn-outline !py-1 !px-2.5 text-xs font-bold border-emerald-300 text-emerald-800 hover:bg-emerald-50 shrink-0"
                >
                  <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{t('teams.pickOnMap')}</span>
                </button>
              </div>
            </div>
          </div>
          <Field label="Team Description (optional)" htmlFor="tdesc">
            <textarea id="tdesc" rows={2} className="input" value={team.description} onChange={(e) => setTeam({ ...team, description: e.target.value })} maxLength={500} />
          </Field>

          {isAdmin && !isLocalTeam && (
            <div className="flex items-center justify-between p-3 rounded-xl bg-sky-50 border border-sky-200">
              <div>
                <div className="flex items-center gap-1.5 font-bold text-sky-900 text-xs">
                  <Globe className="h-4 w-4 text-sky-600" />
                  <span>Enable Online Live Scoring &amp; Cloud Broadcast</span>
                </div>
                <p className="text-[10px] text-sky-700 mt-0.5">
                  Admin privilege: When enabled, this team can score online and broadcast live scores to spectators.
                </p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(team.allowOnlineScoring)}
                onChange={(e) => setTeam({ ...team, allowOnlineScoring: e.target.checked })}
                className="h-4 w-4 rounded text-sky-600 focus:ring-sky-500 cursor-pointer"
              />
            </div>
          )}
        </section>

        <section>
          <div className="mb-1 flex items-center justify-between">
            <h2 className="font-bold text-slate-900">Players ({players.length})</h2>
            <button
              type="button"
              className="btn btn-primary !py-1.5"
              disabled={players.length >= MAX_SQUAD}
              onClick={() => {
                const newNum = players.length + 1;
                const newIdx = players.length;
                setPlayers((ps) => [...ps, blankPlayer(newNum)]);
                // Open popup for the new player
                setTimeout(() => setEditingPlayerIdx(newIdx), 50);
              }}
            >
              <Plus className="h-4 w-4" /> Add player
            </button>
          </div>
          <p className="mb-3 text-sm text-slate-500">
            Add {MIN_SQUAD} to {MAX_SQUAD} players. Click a player to edit their details.
          </p>

          {/* Player error highlight */}
          {errors.count && (
            <p className="mb-2 text-xs font-semibold text-red-600">{errors.count}</p>
          )}

          <ul className="space-y-2">
            {players.map((p, i) => {
              const hasError = errors[`p${i}.name`] || errors[`p${i}.age`];
              return (
                <li key={p._key} className={`card overflow-hidden ${hasError ? 'ring-2 ring-red-300' : ''}`}>
                  <button
                    type="button"
                    onClick={() => setEditingPlayerIdx(i)}
                    className="flex w-full items-center gap-3 p-3 text-left hover:bg-slate-50 transition"
                  >
                    {/* Avatar */}
                    {p.photo ? (
                      <img src={p.photo} alt="" className="h-9 w-9 rounded-full object-cover shrink-0 border border-slate-200" />
                    ) : (
                      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-800 text-xs font-bold text-white shrink-0">
                        {i + 1}
                      </span>
                    )}

                    {/* Info */}
                    <span className="flex-1 min-w-0">
                      <span className={`block text-sm font-semibold truncate ${p.name ? 'text-slate-900' : 'text-slate-400'}`}>
                        {p.name || 'Enter player name'}
                      </span>
                      <span className="text-xs text-slate-500">
                        {p.role}{p.age ? ` · Age ${p.age}` : ''}
                      </span>
                    </span>

                    {hasError && <span className="text-xs font-semibold text-red-500 shrink-0">Fix required</span>}

                    {/* Edit icon */}
                    <Pencil className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        <button
          className="btn btn-primary bg-blue-600 hover:bg-blue-700 text-white font-bold w-full sm:w-auto sm:min-w-48 shadow-md"
          disabled={busy}
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} {editing ? 'Update Team' : 'Create Team'}
        </button>
      </form>

      {/* Player Edit Popup Modal */}
      {editingPlayerIdx !== null && players[editingPlayerIdx] && (
        <PlayerEditModal
          player={players[editingPlayerIdx]}
          index={editingPlayerIdx}
          errors={errors}
          canRemove={players.length > MIN_SQUAD}
          onSave={async (idx, updatedPlayer) => {
            if (editing && isLocalTeam) {
              const nextPlayers = players.map((p, i) => (i === idx ? { ...p, ...updatedPlayer } : p));
              saveOfflineTeam({
                id,
                name: team.name.trim(),
                logo: team.logo,
                location: team.location,
                description: team.description,
                ballType: team.ballType,
                players: nextPlayers.map(({ _key, ...p }) => ({
                  ...p,
                  jerseyNumber: p.jerseyNumber ?? null,
                  age: p.age === '' ? null : Number(p.age),
                })),
              });
              setPlayers(nextPlayers);
              setSaveNotice(`Updated "${updatedPlayer.name}"`);
              setTimeout(() => setSaveNotice(''), 3000);
            } else if (editing && updatedPlayer._id && !isLocalTeam) {
              const payload = {
                name: updatedPlayer.name.trim(),
                role: updatedPlayer.role,
                photo: updatedPlayer.photo || '',
                jerseyNumber: updatedPlayer.jerseyNumber ?? null,
                age: updatedPlayer.age === '' || updatedPlayer.age === null ? null : Number(updatedPlayer.age),
                battingStyle: updatedPlayer.battingStyle || '',
                bowlingStyle: updatedPlayer.bowlingStyle || '',
              };
              const res = await api(`/teams/${id}/players/${updatedPlayer._id}`, {
                method: 'PUT',
                body: payload,
              });
              const saved = res.player;
              setP(idx, {
                _id: saved.id,
                name: saved.name,
                photo: saved.photo || '',
                jerseyNumber: saved.jerseyNumber ?? null,
                age: saved.age ?? '',
                role: saved.role,
                battingStyle: saved.battingStyle || '',
                bowlingStyle: saved.bowlingStyle || '',
              });
              invalidateCache(['/teams', '/stats', '/matches', '/tournaments']);
              setSaveNotice(`Player updated to "${saved.name}"`);
              setTimeout(() => setSaveNotice(''), 3000);
            } else {
              setP(idx, updatedPlayer);
            }
            // Clear errors for this player
            setErrors((prev) => {
              const next = { ...prev };
              delete next[`p${idx}.name`];
              delete next[`p${idx}.age`];
              return next;
            });
          }}
          onRemove={(idx) => {
            setPlayers((ps) => ps.filter((_, i) => i !== idx));
          }}
          onClose={() => setEditingPlayerIdx(null)}
        />
      )}

      <LocationPickerModal
        open={mapPickerOpen}
        onClose={() => setMapPickerOpen(false)}
        initialLocation={team.location}
        initialGroundName={team.groundName || ''}
        initialCoords={team.locationCoords}
        onApply={({ location, groundName, locationCoords }) => {
          setTeam((prev) => ({
            ...prev,
            location,
            groundName,
            locationCoords,
          }));
        }}
      />
    </>
  );
}
