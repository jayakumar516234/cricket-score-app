import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Trophy, Radio, Crown, RefreshCw } from 'lucide-react';
import { useFetch } from '../useFetch.js';
import { api } from '../api.js';
import { ErrorBox, SkeletonScorecard, StatusBadge, TeamLogo } from '../components/ui.jsx';
import { BatTable, BowlTable, ExtrasLine, OverByOver, ScorecardTabs, teamOf } from '../components/ScoreParts.jsx';
import { WhatsAppShareButton } from '../components/WhatsAppShare.jsx';
import { OverBarChart } from '../components/OverBarChart.jsx';
import { LiveMatchChat } from '../components/LiveMatchChat.jsx';
import { AdBanner } from '../components/AdBanner.jsx';

export default function PublicLiveMatch() {
  const { id } = useParams();
  const userLivePref = localStorage.getItem('cricket_live_updates') !== 'false';
  const [poll, setPoll] = useState(userLivePref ? 3000 : 0);
  const [features, setFeatures] = useState({ liveMatchEnabled: true, liveChatEnabled: true });

  useEffect(() => {
    api('/config/features/public')
      .then((d) => {
        if (d?.features) setFeatures(d.features);
      })
      .catch(() => {});
  }, []);

  // Unauthenticated fetch from public endpoint!
  const { data: view, error, loading, reload } = useFetch(`/matches/public/${id}`, { poll });

  useEffect(() => {
    if (view && ['completed', 'abandoned', 'declined'].includes(view.match?.status)) {
      setPoll(0); // Stop polling when finished
    }
  }, [view?.match?.status]);

  if (loading && !view) return <SkeletonScorecard />;
  if (error) return (
    <div className="max-w-md mx-auto p-4 space-y-3 text-center">
      <ErrorBox message={error} onRetry={reload} />
    </div>
  );

  const { match } = view;
  const inn1 = view.innings?.[0];
  const inn = view.innings?.[match.currentInnings - 1] || inn1;
  const st = inn?.state;
  const batting = inn ? teamOf(view, inn.battingTeam) : match.homeTeam;
  const bowling = inn ? teamOf(view, inn.bowlingTeam) : match.awayTeam;

  const atCrease = st?.battingCard?.filter((b) => !b.out && (b.id === st.striker || b.id === st.nonStriker)) || [];
  const activeBowlerCard = st?.bowlingCard?.length
    ? (st.bowler
        ? st.bowlingCard.filter((b) => b.id === st.bowler)
        : st.bowlingCard.slice(-1))
    : [];
  const rrr = st?.target != null && st?.ballsRemaining > 0 ? ((st.runsRequired / st.ballsRemaining) * 6).toFixed(2) : null;
  const isFinished = match.status === 'completed' || match.status === 'abandoned';
  const tossTeam = match.toss?.winner === match.homeTeam.id ? match.homeTeam : match.awayTeam;

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 pb-12">
      {/* Top Fan Banner */}
      <header className="sticky top-0 z-40 bg-navy-950 text-white shadow-md border-b border-navy-800">
        <div className="max-w-2xl mx-auto px-4 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {match.status === 'live' && <span className="flex h-2.5 w-2.5 rounded-full bg-red-500 animate-ping" />}
            <span className={`text-xs font-black uppercase tracking-wider ${match.status === 'live' ? 'text-red-400' : isFinished ? 'text-emerald-400' : 'text-slate-300'}`}>
              {match.status === 'live' ? 'LIVE MATCH SCORE' : match.status === 'completed' ? 'FINAL SCORECARD' : match.status === 'abandoned' ? 'MATCH ABANDONED' : 'MATCH CENTER'}
            </span>
          </div>

          <span className="text-[11px] font-semibold text-slate-400">
            Scorecard View
          </span>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-3 sm:p-4 space-y-4">
        {/* Match Header */}
        <section className="card p-3.5 flex items-center justify-between gap-2 shadow-xs">
          <div>
            <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {match.homeTeam.name} vs {match.awayTeam.name}
            </h1>
            <p className="text-xs text-slate-500">
              {match.format} · {match.overs} Overs{match.venue ? ` · ${match.venue}` : ''}
            </p>
          </div>
          <StatusBadge status={match.status} />
        </section>

        {/* Broadcast Status Notice if Super Admin paused it */}
        {!features.liveMatchEnabled && match.status === 'live' && (
          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-center space-y-1 text-amber-900 shadow-xs">
            <Radio className="h-6 w-6 mx-auto text-amber-600 animate-pulse" />
            <p className="font-bold text-sm">Live Score Broadcast Paused</p>
            <p className="text-xs text-amber-800">
              Live score updates are paused. Final scores will appear after the match.
            </p>
          </div>
        )}

        {/* Manual refresh button if user turned off live auto-updates */}
        {!userLivePref && match.status === 'live' && (
          <div className="flex items-center justify-between rounded-xl bg-slate-200/80 px-3 py-2 text-xs">
            <span className="text-slate-600">Live updates are paused</span>
            <button
              type="button"
              onClick={() => reload()}
              className="btn btn-outline text-xs !py-1 !px-2.5 flex items-center gap-1 font-bold"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh Now</span>
            </button>
          </div>
        )}

        {/* Scheduled / Upcoming Match Preview */}
        {(match.status === 'scheduled' || match.status === 'pending') && (
          <section className="card p-5 text-center space-y-3">
            <div className="flex items-center justify-around gap-3">
              {[match.homeTeam, match.awayTeam].map((t) => (
                <div key={t.id} className="flex flex-1 flex-col items-center gap-1.5 min-w-0">
                  <TeamLogo team={t} size={48} />
                  <span className="font-bold text-slate-900 text-sm truncate max-w-full">{t.name}</span>
                </div>
              ))}
            </div>
            {match.toss?.winner && (
              <p className="text-xs text-slate-600">
                {tossTeam.name} won the toss and elected to {match.toss.decision} first.
              </p>
            )}
            <p className="text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl py-2 px-3">
              Match has not started yet. Live score will appear automatically when play begins.
            </p>
          </section>
        )}

        {/* Live Score Stadium Card */}
        {st && match.status === 'live' && (
          <section className="overflow-hidden rounded-2xl bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white shadow-lg border border-navy-700/60">
            <div className="flex items-center justify-between bg-navy-950/80 px-4 py-2 text-xs border-b border-white/10">
              <span className="text-slate-300">Innings {inn.number} · {bowling.name} bowling</span>
              <span className="badge bg-red-600 text-white font-bold">
                <span className="mr-1 h-1.5 w-1.5 animate-pulse rounded-full bg-white" />LIVE
              </span>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {match.currentInnings === 2 && inn1?.state && (
                <div className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-1.5 text-xs text-slate-300 border border-white/10">
                  <span>1st Innings: <strong className="text-white">{teamOf(view, inn1.battingTeam).name}</strong></span>
                  <span className="font-mono font-bold text-white">{inn1.state.runs}/{inn1.state.wickets} ({inn1.state.overs} ov)</span>
                </div>
              )}

              <div className="flex items-end justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <TeamLogo team={batting} size={28} />
                    <h2 className="text-lg font-bold text-white">{batting.name}</h2>
                  </div>
                  <p className="mt-1 text-4xl sm:text-5xl font-black text-white tracking-tight">
                    {st.runs}/{st.wickets}
                    <span className="text-base sm:text-lg font-normal text-slate-300 ml-2">
                      ({st.overs} ov)
                    </span>
                  </p>
                </div>

                <div className="text-right text-xs sm:text-sm text-slate-300">
                  <p className="text-sm sm:text-base font-bold text-white">
                    {st.completed ? 'Innings Complete' : `Over ${Math.min(st.currentOver + 1, st.maxOvers)} of ${st.maxOvers}`}
                  </p>
                  <p>Run rate: <span className="font-semibold text-white">{st.runRate.toFixed(2)}</span></p>
                  <p>{st.ballsRemaining} balls left</p>
                </div>
              </div>

              {match.currentInnings === 1 && st.completed && (
                <div className="rounded-xl bg-pitch-500/20 p-3 text-xs sm:text-sm border border-pitch-400/30 text-center font-bold text-pitch-200">
                  Innings Break · {bowling.name} need {st.runs + 1} runs to win
                </div>
              )}

              {/* Target calculation if Innings 2 */}
              {st.target != null && (
                <div className="rounded-xl bg-white/10 p-3 text-xs sm:text-sm border border-white/10 flex items-center justify-between flex-wrap gap-2">
                  <span>Target: <strong className="text-white">{st.target} runs</strong></span>
                  <span className="font-bold text-pitch-300">
                    Need {st.runsRequired} runs in {st.ballsRemaining} balls
                  </span>
                  {rrr && <span className="text-slate-300">RRR: <strong className="text-white">{rrr}</strong></span>}
                </div>
              )}

              {/* Batters at Crease */}
              {atCrease.length > 0 && <BatTable dark state={{ ...st, battingCard: atCrease }} />}
              {/* Active Bowler */}
              {activeBowlerCard.length > 0 && <BowlTable dark state={{ ...st, bowlingCard: activeBowlerCard }} />}
              {/* Extras & Over by over */}
              <ExtrasLine dark state={st} />
              <OverByOver dark state={st} />
            </div>
          </section>
        )}

        {/* If match is completed or abandoned, show Responsive Result Banner */}
        {isFinished && (
          <section className="card p-4 sm:p-5 text-center bg-gradient-to-br from-navy-950 via-slate-900 to-emerald-950 text-white rounded-2xl shadow-md border border-amber-400/25">
            <Trophy className="mx-auto h-10 w-10 sm:h-12 sm:w-12 text-amber-400" />
            <h2 className="text-lg sm:text-2xl font-black mt-2 text-white leading-tight break-words">
              {match.result?.summary || (match.status === 'abandoned' ? 'Match Abandoned' : 'Match Completed')}
            </h2>
            {match.playerOfMatch && (
              <p className="mt-2 text-xs sm:text-sm text-amber-300 font-bold flex flex-wrap items-center justify-center gap-1.5">
                <Crown className="h-4 w-4 shrink-0" />
                <span>Player of the Match: {match.playerOfMatch.name}</span>
                {match.playerOfMatch.summary ? <span className="text-slate-300 font-medium">({match.playerOfMatch.summary})</span> : null}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 mt-4 text-left">
              {[match.homeTeam, match.awayTeam].map((t) => {
                const teamInn = view.innings.find((i) => i.battingTeam === t.id);
                const isWin = match.status !== 'abandoned' && match.result?.winner === t.id;
                return (
                  <div
                    key={t.id}
                    className={`rounded-xl border p-3 flex items-center justify-between gap-2.5 sm:flex-col sm:items-stretch sm:text-center ${
                      isWin ? 'border-emerald-400/80 bg-emerald-950/40' : 'border-white/10 bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2 sm:justify-center min-w-0">
                      <TeamLogo team={t} size={30} className="rounded-lg shrink-0" />
                      <p className="text-xs sm:text-sm text-slate-100 font-bold truncate">{t.name}</p>
                    </div>
                    <div className="shrink-0 text-right sm:text-center">
                      <p className="text-lg sm:text-xl font-black tabular-nums">
                        {teamInn ? `${teamInn.state.runs}/${teamInn.state.wickets}` : '-'}
                      </p>
                      <p className="text-[11px] text-slate-300">{teamInn ? `(${teamInn.state.overs} ov)` : 'Yet to bat'}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Over Chart */}
        <OverBarChart view={view} />

        {/* WhatsApp Share Button */}
        <WhatsAppShareButton view={view} label={isFinished ? 'Share Final Scorecard on WhatsApp' : 'Share Live Score on WhatsApp'} />

        {/* Live Fan Chat & Reactions */}
        <LiveMatchChat matchId={id} isLive={match.status === 'live'} />

        {/* Full Scorecard Tabs */}
        <section className="card p-4 space-y-3">
          <h3 className="font-bold text-slate-900 text-sm">Full Scorecard & Commentary</h3>
          <ScorecardTabs view={view} />
        </section>

        <AdBanner features={features} />

        {/* Footer */}
        <footer className="text-center pt-4 text-xs text-slate-500 space-y-1">
          <p>Cricket Score App · Match Scorecard View</p>
          {match.status === 'live' && (
            <p className="text-[11px] text-slate-400">Live score auto-refreshes every 3 seconds</p>
          )}
        </footer>
      </main>
    </div>
  );
}
