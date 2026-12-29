import { Trophy } from 'lucide-react';
import { TeamLogo } from './ui.jsx';

export function MatchScoreLine({ match }) {
  const sc = (teamId) => match.scores?.find((s) => s.team === teamId);

  const Side = ({ team }) => {
    const s = sc(team?.id);
    return (
      <div className="flex flex-1 items-center gap-1.5 min-w-0">
        <TeamLogo team={team} size={24} />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold text-slate-900 truncate leading-tight">{team?.name}</div>
          <div className="text-[11px] font-semibold text-slate-700 leading-tight">
            {s ? (
              <span className="inline-flex items-center gap-1">
                <span className="font-mono font-extrabold text-slate-900">{s.runs}/{s.wickets}</span>
                {s.overs ? <span className="text-[10px] text-slate-500 font-medium">({s.overs})</span> : null}
              </span>
            ) : (
              <span className="text-slate-400 font-normal text-[10px]">Yet to bat</span>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="mt-1.5 flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-slate-50/90 border border-slate-200/60">
        <Side team={match.homeTeam} />
        <div className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[8.5px] font-black text-slate-500">
          VS
        </div>
        <Side team={match.awayTeam} />
      </div>

      {match.resultSummary && (
        <div className="mt-1.5 flex items-center gap-1 text-[10.5px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/80">
          <Trophy className="h-3 w-3 text-emerald-600 shrink-0" />
          <span className="truncate">{match.resultSummary}</span>
        </div>
      )}
    </>
  );
}
