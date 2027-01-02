import { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pencil } from 'lucide-react';

export const teamOf = (view, id) => (view.match.homeTeam.id === id ? view.match.homeTeam : view.match.awayTeam);

export function BatTable({ state, dark, onEditPlayer }) {
  const th = dark ? 'text-slate-400' : 'text-slate-500';
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[18rem] text-left text-xs sm:text-sm">
        <thead className={`text-[11px] sm:text-xs ${th}`}>
          <tr>
            <th className="py-1 pr-2">Batter</th>
            <th className="px-1.5 sm:px-2 text-right">R</th>
            <th className="px-1.5 sm:px-2 text-right">B</th>
            <th className="px-1.5 sm:px-2 text-right">4s</th>
            <th className="px-1.5 sm:px-2 text-right">6s</th>
            <th className="pl-1.5 sm:pl-2 text-right">SR</th>
          </tr>
        </thead>
        <tbody>
          {state.battingCard.map((b) => (
            <tr key={b.id} className={dark ? 'border-t border-white/10' : 'border-t border-slate-100'}>
              {b.isPlaceholder ? (
                <>
                  <td className={`py-1 pr-2 font-semibold ${th}`}>-</td>
                  <td className={`px-1.5 sm:px-2 text-right font-bold ${th}`}>-</td>
                  <td className={`px-1.5 sm:px-2 text-right ${th}`}>-</td>
                  <td className={`px-1.5 sm:px-2 text-right ${th}`}>-</td>
                  <td className={`px-1.5 sm:px-2 text-right ${th}`}>-</td>
                  <td className={`pl-1.5 sm:pl-2 text-right ${th}`}>-</td>
                </>
              ) : (
                <>
                  <td className="py-1 pr-2">
                    {onEditPlayer ? (
                      <button
                        type="button"
                        onClick={() => onEditPlayer(b, 'batter')}
                        className={`inline-flex items-center gap-1.5 font-semibold text-left rounded px-1 -mx-1 transition cursor-pointer ${
                          dark ? 'hover:bg-white/10 text-white' : 'hover:bg-slate-100 text-slate-900'
                        }`}
                        title={`Edit ${b.name}`}
                      >
                        <span>{b.name}{b.onStrike ? '*' : ''}</span>
                        <Pencil className={`h-3 w-3 shrink-0 ${dark ? 'text-pitch-300/80' : 'text-slate-400'}`} />
                      </button>
                    ) : (
                      <span className="font-semibold">{b.name}{b.onStrike ? '*' : ''}</span>
                    )}
                    {b.dismissalText && <span className={`block text-[11px] ${th}`}>{b.dismissalText}</span>}
                  </td>
                  <td className="px-1.5 sm:px-2 text-right font-bold">{b.runs}</td>
                  <td className="px-1.5 sm:px-2 text-right">{b.balls}</td>
                  <td className="px-1.5 sm:px-2 text-right">{b.fours}</td>
                  <td className="px-1.5 sm:px-2 text-right">{b.sixes}</td>
                  <td className="pl-1.5 sm:pl-2 text-right">{Number(b.strikeRate || 0).toFixed(1)}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function BowlTable({ state, dark, onEditPlayer }) {
  const th = dark ? 'text-slate-400' : 'text-slate-500';
  if (!state.bowlingCard.length) return <p className={`py-1 text-xs ${th}`}>No overs bowled yet.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[18rem] text-left text-xs sm:text-sm">
        <thead className={`text-[11px] sm:text-xs ${th}`}>
          <tr>
            <th className="py-1 pr-2">Bowler</th>
            <th className="px-1.5 sm:px-2 text-right">O</th>
            <th className="px-1.5 sm:px-2 text-right">M</th>
            <th className="px-1.5 sm:px-2 text-right">R</th>
            <th className="px-1.5 sm:px-2 text-right">W</th>
            <th className="pl-1.5 sm:pl-2 text-right">Eco</th>
          </tr>
        </thead>
        <tbody>
          {state.bowlingCard.map((b) => (
            <tr key={b.id} className={dark ? 'border-t border-white/10' : 'border-t border-slate-100'}>
              {b.isPlaceholder ? (
                <>
                  <td className={`py-1 pr-2 font-semibold ${th}`}>-</td>
                  <td className={`px-1.5 sm:px-2 text-right ${th}`}>-</td>
                  <td className={`px-1.5 sm:px-2 text-right ${th}`}>-</td>
                  <td className={`px-1.5 sm:px-2 text-right ${th}`}>-</td>
                  <td className={`px-1.5 sm:px-2 text-right font-bold ${th}`}>-</td>
                  <td className={`pl-1.5 sm:pl-2 text-right ${th}`}>-</td>
                </>
              ) : (
                <>
                  <td className="py-1 pr-2 font-semibold">
                    {onEditPlayer ? (
                      <button
                        type="button"
                        onClick={() => onEditPlayer(b, 'bowler')}
                        className={`inline-flex items-center gap-1.5 font-semibold text-left rounded px-1 -mx-1 transition cursor-pointer ${
                          dark ? 'hover:bg-white/10 text-white' : 'hover:bg-slate-100 text-slate-900'
                        }`}
                        title={`Edit ${b.name}`}
                      >
                        <span>{b.name}{state.bowler === b.id ? '*' : ''}</span>
                        <Pencil className={`h-3 w-3 shrink-0 ${dark ? 'text-pitch-300/80' : 'text-slate-400'}`} />
                      </button>
                    ) : (
                      <span>{b.name}{state.bowler === b.id ? '*' : ''}</span>
                    )}
                  </td>
                  <td className="px-1.5 sm:px-2 text-right">{b.overs}</td>
                  <td className="px-1.5 sm:px-2 text-right">{b.maidens}</td>
                  <td className="px-1.5 sm:px-2 text-right">{b.runs}</td>
                  <td className="px-1.5 sm:px-2 text-right font-bold">{b.wickets}</td>
                  <td className="pl-1.5 sm:pl-2 text-right">{Number(b.economy || 0).toFixed(1)}</td>
                </>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ExtrasLine({ state, dark }) {
  const e = state.extras;
  return (
    <p className={`text-sm ${dark ? 'text-slate-300' : 'text-slate-600'}`}>
      <span className="font-semibold">Extras {e.total}</span> (wd {e.wide}, nb {e.noball}, b {e.bye}, lb {e.legbye})
    </p>
  );
}

function chipTone(l, dark) {
  if (l.includes('W') && !l.startsWith('Wd')) return 'bg-red-600 text-white';
  if (l.startsWith('Wd') && l.includes('+W')) return 'bg-red-600 text-white';
  if (l === '4') return 'bg-blue-500 text-white';
  if (l === '6') return 'bg-pitch-600 text-white';
  if (/^(Wd|Nb)/.test(l)) return 'bg-amber-400 text-amber-950';
  return dark ? 'bg-white/15 text-white' : 'bg-slate-200 text-slate-800';
}

export function BallChips({ labels, dark }) {
  if (!labels.length) return <p className={`text-sm ${dark ? 'text-slate-400' : 'text-slate-500'}`}>No balls yet</p>;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="Recent balls">
      {labels.map((l, i) => <li key={i} className={`flex h-8 min-w-8 items-center justify-center rounded-full px-1.5 text-xs font-bold ${chipTone(l, dark)}`}>{l}</li>)}
    </ul>
  );
}

/**
 * Real-time Over-by-Over Recent Balls timeline:
 * - Newest over on top (e.g., Ov 5 -> Ov 4 -> Ov 3 below), with vertical scroll
 *   showing ~1.5 overs by default so earlier overs scroll smoothly below.
 * - Each delivery clearly displays its ball chip + crisp `over.ball` tag (e.g. 2.1, 2.2, 2.3).
 */
export function LastTenBallsStrip({ state, dark = false, title, compact = false }) {
  const { t } = useTranslation();
  const scrollerRef = useRef(null);
  const allBalls = state?.balls || [];
  const latestSeq = allBalls[allBalls.length - 1]?.seq ?? allBalls.length;
  const heading = title || t('scoring.recentBalls');

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollTo({ top: 0, behavior: 'smooth' });
  }, [latestSeq, allBalls.length]);

  if (!allBalls.length) return null;

  const summaryByOver = new Map();
  (state?.overSummary || []).forEach((o) => summaryByOver.set(o.over, o));

  // Group deliveries by over and sort newest over first (e.g. Ov 5 on top -> Ov 4 -> Ov 3 below)
  const groupsMap = new Map();
  allBalls.forEach((b) => {
    const ovIdx = Number.isInteger(b.over) ? b.over : 0;
    if (!groupsMap.has(ovIdx)) {
      const meta = summaryByOver.get(ovIdx);
      groupsMap.set(ovIdx, {
        over: ovIdx,
        number: meta?.number ?? ovIdx + 1,
        bowlerName: meta?.bowlerName || '',
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        complete: Boolean(meta?.complete),
        balls: [],
      });
    }
    const g = groupsMap.get(ovIdx);
    g.balls.push(b);
    g.runs += Number(b.teamRuns ?? b.runs ?? 0);
    if (b.wicket) g.wickets += 1;
    if (b.legal) g.legalBalls += 1;
  });

  const oversNewestFirst = [...groupsMap.values()].sort((a, b) => b.over - a.over);
  const latestOverGroup = oversNewestFirst[0];
  const totalOversCount = oversNewestFirst.length;
  const lastTen = allBalls.slice(-10);
  const runsSum = lastTen.reduce((s, b) => s + Number(b.teamRuns ?? b.runs ?? 0), 0);
  const wktSum = lastTen.reduce((s, b) => s + (b.wicket ? 1 : 0), 0);

  return (
    <div
      className={`rounded-2xl border px-3 py-2.5 space-y-2 ${
        dark
          ? 'bg-slate-900/95 border-white/15 text-white'
          : 'bg-white border-slate-200/90 text-slate-900 shadow-xs'
      }`}
      aria-label={heading}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`text-xs font-black tracking-tight truncate ${dark ? 'text-white' : 'text-slate-800'}`}>
            {heading}
          </span>
          <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${
            dark ? 'bg-white/10 text-slate-300' : 'bg-slate-100 text-slate-600'
          }`}>
            {totalOversCount} {totalOversCount === 1 ? t('scoring.oversWord') : t('scoring.oversPlural')}
          </span>
        </div>
        <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold shrink-0 ${
          dark ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-50 border border-emerald-200/80 text-emerald-800'
        }`}>
          {runsSum} {runsSum === 1 ? t('scoring.runsWord') : t('scoring.runsPlural')}{wktSum > 0 ? ` · ${wktSum} ${t('scoring.wktShort')}` : ''}
        </span>
      </div>

      {/* ~1.5 Overs visible cleanly; newest over on top, older overs scroll below with gentle spacing */}
      <div
        ref={scrollerRef}
        className={`recent-overs-vscroller space-y-2 pr-0.5 ${
          compact ? 'max-h-[126px]' : 'max-h-[144px]'
        } ${dark ? 'recent-overs-vscroller-dark' : ''}`}
      >
        {oversNewestFirst.map((g, gIdx) => {
          const isTopLatest = gIdx === 0;
          const isLiveOver = isTopLatest && !g.complete && !state?.completed;
          return (
            <div
              key={g.over}
              className={`rounded-xl border px-2.5 py-2 space-y-1.5 transition ${
                isTopLatest
                  ? dark
                    ? 'bg-emerald-950/40 border-emerald-400/35'
                    : 'bg-gradient-to-r from-emerald-50/75 via-white to-slate-50/60 border-emerald-200/90'
                  : dark
                  ? 'bg-white/5 border-white/10'
                  : 'bg-slate-50/70 border-slate-200/80'
              }`}
            >
              {/* Over Header: Ov Number · Bowler · Over Runs */}
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-black uppercase shrink-0 ${
                      isLiveOver
                        ? 'bg-emerald-600 text-white'
                        : isTopLatest
                        ? 'bg-navy-900 text-white'
                        : dark
                        ? 'bg-white/15 text-slate-200'
                        : 'bg-slate-200/80 text-slate-700'
                    }`}
                  >
                    {isLiveOver && <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />}
                    <span>{t('scoring.ovShort')} {g.number}</span>
                  </span>
                  {g.bowlerName && (
                    <span className={`font-semibold truncate ${dark ? 'text-slate-200' : 'text-slate-700'}`}>
                      {g.bowlerName}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`font-black tabular-nums ${dark ? 'text-white' : 'text-slate-900'}`}>
                    {g.runs}R{g.wickets > 0 ? ` · ${g.wickets}W` : ''}
                  </span>
                  <span className={`text-[10px] font-semibold ${dark ? 'text-slate-400' : 'text-slate-500'}`}>
                    {g.complete ? t('scoring.complete') : `${g.legalBalls}/6`}
                  </span>
                </div>
              </div>

              {/* Single-row ball tiles inside this over, each displaying over.ball (e.g. 2.1, 2.2) */}
              <div className="overflow-x-auto no-scrollbar touch-pan-x">
                <ul className="inline-flex flex-nowrap items-center gap-1.5 py-0.5">
                  {g.balls.map((b, i) => {
                    const isLatestBall = b.seq === latestSeq && isTopLatest && latestOverGroup?.over === g.over;
                    return (
                      <li
                        key={b.seq ?? i}
                        className={`inline-flex flex-col items-center justify-center rounded-lg border px-1.5 py-1 min-w-[34px] shrink-0 ${
                          isLatestBall
                            ? dark
                              ? 'bg-emerald-500/20 border-emerald-400/70'
                              : 'bg-emerald-50/90 border-emerald-400 shadow-2xs'
                            : dark
                            ? 'bg-slate-800/80 border-white/10'
                            : 'bg-white border-slate-200/80'
                        }`}
                        title={b.overLabel ? `${t('scoring.ovShort')} ${b.overLabel}: ${b.label}` : b.label}
                      >
                        <span
                          className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-black shadow-2xs ${chipTone(b.label, dark)}`}
                        >
                          {b.label}
                        </span>
                        {b.overLabel && (
                          <span className={`mt-0.5 text-[9px] font-mono font-bold tabular-nums leading-none ${
                            isLatestBall
                              ? dark ? 'text-emerald-300' : 'text-emerald-700'
                              : dark ? 'text-slate-400' : 'text-slate-500'
                          }`}>
                            {b.overLabel}
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Compact horizontal strip showing ONLY the current over in progress.
 * If a bowler bowls multiple wides/no balls (5-6 extras), it automatically
 * wraps or scrolls horizontally with touch support so all balls are clearly visible.
 */
export function CurrentOverStrip({ state, dark = false }) {
  const muted = dark ? 'text-slate-300' : 'text-slate-600';
  const idx = state.currentOver;
  const overs = state.overSummary || [];
  const current = state.completed ? null : overs[idx] || { number: idx + 1, bowlerName: state.bowlerName, runs: 0, wickets: 0, legalBalls: 0, balls: [] };
  if (!current) return null;
  const empties = Math.max(0, 6 - current.legalBalls);
  const isLongOver = current.balls.length > 5;

  return (
    <div className={`rounded-xl px-2.5 py-1.5 transition-all ${dark ? 'bg-white/10 ring-1 ring-pitch-400/40' : 'bg-green-50 ring-1 ring-green-200'}`} aria-label={`Over ${current.number}, in progress`}>
      <div className={`flex ${isLongOver ? 'flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5' : 'items-center justify-between gap-2'}`}>
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="text-xs font-bold text-pitch-400 shrink-0">Ov {current.number}</span>
          <span className={`text-[11px] truncate ${muted}`}>
            {current.bowlerName ? `${current.bowlerName}` : 'This over'} · <span className="font-semibold text-white">{current.runs}R{current.wickets ? `, ${current.wickets}w` : ''}</span>
            {current.balls.length > 6 && (
              <span className="ml-1 rounded-full bg-amber-500/20 px-1.5 py-0.2 text-[10px] font-bold text-amber-300">
                {current.balls.length} balls
              </span>
            )}
          </span>
        </div>

        {/* Horizontal scrollable balls container with touch scroll for handling 5-6 wides */}
        <div className="overflow-x-auto max-w-full pb-0.5 no-scrollbar touch-pan-x">
          <ul className="flex items-center gap-1 shrink-0 py-0.5" aria-label="Balls in this over">
            {current.balls.map((l, i) => (
              <li
                key={i}
                className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[11px] font-bold shadow-2xs shrink-0 ${chipTone(l, dark)}`}
                title={`Ball ${i + 1}: ${l}`}
              >
                {l}
              </li>
            ))}
            {Array.from({ length: empties }).map((_, i) => (
              <li key={`e${i}`} aria-hidden className={`h-6 w-6 shrink-0 rounded-full border border-dashed ${dark ? 'border-white/25' : 'border-slate-300'}`} />
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/**
 * Clean list of previous overs that can sit lower down or in an accordion.
 */
export function PreviousOversList({ state, dark = false }) {
  const [showAll, setShowAll] = useState(false);
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const idx = state.currentOver;
  const overs = state.overSummary || [];
  const previous = overs.filter((o) => (state.completed ? true : o.over < idx)).slice().reverse();
  if (previous.length === 0) return null;
  const shown = showAll ? previous : previous.slice(0, 3);

  return (
    <div className="space-y-1.5 pt-2">
      <div className="flex items-center justify-between">
        <p className={`text-xs font-semibold uppercase tracking-wide ${muted}`}>Previous overs</p>
        {previous.length > 3 && (
          <button type="button" onClick={() => setShowAll(!showAll)} className={`text-xs font-semibold ${dark ? 'text-pitch-400' : 'text-blue-600'} hover:underline`}>
            {showAll ? 'Show fewer' : `Show all (${previous.length})`}
          </button>
        )}
      </div>
      <ul className="divide-y divide-slate-100 dark:divide-white/10">
        {shown.map((o) => (
          <li key={o.over} className="flex items-center justify-between gap-2 py-1.5 text-xs">
            <span className="font-semibold w-12 shrink-0">Ov {o.number}</span>
            <span className={`truncate flex-1 min-w-0 ${muted}`}>{o.bowlerName}</span>
            <span className="font-semibold text-right shrink-0">{o.runs}R{o.wickets ? `, ${o.wickets}w` : ''}</span>
            <div className="overflow-x-auto max-w-[140px] sm:max-w-xs no-scrollbar touch-pan-x">
              <ul className="flex items-center gap-1 shrink-0">
                {o.balls.map((l, i) => (
                  <li key={i} className={`flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-bold ${chipTone(l, dark)}`}>
                    {l}
                  </li>
                ))}
              </ul>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Adaptive grid: pick cols so overs fit in 1–4 rows based on total count
function overGridCols(count) {
  if (count <= 8) {
    // Single row: exact column count
    const map = { 1: 'grid-cols-1', 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-4', 5: 'grid-cols-5', 6: 'grid-cols-6', 7: 'grid-cols-7', 8: 'grid-cols-8' };
    return map[count] || 'grid-cols-8';
  }
  if (count <= 16) return 'grid-cols-8';   // 2 rows of up to 8
  if (count <= 24) return 'grid-cols-8';   // 3 rows of up to 8
  return 'grid-cols-8';                    // 4+ rows of 8
}

/**
 * Compact grid of previous overs — each over is a small card showing number, bowler, runs and ball chips.
 * Rows grow automatically: 1 row for ≤8 overs, 2 rows for 9–16, 3 rows for 17–24, 4+ rows for 25+.
 */
export function OverByOver({ state, dark = false }) {
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const idx = state.currentOver;
  const overs = state.overSummary;
  const current = state.completed ? null : overs[idx] || { number: idx + 1, bowlerName: state.bowlerName, runs: 0, wickets: 0, legalBalls: 0, balls: [] };
  // For the grid we show ALL previous overs (chronological order, oldest first so grid reads L→R)
  const previous = overs.filter((o) => (state.completed ? true : o.over < idx));
  const empties = current ? Math.max(0, 6 - current.legalBalls) : 0;

  const gridCols = overGridCols(previous.length);

  return (
    <div className="space-y-3">
      {/* Current over — big card */}
      {current && (
        <div className={`rounded-xl p-3 ${dark ? 'bg-white/10 ring-1 ring-pitch-400/60' : 'bg-green-50 ring-1 ring-green-300'}`} aria-label={`Over ${current.number}, in progress`}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-bold">
              Over {current.number} <span className={`badge ml-1 ${dark ? 'bg-pitch-600/30 text-pitch-400' : 'bg-green-200 text-green-800'}`}>this over</span>
            </p>
            <p className={`text-xs ${muted}`}>{current.bowlerName ? `${current.bowlerName} bowling` : 'Choose the bowler'} · <span className="font-semibold">{current.runs} run{current.runs === 1 ? '' : 's'}{current.wickets ? `, ${current.wickets} wkt` : ''}</span></p>
          </div>
          <ul className="flex flex-wrap items-center gap-2" aria-label="Balls in this over">
            {current.balls.map((l, i) => <li key={i} className={`flex h-10 min-w-10 items-center justify-center rounded-full px-2 text-sm font-bold ${chipTone(l, dark)}`}>{l}</li>)}
            {Array.from({ length: empties }).map((_, i) => <li key={`e${i}`} aria-hidden className={`h-10 w-10 rounded-full border-2 border-dashed ${dark ? 'border-white/25' : 'border-slate-300'}`} />)}
          </ul>
        </div>
      )}

      {/* Previous overs — adaptive grid */}
      {previous.length > 0 && (
        <div>
          <p className={`mb-2 text-xs font-semibold uppercase tracking-wide ${muted}`}>
            Previous overs <span className={`ml-1 font-normal ${muted}`}>({previous.length})</span>
          </p>
          <div className={`grid ${gridCols} gap-1.5`}>
            {previous.map((o) => (
              <div
                key={o.over}
                className={`rounded-lg p-1.5 ${dark ? 'bg-white/8 ring-1 ring-white/15' : 'bg-slate-50 ring-1 ring-slate-200'}`}
              >
                {/* Over number + score */}
                <div className="flex items-baseline justify-between gap-1 mb-1">
                  <span className={`text-[10px] font-bold leading-none ${dark ? 'text-slate-300' : 'text-slate-700'}`}>Ov {o.number}</span>
                  <span className={`text-[10px] font-semibold leading-none ${o.wickets ? 'text-red-500' : dark ? 'text-pitch-400' : 'text-emerald-600'}`}>
                    {o.runs}R{o.wickets ? `·${o.wickets}W` : ''}
                  </span>
                </div>
                {/* Bowler name — truncated */}
                {o.bowlerName && (
                  <p className={`truncate text-[9px] leading-none mb-1 ${muted}`}>{o.bowlerName}</p>
                )}
                {/* Ball chips */}
                <div className="flex flex-wrap gap-[2px]">
                  {(o.balls || []).map((l, i) => (
                    <span key={i} className={`flex h-4 min-w-4 items-center justify-center rounded-full px-0.5 text-[8px] font-bold leading-none ${chipTone(l, dark)}`}>{l}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!current && previous.length === 0 && <p className={`text-sm ${muted}`}>No balls yet</p>}
    </div>
  );
}

export function InningsScorecard({ inn, teamName }) {
  const s = inn.state;
  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h3 className="font-bold text-slate-900">{teamName} innings</h3>
        <span className="text-lg font-extrabold text-slate-900">{s.runs}/{s.wickets} <span className="text-sm font-medium text-slate-500">({s.overs} ov)</span></span>
      </div>
      <BatTable state={s} />
      <ExtrasLine state={s} />
      {s.yetToBat.length > 0 && <p className="text-sm text-slate-600"><span className="font-semibold">Yet to bat:</span> {s.yetToBat.map((p) => p.name).join(', ')}</p>}
      {s.fow.length > 0 && (
        <p className="text-sm text-slate-600">
          <span className="font-semibold">Fall of wickets:</span> {s.fow.map((f) => `${f.wicket}-${f.runs} (${f.name}, ${f.over} ov)`).join(', ')}
        </p>
      )}
      <BowlTable state={s} />
    </div>
  );
}

export function Commentary({ inn, limit = 60 }) {
  const [all, setAll] = useState(false);
  const list = all ? inn.state.commentary : inn.state.commentary.slice(0, limit);
  if (!list.length) return <p className="py-4 text-sm text-slate-500">No commentary yet.</p>;
  return (
    <div>
      <ul className="divide-y divide-slate-100">
        {list.map((c) => (
          <li key={c.seq} className="flex gap-3 py-2 text-sm">
            <span className="w-9 shrink-0 font-mono text-xs text-slate-400">{c.over}</span>
            <span className={`flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-1 text-xs font-bold ${c.wicket ? 'bg-red-600 text-white' : c.boundary ? 'bg-blue-500 text-white' : 'bg-slate-200 text-slate-700'}`}>{c.label}</span>
            <span className={c.wicket ? 'font-semibold text-red-700' : 'text-slate-700'}>{c.text}</span>
          </li>
        ))}
      </ul>
      {!all && inn.state.commentary.length > limit && <button className="btn btn-outline mt-3 w-full" onClick={() => setAll(true)}>Show all {inn.state.commentary.length} balls</button>}
    </div>
  );
}

/** Tabs: one per innings + commentary. */
export function ScorecardTabs({ view }) {
  const [tab, setTab] = useState(0);
  const [mode, setMode] = useState('card');
  if (!view.innings.length) return <p className="py-6 text-center text-sm text-slate-500">The match has not started yet.</p>;
  const inn = view.innings[Math.min(tab, view.innings.length - 1)];
  const name = teamOf(view, inn.battingTeam).name;
  return (
    <div className="card p-4">
      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {view.innings.map((i, idx) => (
          <button key={i.id} role="tab" aria-selected={tab === idx} onClick={() => setTab(idx)} className={`btn !py-1.5 ${tab === idx ? 'btn-green' : 'btn-outline'}`}>{teamOf(view, i.battingTeam).name}</button>
        ))}
        <span className="mx-1 hidden w-px bg-slate-200 sm:block" />
        <button className={`btn !py-1.5 ${mode === 'card' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMode('card')}>Scorecard</button>
        <button className={`btn !py-1.5 ${mode === 'comm' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMode('comm')}>Commentary</button>
      </div>
      {mode === 'card' ? <InningsScorecard inn={inn} teamName={name} /> : <Commentary inn={inn} />}
    </div>
  );
}
