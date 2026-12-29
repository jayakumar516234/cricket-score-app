import { Trophy } from 'lucide-react';
import { TeamLogo } from './ui.jsx';

export function MatchScoreLine({ match }) {
  const sc = (teamId) => match.scores?.find((s) => s.team === teamId);

  const Side = ({ team }) => {
    const s = sc(team?.id);
    return (
      <div className="flex flex-1 items-center gap-2 min-w-0">
        <TeamLogo team={team} size={30} />
        <div className="min-w-0 flex-1">
          <div className="text-xs sm:text-sm font-extrabold text-slate-900 truncate leading-snug">
            {team?.name}
          </div>
          <div className="text-xs font-semibold text-slate-700 leading-snug">
            {s ? (
              <span className="inline-flex items-center gap-1">
                <span className="font-mono font-black text-slate-900">{s.runs}/{s.wickets}</span>
                {s.overs ? <span className="text-[11px] text-slate-500 font-semibold">({s.overs} ov)</span> : null}
              </span>
            ) : (
              <span className="text-slate-400 font-medium text-[11px]">Yet to bat</span>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="mt-2.5 flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200/70">
        <Side team={match.homeTeam} />
        <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200/90 text-[9.5px] font-black text-slate-600">
          VS
        </div>
        <Side team={match.awayTeam} />
      </div>

      {match.resultSummary && (
        <div className="mt-2 flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200/80">
          <Trophy className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
          <span className="truncate">{match.resultSummary}</span>
        </div>
      )}
    </>
  );
}
