import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Shield,
  Lock,
  Eye,
  MessageCircle,
  Database,
  Globe,
  Smartphone,
  CreditCard,
} from 'lucide-react';

/**
 * Public Privacy Policy page (/privacy).
 * Kept dependency-free of auth state so both visitors and payment gateway reviewers can inspect it directly.
 */
export default function PrivacyPolicy() {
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
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
              <Shield className="w-6 h-6 text-emerald-600" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                Privacy Policy
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Cricket Score App &bull; Effective Date: {effectiveDate}
              </p>
            </div>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            Welcome to <strong>Cricket Score App</strong>. We respect your privacy and are committed to
            protecting the personal, team, match, and transaction information you share when using our cricket
            scoring, live match broadcast, tournament management, and subscription features.
          </p>
        </div>

        {/* Quick Summary Box */}
        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 mb-6">
          <h2 className="text-sm font-black text-emerald-900 mb-2 flex items-center gap-2">
            <Eye className="w-4 h-4" /> Quick Summary
          </h2>
          <ul className="text-xs text-emerald-800 space-y-1.5 leading-relaxed">
            <li>&#10003; We collect only the information required to run teams, scoring, tournaments, and accounts.</li>
            <li>&#10003; Passwords are always salted and hashed with bcrypt — never stored as plain text.</li>
            <li>&#10003; We never sell your personal data or embed cross-site third-party ad-tracking SDKs.</li>
            <li>&#10003; Optional paid plans use authorized Indian payment gateways; we never store cards, UPI PINs, or bank logins.</li>
            <li>&#10003; You can permanently delete your account anytime inside Settings or via WhatsApp Support.</li>
          </ul>
        </div>

        {/* Policy Sections */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm divide-y divide-slate-100">
          <Section icon={Database} title="1. Information We Collect">
            <p className="font-semibold text-slate-800 mt-1">A. Account &amp; Profile Information</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Team / Club Name &amp; Username:</strong> Used to identify your account, display your
                team across scorecards and tournaments, and sign you in.
              </li>
              <li>
                <strong>Password:</strong> Stored exclusively as an irreversible salted <code>bcrypt</code> hash.
              </li>
              <li>
                <strong>Phone / WhatsApp Number (Optional):</strong> You may optionally provide a 10-digit
                mobile number during registration or in Settings for account recovery, WhatsApp password
                reset links, and support communication.
              </li>
              <li>
                <strong>Account Role:</strong> Whether your account is Team, Admin, Scorer, Viewer, or Super Admin.
              </li>
            </ul>

            <p className="font-semibold text-slate-800 mt-3">B. Cricket, Match &amp; Tournament Data</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Team rosters, custom tournament 15-player squads, Playing 11 selections, player roles,
                career player statistics, and ball-by-ball scoring events.
              </li>
              <li>
                Tournament brackets and standings across Knockout, Points Table / League (including Net Run
                Rate), and Open tournament formats, along with team invite codes and ground Scorer PINs.
              </li>
              <li>
                Live Match Fan Chat messages posted publicly during active matches.
              </li>
            </ul>

            <p className="font-semibold text-slate-800 mt-3">C. Subscription, Credit &amp; Billing Metadata</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Plan or credit pack history (Monthly Free Quota, Welcome Matches, Match Credit Packs,
                Tournament Packs, Monthly Ad-Free, or Monthly Unlimited), validity dates, and remaining credits.
              </li>
              <li>
                Non-sensitive order and payment reference IDs returned by our payment partner or entered by
                an administrator for credit verification and reconciliation.
              </li>
            </ul>

            <p className="font-semibold text-slate-800 mt-3">D. Local Storage &amp; App Preferences</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Essential browser session tokens, Dashboard Help Guide state, Live Sync preferences, and
                offline IndexedDB match scoring queues (so matches scored offline synchronize cleanly once
                connectivity returns).
              </li>
              <li>
                <strong>Device Permissions We Do NOT Collect:</strong> We do not access GPS/location,
                device contacts, SMS inbox, camera, or microphone.
              </li>
            </ul>
          </Section>

          <Section icon={Globe} title="2. How We Use Your Information">
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Create, authenticate, and secure your team or organizer account.</li>
              <li>Calculate live scorecards, career player stats, tournament standings, and NRR tables.</li>
              <li>
                Generate public spectator views (<code>/live/:id</code>, <code>/tournament/:code</code>), QR
                codes, PDFs, and WhatsApp share cards when you choose to share them.
              </li>
              <li>
                Deliver requested password recovery links via WhatsApp (single-use links valid for 15 minutes).
              </li>
              <li>
                Manage monthly free match allowances, credit pack deductions, subscription validity, and
                ad-free display rules.
              </li>
              <li>Respond to customer support, technical bug reports, and billing queries.</li>
            </ul>
          </Section>

          <Section icon={CreditCard} title="3. Payment Gateway &amp; Financial Data Policy">
            <p>
              When you choose to purchase optional Match Credit Packs, Tournament Packs, or Monthly Plans
              (such as Ad-Free or Monthly Unlimited), payments are processed securely through authorized
              Indian payment gateways (supporting UPI, debit/credit cards, and net banking) or direct
              administrator credit assignment.
            </p>
            <p>
              <strong>We never collect, process, or store your card numbers, CVV, UPI PIN, or bank
              account credentials on Cricket Score App servers.</strong> Payment partners handle financial
              instruments under RBI and PCI-DSS security standards. We retain only your order ID, plan
              details, amount, status, and timestamps for credit allocation and billing support.
            </p>
          </Section>

          <Section icon={Lock} title="4. Data Storage, Security &amp; Backups">
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Password &amp; Reset Security:</strong> Passwords use <code>bcrypt</code> hashing.
                Forgot-password reset tokens are hashed with <code>SHA-256</code>, expire automatically after
                15 minutes, and cannot be reused after a single reset.
              </li>
              <li>
                <strong>Access Isolation:</strong> Only authorized team members or ground Scorer PIN holders
                can edit live matches or tournament rounds; Super Admin database backups automatically strip
                password hashes and sensitive authentication secrets.
              </li>
              <li>
                <strong>Encrypted Transport:</strong> All traffic between your browser/app and our servers is
                protected over HTTPS/TLS.
              </li>
              <li>
                <strong>Public Links Note:</strong> Live match pages, public tournament links, and shared
                WhatsApp scorecards are visible to anyone who opens the shared URL or QR code.
              </li>
            </ul>
          </Section>

          <Section icon={Smartphone} title="5. Phone Number &amp; WhatsApp Policy">
            <p>Providing a phone number during sign-up is optional and governed by strict rules:</p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>Your phone number is never displayed to regular users, opponents, or public spectators.</li>
              <li>
                It is used solely for login convenience (where enabled), support verification, and sending
                password reset links you explicitly request via WhatsApp (through Admin WhatsApp or authorized
                WhatsApp Cloud API).
              </li>
              <li>We never send unsolicited promotional blasts or share phone numbers with external marketers.</li>
            </ul>
          </Section>

          <Section icon={Eye} title="6. Sponsored Banners, Cookies &amp; Offline Sync">
            <p>
              We do <strong>not</strong> use cross-site advertising cookies, behavioral ad networks, or
              third-party analytics trackers. Essential local storage and Service Worker / IndexedDB storage
              are used strictly for login persistence, UI settings, and offline cricket scoring.
            </p>
            <p>
              Administrators may display lightweight, platform-managed sponsored banners inside designated
              sections of the app. Accounts on an active Ad-Free or Monthly Unlimited plan automatically
              have sponsored banners hidden without altering privacy protections.
            </p>
          </Section>

          <Section icon={Shield} title="7. Data Sharing &amp; Disclosure">
            <p>We do not sell, rent, or trade your personal data. Information is shared only when:</p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>You share live match links, QR codes, tournament standings, or scorecard images externally.</li>
              <li>You join or compete in a match/tournament hosted by another team or organizer.</li>
              <li>
                Necessary for trusted infrastructure providers (database hosting, authorized payment gateways,
                or WhatsApp Cloud API delivery) operating under confidentiality obligations.
              </li>
              <li>Required by applicable Indian law, regulation, or lawful government request.</li>
            </ul>
          </Section>

          <Section icon={Database} title="8. Data Retention &amp; Account Deletion">
            <p>
              We retain your account and cricket records while your account stays active. You can permanently
              delete your account directly anytime from inside the app via{' '}
              <strong>Settings &rarr; Delete Account</strong>, or contact us on WhatsApp for assistance.
            </p>
            <p>
              Note: Historical completed match scorecards or public tournament brackets involving opponent
              teams may retain anonymized match records to preserve opponent career statistics and tournament
              fixture integrity.
            </p>
          </Section>

          <Section icon={Shield} title="9. Children&apos;s Privacy">
            <p>
              Junior cricketers, school teams, and players under 13 (or the applicable age of digital consent)
              should register and manage accounts only through a parent, coach, or academy guardian. If a
              child&apos;s personal details were submitted without consent, contact us for prompt removal.
            </p>
          </Section>

          <Section icon={MessageCircle} title="10. Policy Updates &amp; Contact">
            <p>
              We may revise this Privacy Policy when new features, legal requirements, or payment
              integrations are introduced. The updated effective date at the top of this page reflects the
              latest active version.
            </p>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mt-2 space-y-1 text-xs">
              <p><strong>App Name:</strong> Cricket Score App</p>
              <p>
                <strong>Support / Grievance Contact (WhatsApp):</strong>{' '}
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
          <Link to="/terms" className="hover:text-emerald-700 underline">
            Terms &amp; Conditions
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
        <span className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4 text-emerald-600" />
        </span>
        {title}
      </h2>
      <div className="text-sm text-slate-600 leading-relaxed space-y-2">{children}</div>
    </div>
  );
}
