import { useState } from 'react';
import { Trophy, X, Loader2, Calendar, MapPin, Shield, Sparkles, Compass } from 'lucide-react';
import { api } from '../api.js';

export function TournamentCreateModal({ open, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [venue, setVenue] = useState('');
  const [grounds, setGrounds] = useState('Ground 1, Ground 2');
  const [maxTeams, setMaxTeams] = useState(16);
  const [defaultOvers, setDefaultOvers] = useState(8);
  const [format, setFormat] = useState('knockout');
  const [visibility, setVisibility] = useState('public'); // 'public' | 'invited'
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [rules, setRules] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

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
        maxTeams: Number.isFinite(parsedTeams) && parsedTeams >= 2 ? Math.min(128, parsedTeams) : 16,
        defaultOvers: Number.isFinite(parsedOvers) && parsedOvers >= 1 ? Math.min(50, parsedOvers) : 8,
        format,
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-slate-200 bg-white shadow-2xl relative flex flex-col max-h-[92dvh] sm:max-h-[88vh] overflow-hidden my-auto">

        {/* Compact Gradient Header */}
        <div className="relative bg-gradient-to-br from-amber-500 via-orange-500 to-red-500 px-4 py-3.5 sm:px-5 sm:py-4 text-white shrink-0">
          <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/10" />
          <button
            onClick={onClose}
            className="absolute right-3 top-3 p-1.5 rounded-xl text-white/80 hover:text-white hover:bg-white/20 transition active:scale-95"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-3 relative">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 border border-white/30 backdrop-blur-sm shadow-sm">
              <Trophy className="h-5 w-5 text-white" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-white leading-tight">Create Tournament</h2>
              <p className="text-[11px] sm:text-xs text-orange-100">
                Knockout cup · Multi-ground · Village &amp; league bracket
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

            {/* 2. Total Teams (16 default) & Default Overs (8 default) — Compact inputs */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label font-bold text-slate-800 text-xs mb-1">
                  🏏 Total Teams
                </label>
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

            {/* 3. Visibility Control (Compact) */}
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
    </div>
  );
}
