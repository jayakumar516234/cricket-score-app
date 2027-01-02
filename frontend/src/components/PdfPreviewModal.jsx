import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, FileText, Loader2, AlertCircle } from 'lucide-react';
import { Modal } from './ui.jsx';
import { generateScorecardPDFData, triggerPDFBlobDownload } from '../utils/scorecardPDF.js';

/**
 * Responsive A4 Scorecard PDF Preview Modal.
 * Renders every A4 page cleanly on mobile & desktop before the user clicks Download.
 */
export function PdfPreviewModal({ open, onClose, view }) {
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pdfData, setPdfData] = useState(null);

  useEffect(() => {
    if (!open || !view?.match) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    setPdfData(null);

    generateScorecardPDFData(view)
      .then((res) => {
        if (cancelled) return;
        if (!res) setError('Unable to generate PDF preview for this match.');
        else setPdfData(res);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err?.message || 'Could not generate PDF preview.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, view]);

  const handleDownload = () => {
    if (!pdfData) return;
    triggerPDFBlobDownload(pdfData.blob, pdfData.filename);
  };

  const pageCount = pdfData?.pageDataUrls?.length || 0;
  const sizeKb = pdfData?.blob?.size ? Math.max(1, Math.round(pdfData.blob.size / 1024)) : null;

  return (
    <Modal open={open} onClose={onClose} title={t('result.pdfPreviewTitle')} wide>
      <div className="space-y-3">
        {loading && (
          <div className="flex flex-col items-center justify-center py-12 gap-3 text-slate-600">
            <Loader2 className="h-8 w-8 animate-spin text-rose-600" />
            <p className="text-xs sm:text-sm font-bold">{t('result.preparingPreview')}</p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-center space-y-2">
            <AlertCircle className="h-6 w-6 text-red-600 mx-auto" />
            <p className="text-xs sm:text-sm font-semibold text-red-800">{error}</p>
          </div>
        )}

        {!loading && pdfData && (
          <>
            {/* Compact Top Info Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-100/90 border border-slate-200 px-3 py-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-4 w-4 text-rose-600 shrink-0" />
                <span className="text-xs font-bold text-slate-800 truncate">
                  {pdfData.filename}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[10.5px] font-bold text-slate-700">
                  {pageCount} {pageCount === 1 ? t('result.page') : t('result.pages')}
                </span>
                {sizeKb && (
                  <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[10.5px] font-bold text-slate-600">
                    {sizeKb} KB
                  </span>
                )}
              </div>
            </div>

            {/* Responsive Multi-Page Scroll Viewport */}
            <div className="max-h-[58vh] sm:max-h-[65vh] overflow-y-auto overscroll-contain rounded-xl bg-slate-200/80 p-2.5 sm:p-4 space-y-3 border border-slate-300/70">
              {pdfData.pageDataUrls.map((src, idx) => (
                <div
                  key={idx}
                  className="mx-auto w-full max-w-[680px] rounded-lg bg-white shadow-md border border-slate-300/80 overflow-hidden"
                >
                  <div className="flex items-center justify-between bg-slate-50 border-b border-slate-200 px-2.5 py-1 text-[10px] font-bold text-slate-500">
                    <span>{t('result.officialA4Sheet')}</span>
                    <span>{t('result.pageOf', { current: idx + 1, total: pageCount })}</span>
                  </div>
                  <img
                    src={src}
                    alt={`Scorecard PDF Page ${idx + 1}`}
                    className="w-full h-auto block select-none"
                  />
                </div>
              ))}
            </div>
          </>
        )}

        {/* Responsive Footer Actions */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-outline w-full sm:w-auto text-xs sm:text-sm font-bold"
          >
            {t('result.close')}
          </button>
          <button
            type="button"
            disabled={loading || !pdfData}
            onClick={handleDownload}
            className="btn btn-green w-full sm:w-auto text-xs sm:text-sm font-black shadow-sm"
          >
            <Download className="h-4 w-4 shrink-0" />
            <span>{t('result.downloadPdf')}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
