import { useEffect, useState } from 'react';
import { Check, Loader2, Users } from 'lucide-react';
import { api } from '../api.js';
import { useFetch } from '../useFetch.js';
import { ErrorBox, Modal, SkeletonList, notify } from './ui.jsx';

const XI_COUNT = 11;

export function AcceptMatchXiModal({ open, match, onClose, onAccepted }) {
  const awayId = match?.awayTeam?.id || null;
  const { data, loading, error, reload } = useFetch(open && awayId ? `/teams/${awayId}` : null, { useCache: false });
  const [selectedIds, setSelectedIds] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const players = data?.players || [];

  useEffect(() => {
    if (!open) {
      setErr('');
      setBusy(false);
      return;
    }
    if (players.length > 0) {
      setSelectedIds(players.slice(0, XI_COUNT).map((p) => p.id));
    } else {
      setSelectedIds([]);
    }
  }, [open, match?.id, players.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = (pid) => {
    setErr('');
    setSelectedIds((prev) => {
      if (prev.includes(pid)) return prev.filter((x) => x !== pid);
      if (prev.length >= XI_COUNT) return prev;
      return [...prev, pid];
    });
  };

  const handleAccept = async (e) => {
    e.preventDefault();
    if (!match?.id) return;
    if (selectedIds.length !== XI_COUNT) {
      setErr(`Select exactly ${XI_COUNT} players (${selectedIds.length}/${XI_COUNT} selected).`);
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const res = await api(`/matches/${match.id}/respond`, {
        method: 'POST',
        body: { status: 'accepted', awayPlayerIds: selectedIds },
      });
      notify.success('Playing 11 confirmed! Match accepted.');
      onAccepted?.(res);
      onClose?.();
    } catch (e2) {
      const msg = e2.message || 'Could not accept match request';
      setErr(msg);
      notify.error(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={Boolean(open && match)}
      onClose={() => !busy && onClose?.()}
      title={`Select Playing 11 · ${match?.awayTeam?.name || 'Your Team'}`}
    >
      <form onSubmit={handleAccept} className="space-y-3">
        <p className="text-xs text-slate-600">
          Choose your <strong>{XI_COUNT}</strong> playing members for <strong>{match?.homeTeam?.name}</strong> vs <strong>{match?.awayTeam?.name}</strong> ({match?.format} · {match?.overs} ov).
        </p>

        <ErrorBox message={err || error} onRetry={error ? reload : undefined} />

        <div className="flex items-center justify-between text-xs font-bold">
          <span className="flex items-center gap-1.5 text-slate-700">
            <Users className="h-3.5 w-3.5 text-emerald-600" />
            <span>Squad ({players.length})</span>
          </span>
          <span className={`badge ${selectedIds.length === XI_COUNT ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
            {selectedIds.length}/{XI_COUNT} selected
          </span>
        </div>

        {loading && players.length === 0 ? (
          <SkeletonList count={4} />
        ) : (
          <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 px-3">
            {players.map((p) => {
              const checked = selectedIds.includes(p.id);
              const disabled = !checked && selectedIds.length >= XI_COUNT;
              return (
                <li key={p.id}>
                  <label className={`flex items-center gap-2.5 py-2 text-xs sm:text-sm ${disabled ? 'opacity-50' : 'cursor-pointer'}`}>
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-pitch-600"
                      checked={checked}
                      disabled={disabled || busy}
                      onChange={() => toggle(p.id)}
                    />
                    <span className="flex-1 font-medium text-slate-900 truncate">{p.name}</span>
                    <span className="text-[11px] text-slate-500 shrink-0">
                      {p.role}{p.jerseyNumber != null ? ` · #${p.jerseyNumber}` : ''}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} disabled={busy} className="btn btn-outline text-xs">
            Cancel
          </button>
          <button
            type="submit"
            disabled={busy || selectedIds.length !== XI_COUNT}
            className="btn btn-green text-xs font-bold"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            <span>Confirm 11 &amp; Accept</span>
          </button>
        </div>
      </form>
    </Modal>
  );
}
