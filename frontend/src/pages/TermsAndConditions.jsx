import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  Users,
  ShieldCheck,
  AlertTriangle,
  Scale,
  MessageCircle,
  CreditCard,
  Trophy,
} from 'lucide-react';

/**
 * Public Terms & Conditions page (/terms).
 * Covers platform rules, 3 tournament formats, credit packs, monthly plans, and Refund & Cancellation Policy.
 */
export default function TermsAndConditions() {
  const updated = 'December 29, 2026';
  const effectiveDate = 'December 29, 2026';

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Bar */}
      <div className="sticky top-0 z-10 bg-white border-b border-slate-200 px-4 py-3">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-emerald-700 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" /> Back to Home
          </Link>
          <span className="text-xs font-bold text-slate-400">Updated {updated}</span>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-3xl mx-auto px-4 py-8">
        {/* Header Card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 mb-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-2xl bg-slate-900 flex items-center justify-center shrink-0">
              <FileText className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Terms &amp; Conditions
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Cricket Score App &bull; Effective Date: {effectiveDate}
              </p>
            </div>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            By accessing or using <strong>Cricket Score App</strong>, you agree to be bound by these Terms
            &amp; Conditions, including our{' '}
            <Link to="/privacy" className="text-emerald-700 font-semibold underline">
              Privacy Policy
            </Link>{' '}
            and our Subscriptions, Payments &amp; Refund Policy below.
          </p>
        </div>

        {/* Highlights Box */}
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 mb-6">
          <h2 className="text-sm font-black text-amber-900 mb-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" /> Key Highlights
          </h2>
          <ul className="text-xs text-amber-900 space-y-1.5 leading-relaxed">
            <li>&#9679; Built for local clubs, turf games, academies, and cricket tournament organizers.</li>
            <li>&#9679; Free monthly matches and career player stats included; optional Match Packs, Tournament Packs, and Monthly Plans available.</li>
            <li>&#9679; Digital match credits and activated plans are non-refundable except duplicate/uncredited payments reported within 48 hours.</li>
            <li>&#9679; Live spectator links, Scorer PINs, and offline sync must be used responsibly without match tampering or betting misuse.</li>
          </ul>
        </div>

        {/* Terms Sections */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100">
          <Section icon={FileText} title="1. Platform Purpose &amp; Eligibility">
            <p>
              <strong>Cricket Score App</strong> provides digital ball-by-ball cricket scoring, team squad
              management, career statistics, public spectator scorecards, and tournament operations for
              community clubs, turf venues, schools, and organizers.
            </p>
            <p>
              You must be at least 13 years old (or supervised by a parent, coach, or team manager) and
              legally capable of agreeing to these terms to create an account or authorize a paid upgrade.
            </p>
          </Section>

          <Section icon={Users} title="2. Accounts, Roles &amp; Password Recovery">
            <p>
              To protect team scorecards and tournament fairness, keep your login credentials confidential.
              You are responsible for all scoring and administrative activity performed under your account.
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Optional Phone &amp; WhatsApp Recovery:</strong> Adding a 10-digit WhatsApp number is
                optional. When linked, forgotten passwords can be recovered via single-use, 15-minute expiry
                reset links delivered over WhatsApp.
              </li>
              <li>
                <strong>Account Roles:</strong> Team Accounts (manage own squad, matches, and tournaments),
                Admin Accounts (manage assigned clubs/events), Ground Scorers (authorized via temporary
                tournament Scorer PINs), Viewers (read-only access), and Super Admin (platform configuration
                and moderation).
              </li>
            </ul>
          </Section>

          <Section icon={ShieldCheck} title="3. Scoring, Playing 11 &amp; Offline Fair Use">
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Squad &amp; Playing 11 Modes:</strong> Teams may enforce strict Playing 11 selection
                or open squad scoring per match configuration. Career player statistics are provided free of
                charge across eligible recorded matches.
              </li>
              <li>
                <strong>Offline Scoring Sync:</strong> When offline scoring is used, match events are cached
                locally in your browser (IndexedDB) until synchronized online. Clearing browser data or
                uninstalling before syncing may result in permanent local data loss.
              </li>
              <li>
                <strong>Match Deletion Limits:</strong> Live match deletion (when enabled) is restricted to
                early stages (within 25% of overs or up to 5 overs in the first innings) to prevent result
                manipulation.
              </li>
              <li>
                <strong>Prohibited Content &amp; Conduct:</strong> Live Match Fan Chat, team names, logos, and
                player names must not contain abusive language, impersonation, spam, illegal gambling, or
                match-fixing activity.
              </li>
            </ul>
          </Section>

          <Section icon={Trophy} title="4. Tournaments, Formats &amp; Scorer PINs">
            <p>Cricket Score App supports three tournament formats subject to organizer configuration:</p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Knockout:</strong> Elimination rounds with bracket progression, configurable byes, and
                direct finalists.
              </li>
              <li>
                <strong>Points Table / League:</strong> Round-robin or group matches with automated wins,
                losses, ties, points, and IPL-style Net Run Rate (NRR) standings.
              </li>
              <li>
                <strong>Open / Flexible:</strong> Custom fixture scheduling between participating teams.
              </li>
            </ul>
            <p>
              Organizers may configure fixed or open team caps, Team Code invitations with spot
              confirmation, 15-player custom tournament teams, multi-ground Scorer PINs, and Champion
              declarations. Organizers are solely responsible for verifying participating rosters, safeguarding
              Scorer PINs, and settling physical on-ground disputes.
            </p>
          </Section>

          <Section icon={CreditCard} title="5. Subscriptions, Match Credits &amp; Sponsored Ads">
            <p>The platform combines free base access with optional paid upgrades and sponsored ads:</p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Monthly Free Quota:</strong> Active teams receive a free monthly normal-match
                allowance (such as 5 free matches per month), which resets on the <strong>1st of every
                calendar month</strong> with no carryover of unused free matches. Eligible first-time
                accounts may also receive optional welcome free matches or trial tournament access when enabled.
              </li>
              <li>
                <strong>Pay-Per-Match &amp; Tournament Packs:</strong> One-time credit packs (for example,
                1, 10, or 22 Match Credits, or 1 or 12 Tournament Credits) remain valid on your account
                without monthly expiry until consumed.
              </li>
              <li>
                <strong>Monthly Subscriptions:</strong> Optional monthly plans — such as <strong>Ad-Free</strong>{' '}
                and <strong>Monthly Unlimited</strong> — remain active on a date-to-date monthly cycle (for
                example, from the 4th of the current month until the 4th of the next month) subject to
                published fair-use caps.
              </li>
              <li>
                <strong>Sponsored Banner Ads:</strong> Non-intrusive sponsor banners may be shown across the
                free experience. An active Ad-Free or Monthly Unlimited subscription hides these banners.
              </li>
            </ul>
            <p>
              Current pricing, offers, and quota limits are displayed clearly inside the Subscription page
              before confirmation and may be revised prospectively for future purchases.
            </p>
          </Section>

          <Section icon={CreditCard} title="6. Payment Terms, Cancellation &amp; Refund Policy">
            <p>
              Optional paid upgrades are processed securely via authorized Indian payment gateways
              (supporting UPI, debit/credit cards, and net banking) or direct platform administrator
              assignment.
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Plan Cancellation:</strong> Monthly plans do not auto-lock you into long-term
                contracts. If you choose not to renew, your plan simply expires at the end of its active
                monthly cycle while remaining active until that date.
              </li>
              <li>
                <strong>Non-Refundable Digital Credits:</strong> Because Match Credits, Tournament Credits,
                and Monthly Plans are digital utilities provisioned immediately upon confirmation, payments are{' '}
                <strong>strictly non-refundable once credits are consumed or a plan is activated</strong>.
              </li>
              <li>
                <strong>Failed, Duplicate, or Uncredited Payments:</strong> If funds are debited from your
                bank or UPI account without credit/plan activation, or if a duplicate payment occurs for the
                same order, contact WhatsApp Support (<code>+91 9363639612</code>) within{' '}
                <strong>48 hours</strong> with your Order/Transaction Reference and registered username.
                Verified uncredited or duplicate charges will be credited to your account or refunded to
                your original payment source within <strong>5&ndash;7 business days</strong>.
              </li>
            </ul>
          </Section>

          <Section icon={FileText} title="7. Intellectual Property &amp; Shared Scorecards">
            <p>
              All application source code, UI layout, tournament calculators, and branding belong to{' '}
              <strong>Cricket Score App</strong>. You retain ownership of your team names, uploaded emblems,
              and player lists, and are welcome to export PDFs, PNG scorecard posters, QR codes, and live
              links (<code>/live/:id</code>, <code>/tournament/:code</code>) for genuine cricket sharing.
            </p>
          </Section>

          <Section icon={Scale} title="8. Account Deletion &amp; Termination">
            <p>
              You may permanently delete your own account at any time inside the app via{' '}
              <strong>Settings &rarr; Delete Account</strong>. We reserve the right to suspend or terminate
              accounts involved in spam, automated scraping, unauthorized payment chargeback abuse,
              harassment, or illegal betting promotion.
            </p>
          </Section>

          <Section icon={AlertTriangle} title="9. Disclaimers &amp; Limitation of Liability">
            <p>
              The service is provided on an &ldquo;as is&rdquo; and &ldquo;as available&rdquo; basis.
              While we strive for uninterrupted live scoring and reliable backups, Cricket Score App is not
              liable for data lost from cleared local browser storage before offline sync, third-party
              WhatsApp/gateway outages, manual scorer input errors, or consequential damages arising from
              tournament or match outcomes. To the extent permitted by law, any liability for a disputed
              paid transaction shall not exceed the amount paid by you for that specific order.
            </p>
          </Section>

          <Section icon={MessageCircle} title="10. Governing Law &amp; Support Contact">
            <p>
              These Terms &amp; Conditions are governed by the laws of <strong>India</strong>, with disputes
              subject to the competent courts in Tamil Nadu, India. We may update these terms alongside new
              product capabilities, with the latest active date reflected above.
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mt-2 space-y-1 text-xs">
              <p><strong>App Name:</strong> Cricket Score App</p>
              <p>
                <strong>Support / Billing &amp; Grievance (WhatsApp):</strong>{' '}
                <a
                  href="https://wa.me/919363639612"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-emerald-700 font-bold underline"
                >
                  +91 9363639612
                </a>
              </p>
              <p><strong>Location:</strong> Kanchipuram, Tamil Nadu, India</p>
            </div>
          </Section>
        </div>

        {/* Footer Links */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-xs font-semibold text-slate-500">
          <Link to="/privacy" className="hover:text-emerald-700 underline">
            Privacy Policy
          </Link>
          <span>&bull;</span>
          <Link to="/" className="hover:text-emerald-700 underline">
            Cricket Score App Home
          </Link>
        </div>
      </div>
    </div>
  );
}

function Section({ icon: Icon, title, children }) {
  return (
    <div className="p-6 sm:p-8 space-y-3">
      <h2 className="text-base sm:text-lg font-black text-slate-900 flex items-center gap-2.5">
        <span className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4 text-slate-700" />
        </span>
        {title}
      </h2>
      <div className="text-sm text-slate-600 leading-relaxed space-y-2">{children}</div>
    </div>
  );
}
