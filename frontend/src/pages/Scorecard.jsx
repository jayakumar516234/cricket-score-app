import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Crown, Printer, Download, Image as ImageIcon, Loader2, QrCode, Sparkles, FileText, Trophy } from 'lucide-react';
import { useFetch } from '../useFetch.js';
import { ErrorBox, Spinner, SkeletonScorecard, StatusBadge } from '../components/ui.jsx';
import { ScorecardTabs, teamOf } from '../components/ScoreParts.jsx';
import { WhatsAppShareButton } from '../components/WhatsAppShare.jsx';
import { OverBarChart } from '../components/OverBarChart.jsx';
import { PrintScorecardSheet } from '../components/PrintScorecardSheet.jsx';
import { downloadScorecardImage } from '../utils/scorecardImage.js';
import { downloadScorecardPDF } from '../utils/scorecardPDF.js';
import { downloadMatchPoster } from '../utils/matchPoster.js';
import { QRCodeModal } from '../components/QRCodeModal.jsx';

export default function Scorecard() {
  const { id } = useParams();
  const { data: view, error, loading, reload } = useFetch(`/matches/${id}`);
  const [downloading, setDownloading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [posterLoading, setPosterLoading] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  if (loading && !view) return <SkeletonScorecard />;
  if (error && !view) return <ErrorBox message={error} onRetry={reload} />;
  const { match } = view;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = async () => {
    setPdfLoading(true);
    try {
      await downloadScorecardPDF(view);
    } catch (err) {
      console.error('PDF export failed:', err);
    } finally {
      setTimeout(() => setPdfLoading(false), 800);
    }
  };

  const handleDownloadImage = () => {
    setDownloading(true);
    try {
      downloadScorecardImage(view);
    } finally {
      setTimeout(() => setDownloading(false), 800);
    }
  };

  const handleDownloadPoster = () => {
    setPosterLoading(true);
    try {
      downloadMatchPoster(view);
    } finally {
      setTimeout(() => setPosterLoading(false), 800);
    }
  };

  return (
    <>
      {/* Web Interactive View (Hidden when printing) */}
      <div className="space-y-4 print:hidden">
        <div className="flex items-center gap-2">
          <Link to={`/matches/${id}`} className="btn btn-ghost !p-2" aria-label="Back to match">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <h1 className="flex-1 text-lg font-bold text-slate-900 truncate">{match.name}</h1>
          <StatusBadge status={match.status} />
        </div>

        <section className="card grid grid-cols-2 gap-3 p-4 text-center">
          {[match.homeTeam, match.awayTeam].map((t) => {
            const inn = view.innings.find((i) => i.battingTeam === t.id);
            return (
              <div key={t.id}>
                <p className="text-sm font-semibold text-slate-700">{t.name}</p>
                <p className="text-2xl font-extrabold text-slate-900">
                  {inn ? `${inn.state.runs}/${inn.state.wickets}` : '-'}
                </p>
                <p className="text-xs text-slate-500">{inn ? `(${inn.state.overs} ov)` : 'Yet to bat'}</p>
              </div>
            );
          })}
          {match.result && (
            <p className="col-span-2 text-sm font-semibold text-pitch-700">{match.result.summary}</p>
          )}
          {match.status === 'abandoned' && !match.result?.summary && (
            <p className="col-span-2 text-xs sm:text-sm font-bold text-slate-700 bg-slate-100 py-2 px-3 rounded-xl border border-slate-200">
              ⚠️ Match Abandoned · Official scores saved
            </p>
          )}
          {match.playerOfMatch && (
            <p className="col-span-2 flex items-center justify-center gap-1.5 text-sm text-slate-600">
              <Crown className="h-4 w-4 text-amber-500" aria-hidden /> Player of the Match:{' '}
              <span className="font-semibold">{match.playerOfMatch.name}</span>
              {match.playerOfMatch.summary ? ` (${match.playerOfMatch.summary})` : ''}
            </p>
          )}
        </section>

        {/* Action Buttons: Only show Scorecard & PDF Downloads when match is Completed or Abandoned */}
        {match.status === 'completed' || match.status === 'abandoned' ? (
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            {/* 1. Official PDF */}
            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={pdfLoading}
              className="btn btn-outline flex items-center justify-center gap-1.5 border-rose-300 bg-gradient-to-r from-rose-50 to-rose-100/50 text-rose-900 hover:from-rose-100 hover:to-rose-200/50 shadow-2xs font-extrabold text-xs !py-2.5 rounded-xl transition-all"
              title="Download Official A4 PDF Scoresheet"
            >
              {pdfLoading ? <Loader2 className="h-4 w-4 animate-spin text-rose-600" /> : <FileText className="h-4 w-4 text-rose-600" />}
              <span>Official PDF</span>
            </button>

            {/* 2. WhatsApp Share */}
            <WhatsAppShareButton view={view} label="Share Score" />

            {/* 3. Scorecard Image */}
            <button
              type="button"
              onClick={handleDownloadImage}
              disabled={downloading}
              className="btn btn-outline flex items-center justify-center gap-1.5 border-emerald-300 bg-gradient-to-r from-emerald-50 to-emerald-100/50 text-emerald-900 hover:from-emerald-100 hover:to-emerald-200/50 shadow-2xs font-extrabold text-xs !py-2.5 rounded-xl transition-all"
              title="Download High-Resolution PNG Scoreboard"
            >
              {downloading ? <Loader2 className="h-4 w-4 animate-spin text-emerald-600" /> : <ImageIcon className="h-4 w-4 text-emerald-600" />}
              <span>Score Image</span>
            </button>

            {/* 4. Winner Poster (if completed) or Fan QR (if not) */}
            {match.status === 'completed' ? (
              <button
                type="button"
                onClick={handleDownloadPoster}
                disabled={posterLoading}
                className="btn btn-outline anim-shimmer flex items-center justify-center gap-1.5 border-amber-400 bg-gradient-to-r from-amber-500/15 via-yellow-500/15 to-amber-500/20 text-amber-950 hover:bg-amber-100 shadow-2xs font-black text-xs !py-2.5 rounded-xl transition-all"
                title="Download HD Match Winner Poster for WhatsApp Status"
              >
                {posterLoading ? <Loader2 className="h-4 w-4 animate-spin text-amber-600" /> : <Trophy className="h-4 w-4 text-amber-600 anim-trophy-float" />}
                <span>Winner Poster</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="btn btn-outline flex items-center justify-center gap-1.5 border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100 shadow-2xs font-bold text-xs !py-2.5 rounded-xl"
              >
                <QrCode className="h-4 w-4 text-slate-600" />
                <span>Fan QR Code</span>
              </button>
            )}

            {/* 5. Print Sheet */}
            <button
              type="button"
              onClick={handlePrint}
              className="btn btn-outline flex items-center justify-center gap-1.5 border-slate-300 text-slate-800 hover:bg-slate-50 shadow-2xs font-bold text-xs !py-2.5 rounded-xl"
            >
              <Printer className="h-4 w-4 text-slate-600" />
              <span>Print Sheet</span>
            </button>
          </div>
        ) : (
          /* When match is still LIVE or SCHEDULED: Guide user to live scoring and fan QR */
          <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 p-3 rounded-2xl bg-gradient-to-r from-red-50/80 via-white to-red-50/50 border border-red-200 shadow-2xs">
            <div className="flex items-center gap-2 text-center sm:text-left">
              <span className="h-3 w-3 rounded-full bg-red-600 animate-pulse shrink-0" />
              <div>
                <span className="text-xs sm:text-sm font-black text-red-950 block">
                  {match.status === 'live' ? 'Match is LIVE in progress' : 'Match is Scheduled'}
                </span>
                <span className="text-[10px] text-slate-500">
                  Official PDF & Scorecard downloads unlock once the match is completed or abandoned.
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                className="btn btn-outline text-xs !py-1.5 !px-3 font-bold border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                <QrCode className="h-3.5 w-3.5" /> Fan QR
              </button>
              <Link
                to={`/matches/${id}`}
                className="btn btn-green text-xs !py-1.5 !px-3.5 font-black bg-red-600 hover:bg-red-700 text-white shadow-2xs inline-flex items-center gap-1.5"
              >
                Go to Match →
              </Link>
            </div>
          </div>
        )}

        {/* QR Code Modal */}
        <QRCodeModal open={qrOpen} onClose={() => setQrOpen(false)} match={match} matchId={id} />

        {/* Over-by-Over Bar Chart & Worm Chart */}
        <OverBarChart view={view} />

        {/* Detailed Scorecard Tabs (Batting, Bowling, Extras, Commentary) */}
        <ScorecardTabs view={view} />
      </div>

      {/* Official Print Layout (Only rendered during window.print) */}
      <PrintScorecardSheet view={view} />
    </>
  );
}
