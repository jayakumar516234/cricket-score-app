import { useEffect, useId, useMemo, useState } from 'react';
import { Trophy, X, Loader2, Calendar, MapPin, Shield, Sparkles, Compass } from 'lucide-react';
import { api } from '../api.js';
import { NativeDialog } from './ui.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useMenuConfig } from '../context/MenuConfigContext.jsx';
import { TOURNAMENT_FORMAT_LIST, resolveClientAllowedFormats } from '../utils/tournamentRounds.js';

export function TournamentCreateModal({ open, onClose, onCreated, allowedFormats }) {
  const titleId = useId();
  const { user } = useAuth();
  const { features } = useMenuConfig() ?? {};
  const visibleFormatKeys = useMemo(
    () => resolveClientAllowedFormats(user, features, allowedFormats),
    [user, features, allowedFormats]
  );
  const formatOptions = useMemo(
    () => TOURNAMENT_FORMAT_LIST.filter((f) => visibleFormatKeys.includes(f.key)),
    [visibleFormatKeys]
  );

  const [name, setName] = useState('');
  const [venue, setVenue] = useState('');
  const [grounds, setGrounds] = useState('Ground 1, Ground 2');
  const [maxTeams, setMaxTeams] = useState(16);
  const [teamMode, setTeamMode] = useState('fixed'); // 'fixed' | 'open'
  const [defaultOvers, setDefaultOvers] = useState(8);
  const [format, setFormat] = useState(() => formatOptions[0]?.key || 'knockout');
  const [winPoints, setWinPoints] = useState(2);
  const [qualifiersCount, setQualifiersCount] = useState(4);
  const allowPublicTournaments = Boolean(features?.allowPublicTournaments);
  const [visibility, setVisibility] = useState(() => (allowPublicTournaments ? 'public' : 'invited')); // 'public' | 'invited'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [rules, setRules] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      if (!allowPublicTournaments && visibility !== 'invited') {
        setVisibility('invited');
      }
      if (formatOptions.length > 0 && !formatOptions.some((f) => f.key === format)) {
        setFormat(formatOptions[0].key);
      }
    }
  }, [open, allowPublicTournaments, visibility, formatOptions, format]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a tournament name');
      return;
    }
    setError('');
    setLoading(true);

    try {
      const groundsList = grounds
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean);

      const parsedTeams = Number(maxTeams);
      const parsedOvers = Number(defaultOvers);

      const res = await api.post('/tournaments', {
        name: name.trim(),
        venue: venue.trim(),
        grounds: groundsList.length ? groundsList : ['Ground 1', 'Ground 2'],
        teamMode,
        maxTeams: teamMode === 'open' ? 128 : (Number.isFinite(parsedTeams) && parsedTeams >= 2 ? Math.min(128, parsedTeams) : 16),
        defaultOvers: Number.isFinite(parsedOvers) && parsedOvers >= 1 ? Math.min(50, parsedOvers) : 8,
        format,
        ...(format === 'league' ? {
          pointsConfig: {
            winPoints: Math.max(1, Number(winPoints) || 2),
            tiePoints: 1,
            lossPoints: 0,
            qualifiersCount: Math.max(1, Number(qualifiersCount) || 4),
          },
        } : {}),
        visibility,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        rules: rules.trim(),
      });

      if (onCreated) onCreated(res.tournament);
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to create tournament');
    } finally {
      setLoading(false);
    }
  };

  const handleAddGroundPreset = (groundName) => {
    const list = grounds.split(',').map((g) => g.trim()).filter(Boolean);
    if (!list.includes(groundName)) {
      list.push(groundName);
      setGrounds(list.join(', '));
    }
  };

  return (
    <NativeDialog
      open={open}
      onClose={onClose}
      labelledBy={titleId}
      className="m-auto w-[calc(100%-2rem)] max-w-lg max-h-[88dvh] overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl anim-modal-slide-in"
    >
      <div className="flex max-h-[88dvh] flex-col overflow-hidden">

        {/* Compact Dark Stadium Gradient Header */}
        <div className="relative bg-gradient-to-br from-slate-950 via-navy-900 to-slate-900 px-4 py-3.5 sm:px-5 sm:py-4 text-white shrink-0 border-b border-white/10">
          <div className="pointer-events-none absolute -right-6 -top-6 h-28 w-28 rounded-full bg-amber-400/20 blur-xl" />
          <div className="pointer-events-none absolute -left-6 -bottom-6 h-24 w-24 rounded-full bg-emerald-500/15 blur-xl" />
          <button
            type="button"
            onClick={onClose}
            className="absolute right-3 top-3 p-1.5 rounded-xl text-white/80 hover:text-white hover:bg-white/15 transition active:scale-95"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-3 relative">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 shadow-md">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <h1 id={titleId} className="text-base sm:text-lg font-black text-white leading-tight">Create Tournament</h1>
              <p className="text-[11px] sm:text-xs text-slate-300">
                Knockout cup · Points Table · Multi-ground scoring
              </p>
            </div>
          </div>
        </div>

        {/* Compact Form Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-2.5 text-xs text-red-700 flex items-start gap-2">
              <Shield className="h-4 w-4 text-red-500 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form id="create-tournament-form" onSubmit={handleSubmit} className="space-y-3">
            {/* 1. Tournament Name */}
            <div>
              <label className="label font-bold text-slate-800 text-xs mb-1">
                🏆 Tournament Name *
              </label>
              <input
                type="text"
                placeholder="e.g. Kovilpatti Premier League 2026"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="input font-bold py-2 px-3 text-sm border-slate-300 focus:border-amber-500 focus:ring-amber-500/25"
                required
                autoFocus
              />
            </div>

            {/* 2. Tournament Format & Team Entry Mode */}
            <div className="space-y-2.5">
              <div>
                <label className="label font-bold text-slate-800 text-xs mb-1">
                  🥊 Tournament Format
                </label>
                <div className={`grid gap-1.5 ${formatOptions.length === 1 ? 'grid-cols-1' : formatOptions.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
                  {formatOptions.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setFormat(opt.key)}
                      className={`px-2.5 py-2 rounded-xl border text-left transition ${
                        format === opt.key
                          ? 'bg-amber-50 border-amber-400 text-amber-950 ring-1 ring-amber-500/25'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <div className="text-[11px] font-black leading-tight">{opt.badge}</div>
                      <p className="text-[9.5px] text-slate-500 leading-tight mt-0.5">{opt.desc}</p>
                    </button>
                  ))}
                </div>
              </div>

              {format === 'league' && (
                <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/60 p-2.5">
                  <div>
                    <label className="label font-bold text-indigo-950 text-[11px] mb-1">
                      Points per Win
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={10}
                      value={winPoints}
                      onChange={(e) => setWinPoints(Number(e.target.value) || 2)}
                      className="input py-1.5 px-2.5 text-xs font-black bg-white"
                    />
                  </div>
                  <div>
                    <label className="label font-bold text-indigo-950 text-[11px] mb-1">
                      Top Qualify (Playoffs)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={16}
                      value={qualifiersCount}
                      onChange={(e) => setQualifiersCount(Number(e.target.value) || 4)}
                      className="input py-1.5 px-2.5 text-xs font-black bg-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="label font-bold text-slate-800 text-xs mb-1">
                  👥 Team Limit
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    ['fixed', 'Fixed Count'],
                    ['open', 'Open Teams'],
                  ].map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setTeamMode(val)}
                      className={`px-2 py-2 rounded-xl border text-center text-[11px] font-bold transition ${
                        teamMode === val
                          ? 'bg-emerald-50 border-emerald-400 text-emerald-900 ring-1 ring-emerald-500/20'
                          : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 3. Total Teams (when Fixed) & Default Overs */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label font-bold text-slate-800 text-xs mb-1">
                  🏏 {teamMode === 'open' ? 'Teams Mode' : 'Total Teams'}
                </label>
                {teamMode === 'open' ? (
                  <div className="flex items-center justify-between bg-emerald-50/70 rounded-xl border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800">
                    <span>Open (Anytime)</span>
                    <span className="text-[10px] font-semibold text-emerald-600">No cap</span>
                  </div>
                ) : (
                  <div className="flex items-center bg-slate-50 rounded-xl border border-slate-300 px-3 py-1.5 focus-within:border-amber-500 focus-within:bg-white transition">
                    <input
                      type="number"
                      min={2}
                      max={128}
                      value={maxTeams}
                      onChange={(e) => setMaxTeams(e.target.value === '' ? '' : Math.min(128, Number(e.target.value)))}
                      onBlur={() => {
                        const n = Number(maxTeams);
                        setMaxTeams(!n || n < 2 ? 16 : Math.min(128, n));
                      }}
                      className="w-full font-black text-sm text-slate-900 bg-transparent focus:outline-none"
                    />
                    <span className="text-[11px] font-semibold text-slate-400 shrink-0">teams</span>
                  </div>
                )}
              </div>

              <div>
                <label className="label font-bold text-slate-800 text-xs mb-1">
                  ⏱️ Default Overs
                </label>
                <div className="flex items-center bg-slate-50 rounded-xl border border-slate-300 px-3 py-1.5 focus-within:border-amber-500 focus-within:bg-white transition">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={defaultOvers}
                    onChange={(e) => setDefaultOvers(e.target.value === '' ? '' : Math.min(50, Number(e.target.value)))}
                    onBlur={() => {
                      const n = Number(defaultOvers);
                      setDefaultOvers(!n || n < 1 ? 8 : Math.min(50, n));
                    }}
                    className="w-full font-black text-sm text-slate-900 bg-transparent focus:outline-none"
                  />
                  <span className="text-[11px] font-semibold text-slate-400 shrink-0">overs</span>
                </div>
              </div>
            </div>

            {/* 3. Visibility Control (Shown only when Public/Open tournaments enabled by Super Admin) */}
            {allowPublicTournaments && (
              <div>
                <label className="label font-bold text-slate-800 text-xs mb-1">
                  👁️ Visibility
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibility('public')}
                    className={`px-3 py-2 rounded-xl border text-left transition ${
                      visibility === 'public'
                        ? 'bg-emerald-50 border-emerald-400 ring-1 ring-emerald-500/20'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-bold text-xs text-slate-900">🌐 Public</div>
                    <p className="text-[10px] text-slate-500 leading-tight mt-0.5">All users can view</p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setVisibility('invited')}
                    className={`px-3 py-2 rounded-xl border text-left transition ${
                      visibility === 'invited'
                        ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-500/20'
                        : 'bg-white border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="font-bold text-xs text-slate-900">🔒 Invited Only</div>
                    <p className="text-[10px] text-slate-500 leading-tight mt-0.5">Only invited teams</p>
                  </button>
                </div>
              </div>
            )}

            {/* 4. Venue & Grounds */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="label font-bold text-slate-800 text-xs flex items-center gap-1 mb-1">
                  <MapPin className="h-3.5 w-3.5 text-slate-500" />
                  <span>Venue / Town</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Govt School Ground"
                  value={venue}
                  onChange={(e) => setVenue(e.target.value)}
                  className="input py-2 px-3 text-xs sm:text-sm font-semibold"
                />
              </div>

              <div>
                <label className="label font-bold text-slate-800 text-xs flex items-center gap-1 mb-1">
                  <Compass className="h-3.5 w-3.5 text-slate-500" />
                  <span>Grounds</span>
                </label>
                <input
                  type="text"
                  placeholder="Ground 1, Ground 2"
                  value={grounds}
                  onChange={(e) => setGrounds(e.target.value)}
                  className="input py-2 px-3 text-xs sm:text-sm font-semibold"
                />
                <div className="mt-1 flex items-center gap-1 flex-wrap">
                  {['Ground 1', 'Ground 2', 'Ground 3'].map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => handleAddGroundPreset(g)}
                      className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-1.5 py-0.5 rounded transition"
                    >
                      +{g}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 5. Tournament Dates (Optional) */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="label font-bold text-slate-800 text-xs flex items-center gap-1 mb-1">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  <span>Start Date</span>
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="input py-1.5 px-2.5 text-xs sm:text-sm"
                />
              </div>
              <div>
                <label className="label font-bold text-slate-800 text-xs flex items-center gap-1 mb-1">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  <span>End Date</span>
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="input py-1.5 px-2.5 text-xs sm:text-sm"
                />
              </div>
            </div>

            {/* 6. Rules */}
            <div>
              <label className="label font-bold text-slate-800 text-xs mb-1">
                📋 Rules &amp; Guidelines (Optional)
              </label>
              <textarea
                rows={2}
                placeholder="e.g. Red tennis ball, 2 overs powerplay, umpire decision final"
                value={rules}
                onChange={(e) => setRules(e.target.value)}
                className="input resize-none py-2 px-3 text-xs leading-relaxed"
              />
            </div>
          </form>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-outline flex-1 py-2.5 text-xs sm:text-sm font-bold rounded-xl"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="create-tournament-form"
            disabled={loading}
            className="flex-2 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 hover:from-amber-600 hover:to-orange-600 text-white font-black text-xs sm:text-sm py-2.5 px-4 shadow-md shadow-orange-500/20 transition active:scale-95 disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>Create Tournament</span>
          </button>
        </div>

      </div>
    </NativeDialog>
  );
}
