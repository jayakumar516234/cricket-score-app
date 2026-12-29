import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Trophy, MapPin, Swords, RefreshCw, Share2 } from 'lucide-react';
import { useFetch } from '../useFetch.js';
import { ErrorBox, SkeletonTournamentDetail } from '../components/ui.jsx';
import { AdBanner } from '../components/AdBanner.jsx';
import { PointsTableCard } from '../components/PointsTableCard.jsx';
import { formatTournamentLabel } from '../utils/tournamentRounds.js';

export default function PublicTournamentView() {
  const { code } = useParams();
  const [poll, setPoll] = useState(5000);
  const [roundFilter, setRoundFilter] = useState('all');

  const { data, loading, error, reload } = useFetch(
    code ? `/tournaments/public/${encodeURIComponent(code)}` : null,
    { poll }
  );
  const { data: featData } = useFetch('/config/features/public', { poll: 30000 });

  useEffect(() => {
    if (!data?.tournament) return;
    const hasLive = (data.liveMatches?.length || 0) > 0 || data.tournament.status === 'live';
    setPoll(hasLive ? 5000 : 0);
  }, [data?.tournament?.status, data?.liveMatches?.length]);

  if (loading && !data) return <SkeletonTournamentDetail />;
  if (error && !data) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full space-y-3 text-center">
          <ErrorBox message={error} onRetry={reload} />
        </div>
      </div>
    );
  }
  if (!data?.tournament) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full space-y-3 text-center">
          <ErrorBox message="Tournament not found" onRetry={reload} />
        </div>
      </div>
    );
  }

  const { tournament, matches = [], liveMatches = [], standings = [] } = data;
  const winningTeam = tournament.winningTeam;

  const handleShareWhatsApp = () => {
    const publicUrl = `${window.location.origin}/tournament/${tournament.code || tournament.id}`;
    const text =
      `🏆 *${tournament.name}*\n` +
      (tournament.venue ? `📍 Venue: ${tournament.venue}\n` : '') +
      `🔢 Code: *${tournament.code}*\n` +
      `🏏 ${tournament.teamCount || 0} Teams · ${tournament.defaultOvers || 8} Overs\n\n` +
      `📲 *Live Scores & Fixtures:* ${publicUrl}`;
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 pb-12">
      <header className="sticky top-0 z-40 bg-navy-950 text-white shadow-md border-b border-navy-800">
        <div className="max-w-3xl mx-auto px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {tournament.status === 'live' && (
              <span className="flex h-2.5 w-2.5 rounded-full bg-red-500 animate-ping shrink-0" />
            )}
            <span className={`text-xs font-black uppercase tracking-wider truncate ${tournament.status === 'live' ? 'text-red-400' : 'text-emerald-400'}`}>
              {tournament.status === 'live' ? 'TOURNAMENT LIVE SCORES' : tournament.status === 'completed' ? 'TOURNAMENT COMPLETED' : 'TOURNAMENT CENTER'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => reload()}
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 hover:bg-white/20 px-2.5 py-1 text-[11px] font-bold text-slate-200 transition"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto p-3 sm:p-4 space-y-4">
        {/* Broadcast Stadium Hero Banner */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-950 via-navy-900 to-slate-900 shadow-lg border border-navy-800 text-white">
          <div className={`pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full blur-2xl ${
            tournament.status === 'live' ? 'bg-emerald-500/20' : 'bg-amber-400/20'
          }`} />
          <div className="relative p-4 sm:p-5 space-y-3">
            <div className="flex items-start justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-md border ${
                  tournament.status === 'live'
                    ? 'bg-gradient-to-br from-emerald-500 to-teal-600 border-emerald-300/40 text-white'
                    : 'bg-gradient-to-br from-amber-400 to-orange-500 border-amber-300/40 text-slate-950'
                }`}>
                  <Trophy className="h-6 w-6" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-lg sm:text-xl font-black leading-tight text-white">{tournament.name}</h1>
                    <span className={`inline-flex items-center gap-1 text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border ${
                      tournament.status === 'live'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                        : 'bg-white/15 text-amber-200 border-white/25'
                    }`}>
                      {tournament.status === 'live' && <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-ping" />}
                      {tournament.status === 'live' ? 'LIVE' : tournament.status}
                    </span>
                  </div>
                  {tournament.venue && (
                    <p className="flex items-center gap-1 text-xs text-slate-300 mt-0.5">
                      <MapPin className="h-3 w-3 text-emerald-400" />
                      {tournament.venue}
                    </p>
                  )}
                  <p className="text-xs text-slate-300 mt-0.5">
                    {formatTournamentLabel(tournament.format)} · {tournament.teamCount || 0} Teams · {tournament.defaultOvers || 8} Overs · Code: <span className="font-mono font-black text-amber-300">{tournament.code}</span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleShareWhatsApp}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 px-3 py-1.5 text-xs font-bold text-emerald-200 transition"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share</span>
              </button>
            </div>
          </div>
        </section>

        {/* Winner Banner if Completed */}
        {tournament.status === 'completed' && winningTeam && (
          <section className="rounded-2xl border-2 border-amber-400 bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 p-4 shadow-sm flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white text-xl shadow">
              🏆
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-widest text-amber-700 block">
                Tournament Champion
              </span>
              <h2 className="text-lg font-black text-slate-900">{winningTeam.name}</h2>
            </div>
          </section>
        )}

        {/* IPL-Style Points Table (for Points Table / League format tournaments) */}
        {tournament.format === 'league' && (
          <PointsTableCard
            standings={standings}
            pointsConfig={tournament.pointsConfig}
            isOrganizer={false}
          />
        )}

        {/* Live Matches Highlight */}
        {liveMatches.length > 0 && (
          <section className="space-y-2.5">
            <h2 className="text-xs sm:text-sm font-black uppercase tracking-wide text-slate-800 flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-red-600 animate-ping" />
              Live Matches ({liveMatches.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {liveMatches.map((m) => (
                <Link
                  key={m.id}
                  to={`/live/${m.id}`}
                  className="block rounded-2xl border-2 border-emerald-400 bg-gradient-to-br from-emerald-900 via-green-800 to-teal-900 text-white p-4 shadow-md hover:shadow-lg transition"
                >
                  <div className="flex items-center justify-between text-xs mb-2.5">
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 font-bold">
                      {m.ground || 'Ground 1'} · {m.round}
                    </span>
                    <span className="font-bold text-emerald-300">LIVE · Tap for Score</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-center">
                    {[m.homeTeam, m.awayTeam].map((team) => {
                      const sc = m.scores?.find((s) => s.team === team.id);
                      return (
                        <div key={team.id} className="rounded-xl bg-white/10 border border-white/20 p-2.5">
                          <span className="font-bold text-xs block truncate">{team.name}</span>
                          <span className="text-lg font-black block mt-0.5">
                            {sc ? `${sc.runs}/${sc.wickets}` : '-'}
                          </span>
                          <span className="text-[10px] text-white/70">{sc ? `(${sc.overs} ov)` : 'Yet to bat'}</span>
                        </div>
                      );
                    })}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* All Tournament Matches */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs sm:text-sm font-black uppercase tracking-wide text-slate-700">
              Matches &amp; Scorecards ({matches.length})
            </h2>
            {(() => {
              const rounds = Array.from(new Set(matches.map((m) => m.round || 'Round 1')));
              if (rounds.length <= 1) return null;
              return (
                <div className="flex items-center gap-1.5 overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setRoundFilter('all')}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-black border transition ${
                      roundFilter === 'all' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
                    }`}
                  >
                    All
                  </button>
                  {rounds.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRoundFilter(r)}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold border transition ${
                        roundFilter === r ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-200'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              );
            })()}
          </div>

          {matches.length === 0 ? (
            <div className="card p-8 text-center text-slate-500">
              <Swords className="mx-auto mb-2 h-9 w-9 text-slate-300" />
              <p className="font-bold text-slate-700 text-sm">No matches scheduled yet</p>
              <p className="text-xs text-slate-400 mt-1">Match scores will appear here once fixtures begin.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {matches
                .filter((m) => roundFilter === 'all' || (m.round || 'Round 1') === roundFilter)
                .map((m, idx) => (
                <div
                  key={m.id}
                  className={`rounded-2xl border bg-white p-4 shadow-xs flex flex-col justify-between gap-3 ${
                    m.status === 'live' ? 'border-2 border-red-400' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] mb-2.5 gap-1">
                      <span className="font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                        Match #{idx + 1} · {m.round || 'Round 1'}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          m.status === 'live'
                            ? 'bg-red-100 text-red-700'
                            : m.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {m.status === 'live' ? 'LIVE' : m.status === 'completed' ? 'Completed' : `${m.overs} Overs`}
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {[m.homeTeam, m.awayTeam].map((team) => {
                        const sc = m.scores?.find((s) => s.team === team.id);
                        return (
                          <div key={team.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-2.5 py-1.5 border border-slate-100">
                            <span className="font-bold text-slate-900 text-xs sm:text-sm truncate">{team.name}</span>
                            <span className="font-mono font-black text-xs sm:text-sm text-slate-900 shrink-0">
                              {sc ? `${sc.runs}/${sc.wickets} (${sc.overs})` : '–'}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {m.resultSummary && (
                      <div className="mt-2 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 rounded-xl">
                        🏆 {m.resultSummary}
                      </div>
                    )}
                  </div>

                  <Link
                    to={`/live/${m.id}`}
                    className={`w-full text-center rounded-xl font-bold text-xs py-2 transition ${
                      m.status === 'live'
                        ? 'bg-red-600 hover:bg-red-700 text-white'
                        : 'bg-slate-900 hover:bg-slate-800 text-white'
                    }`}
                  >
                    {m.status === 'live' ? 'Watch Live Score' : m.status === 'completed' ? 'View Scorecard' : 'View Match Info'}
                  </Link>
                </div>
              ))}
            </div>
          )}
        </section>

        <AdBanner features={featData?.features} />

        <footer className="text-center pt-4 text-xs text-slate-400">
          Cricket Score App · Public Tournament Score View
        </footer>
      </main>
    </div>
  );
}
