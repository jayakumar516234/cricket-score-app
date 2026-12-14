import { useState } from 'react';
import { Crown, ChevronRight, CheckCircle2, MessageCircle } from 'lucide-react';
import { Modal } from './ui.jsx';

export function SubscriptionPlanCard({ features, user, compact = false }) {
  const [open, setOpen] = useState(false);

  if (!features?.subscriptionEnabled) return null;

  const title = features.subscriptionTitle || 'Pro & Tournament Plan';
  const price = features.subscriptionPrice || '₹99 / month';
  const description = features.subscriptionDescription || 'Ad-free experience & unlimited tournaments';
  const waText = encodeURIComponent(
    `Hello Cricket Score Admin, I want to activate "${title}" (${price}) for my team account (${user?.name || 'Team User'}${user?.username ? ` / @${user.username}` : ''}).`
  );

  return (
    <>
      <section className={`card border border-amber-300 bg-gradient-to-r from-amber-50 via-yellow-50 to-orange-50 shadow-xs ${compact ? 'p-3' : 'p-3.5 sm:p-4'}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
              <Crown className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xs sm:text-sm font-black text-slate-900">{title}</h2>
                <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[10px] font-black text-amber-900">
                  {price}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{description}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-2 text-xs font-bold text-white shadow-xs transition shrink-0"
          >
            <span>View Plan</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </section>

      <Modal open={open} onClose={() => setOpen(false)} title={title}>
        <div className="space-y-4 text-sm">
          <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 via-yellow-50 to-orange-50 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-800">Plan Amount</span>
              <span className="rounded-full bg-amber-500 px-3 py-1 text-xs font-black text-white shadow-xs">
                {price}
              </span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{description}</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-xs">
            <div className="font-bold text-slate-800">Included Benefits</div>
            <div className="flex items-center gap-2 text-slate-600">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span>Team &amp; Tournament Organizer support</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span>Full live scoring &amp; scorecard downloads</span>
            </div>
            {user?.username && (
              <div className="pt-1 border-t border-slate-200 text-[11px] text-slate-500">
                Account: <strong className="text-slate-800">{user.name}</strong> (@{user.username})
              </div>
            )}
          </div>

          <div className="flex gap-2 justify-end pt-1">
            <button type="button" onClick={() => setOpen(false)} className="btn btn-outline text-xs">
              Close
            </button>
            <a
              href={`https://wa.me/919363639612?text=${waText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-green text-xs font-bold inline-flex items-center gap-1.5"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Activate on WhatsApp</span>
            </a>
          </div>
        </div>
      </Modal>
    </>
  );
}
