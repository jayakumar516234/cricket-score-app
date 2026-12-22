import { BarChart3, Pencil, Sparkles, SlidersHorizontal, Trophy } from 'lucide-react';

export function PointsTableCard({
  standings = [],
  pointsConfig = {},
  isOrganizer = false,
  onEditSettings,
  onAdjustTeam,
  onGenerateLeagueMatches,
  matchesCount = 0,
  busy = false,
}) {
  const winPts = pointsConfig?.winPoints ?? 2;
  const tiePts = pointsConfig?.tiePoints ?? 1;
  const qualifiersCount = pointsConfig?.qualifiersCount ?? 4;

  return (
    <div className="space-y-3">
      {/* Header / Rules Summary */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-blue-600 text-white shadow-xs">
            <BarChart3 className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-black text-slate-900 leading-tight">
              Points Table (Standings)
            </h3>
            <p className="text-[11px] text-slate-500">
              Win: <strong>{winPts} pts</strong> · Tie/NR: <strong>{tiePts} pt</strong> · Top <strong>{qualifiersCount}</strong> qualify for Playoffs
            </p>
          </div>
        </div>

        {isOrganizer && (
          <div className="flex flex-wrap items-center gap-2">
            {matchesCount === 0 && standings.length >= 2 && onGenerateLeagueMatches && (
              <button
                type="button"
                disabled={busy}
                onClick={onGenerateLeagueMatches}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white font-black text-xs px-3 py-2 shadow-xs transition disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Generate League Fixtures</span>
              </button>
            )}
            {onEditSettings && (
              <button
                type="button"
                onClick={onEditSettings}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 font-bold text-xs px-3 py-2 transition"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-600" />
                <span>Edit Points Rules</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Table */}
      {standings.length === 0 ? (
        <div className="card p-8 text-center text-slate-500">
          <Trophy className="mx-auto mb-2 h-9 w-9 text-slate-300" />
          <p className="font-bold text-slate-800 text-sm">No teams in Points Table yet</p>
          <p className="text-xs text-slate-400 mt-1">
            Add teams to this tournament to view live standings and Net Run Rate (NRR).
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-navy-950 text-white text-[10.5px] sm:text-xs font-black uppercase tracking-wider">
                  <th className="py-2.5 pl-3 pr-1.5 w-10">#</th>
                  <th className="py-2.5 px-2 min-w-[130px]">Team</th>
                  <th className="py-2.5 px-2 text-center">P</th>
                  <th className="py-2.5 px-2 text-center">W</th>
                  <th className="py-2.5 px-2 text-center">L</th>
                  <th className="py-2.5 px-2 text-center">T/NR</th>
                  <th className="py-2.5 px-2 text-center bg-white/10">Pts</th>
                  <th className="py-2.5 px-2 text-right">NRR</th>
                  <th className="py-2.5 px-2 text-center hidden sm:table-cell">Form</th>
                  {isOrganizer && onAdjustTeam && (
                    <th className="py-2.5 pr-3 pl-1 text-right">Edit</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {standings.map((row, idx) => {
                  const isBoundary = idx + 1 === qualifiersCount && standings.length > qualifiersCount;
                  const tn = row.tied + row.nr;
                  return (
                    <tr
                      key={row.teamId}
                      className={`transition ${
                        row.teamStatus === 'winner'
                          ? 'bg-amber-50/60'
                          : row.qualifies
                          ? 'bg-emerald-50/25 hover:bg-emerald-50/50'
                          : row.teamStatus === 'eliminated'
                          ? 'bg-red-50/20 opacity-75'
                          : 'hover:bg-slate-50'
                      } ${isBoundary ? 'border-b-2 border-dashed border-emerald-400' : ''}`}
                    >
                      <td className="py-2.5 pl-3 pr-1.5 font-mono font-black">
                        <div className="inline-flex items-center gap-1">
                          <span className="text-slate-700">{row.pos}</span>
                          {row.teamStatus === 'winner' ? (
                            <span title="Champion">🏆</span>
                          ) : row.qualifies ? (
                            <span
                              className="inline-flex h-4 w-4 items-center justify-center rounded bg-emerald-600 text-[9px] font-black text-white"
                              title="In Qualification Zone"
                            >
                              Q
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="font-bold text-slate-900 truncate max-w-[160px] sm:max-w-[220px]">
                          {row.name}
                        </div>
                        {row.adjustment !== 0 && (
                          <span
                            className={`text-[10px] font-bold ${
                              row.adjustment > 0 ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {row.adjustment > 0 ? `+${row.adjustment}` : row.adjustment} adj
                            {row.adjustmentReason ? ` (${row.adjustmentReason})` : ''}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-center font-semibold text-slate-700">{row.played}</td>
                      <td className="py-2.5 px-2 text-center font-bold text-emerald-700">{row.won}</td>
                      <td className="py-2.5 px-2 text-center font-semibold text-rose-600">{row.lost}</td>
                      <td className="py-2.5 px-2 text-center font-semibold text-slate-500">{tn}</td>
                      <td className="py-2.5 px-2 text-center bg-slate-50/80">
                        <span className="inline-flex min-w-[28px] justify-center rounded-lg bg-navy-900 px-2 py-0.5 font-mono font-black text-white text-xs">
                          {row.points}
                        </span>
                      </td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono font-bold ${
                          row.nrr > 0 ? 'text-emerald-700' : row.nrr < 0 ? 'text-rose-600' : 'text-slate-500'
                        }`}
                      >
                        {row.nrrDisplay}
                      </td>
                      <td className="py-2.5 px-2 text-center hidden sm:table-cell">
                        {row.recentForm?.length > 0 ? (
                          <div className="inline-flex items-center gap-0.5">
                            {row.recentForm.map((f, fi) => (
                              <span
                                key={fi}
                                className={`inline-flex h-4 w-4 items-center justify-center rounded text-[9px] font-black ${
                                  f === 'W'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : f === 'L'
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {f}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-300 text-[10px]">–</span>
                        )}
                      </td>
                      {isOrganizer && onAdjustTeam && (
                        <td className="py-2.5 pr-3 pl-1 text-right">
                          <button
                            type="button"
                            onClick={() => onAdjustTeam(row)}
                            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-100 p-1.5 text-slate-600 hover:text-indigo-700 transition"
                            title={`Adjust bonus/penalty points for ${row.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="bg-slate-50 border-t border-slate-100 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded bg-emerald-600 text-[8px] font-black text-white">
                  Q
                </span>
                Top {qualifiersCount} Qualification Zone
              </span>
              <span>NRR = Net Run Rate (Playoff matches excluded)</span>
            </div>
            <span>P: Played · W: Won · L: Lost · Pts: Points</span>
          </div>
        </div>
      )}
    </div>
  );
}
