import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, Lock, User, Loader2, AlertTriangle, LogIn, MessageCircle, KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../api.js';
import { ErrorBox, CricketBallIcon, Modal } from '../components/ui.jsx';
import { LanguageSelect } from '../components/LanguageSwitcher.jsx';
import { SignUpModal } from '../components/SignUpModal.jsx';

export default function Login({ defaultSignUpOpen = false }) {
  const { login } = useAuth();
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [signUpOpen, setSignUpOpen] = useState(defaultSignUpOpen);

  // Forgot Password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotId, setForgotId] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotErr, setForgotErr] = useState('');
  const [forgotRes, setForgotRes] = useState(null);

  useEffect(() => {
    setSignUpOpen(defaultSignUpOpen);
  }, [defaultSignUpOpen]);

  const closeSignUp = () => {
    setSignUpOpen(false);
    if (defaultSignUpOpen) {
      navigate('/login', { replace: true });
    }
  };

  const [sessionNotice] = useState(() => {
    try {
      const msg = sessionStorage.getItem('auth_notice');
      sessionStorage.removeItem('auth_notice');
      return msg || '';
    } catch {
      return '';
    }
  });

  const submit = async (e) => {
    e.preventDefault();
    if (!identifier.trim() || !password) return setError(t('login.errorEmpty') || 'Enter username and password');
    setBusy(true);
    setError('');
    try {
      await login(identifier.trim(), password);
    } catch (err) {
      setError(err.message || 'Login failed');
      setBusy(false);
    }
  };

  const openForgotModal = () => {
    setForgotId(identifier.trim());
    setForgotErr('');
    setForgotRes(null);
    setForgotOpen(true);
  };

  const submitForgot = async (e) => {
    e.preventDefault();
    if (!forgotId.trim()) {
      setForgotErr('Enter your username or mobile number');
      return;
    }
    setForgotBusy(true);
    setForgotErr('');
    try {
      const res = await api('/auth/forgot-password', {
        method: 'POST',
        body: { identifier: forgotId.trim() },
      });
      setForgotRes(res);
    } catch (err) {
      setForgotErr(err.message || 'Could not process request');
    } finally {
      setForgotBusy(false);
    }
  };

  const noticeMessage = sessionNotice ? (
    sessionNotice.toLowerCase().includes('another device')
      ? (t('login.sessionExpiredAnotherDevice') || sessionNotice)
      : (t('login.sessionExpired') || sessionNotice)
  ) : '';

  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-gradient-to-b from-navy-950 via-navy-900 to-navy-800 p-4 select-none">
      {/* App Branding */}
      <div className="mb-6 flex flex-col items-center text-white text-center">
        <div className="relative mb-2">
          <CricketBallIcon className="h-16 w-16 drop-shadow-md" />
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight">Cricket Score</h1>
        <p className="text-sm text-slate-300">{t('login.tagline') || 'Live scoring & match management'}</p>
      </div>

      {/* Main Login Card - Essential Content Only */}
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-6 shadow-2xl" noValidate>
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t('login.title') || 'Login'}</h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {t('login.subtitle') || 'Enter your username or mobile number to continue'}
          </p>
        </div>

        {noticeMessage && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900 shadow-xs animate-in fade-in">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="flex-1 leading-relaxed">{noticeMessage}</div>
          </div>
        )}

        <ErrorBox message={error} />

        {/* Username or Mobile */}
        <div>
          <label className="label text-xs font-bold text-slate-700" htmlFor="identifier">
            {t('login.username') || 'Username or Mobile Number'}
          </label>
          <div className="relative">
            <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden />
            <input
              id="identifier"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              className="input pl-9"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={t('login.usernamePlaceholder') || 'e.g. username or 9876543210'}
              required
            />
          </div>
        </div>

        {/* Password */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <label className="label !mb-0 text-xs font-bold text-slate-700" htmlFor="password">
              {t('login.password') || 'Password'}
            </label>
            <button
              type="button"
              onClick={openForgotModal}
              className="text-xs font-bold text-pitch-700 hover:text-pitch-800 hover:underline"
            >
              Forgot password?
            </button>
          </div>
          <div className="relative">
            <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" aria-hidden />
            <input
              id="password"
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              className="input pl-9 pr-10"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              required
            />
            <button
              type="button"
              onClick={() => setShow(!show)}
              className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
              aria-label={show ? t('login.hidePassword') : t('login.showPassword')}
            >
              {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Login Button */}
        <button
          type="submit"
          className="btn btn-primary w-full py-3 text-sm sm:text-base font-black shadow-lg shadow-pitch-600/25 flex items-center justify-center gap-2"
          disabled={busy}
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Logging in...</span>
            </>
          ) : (
            <>
              <LogIn className="h-4 w-4" />
              <span>{t('login.loginBtn') || 'Login'}</span>
            </>
          )}
        </button>

        {/* Sign Up Link */}
        <div className="pt-2 text-center border-t border-slate-100">
          <p className="text-xs sm:text-sm text-slate-600">
            Don't have an account?{' '}
            <button
              type="button"
              onClick={() => setSignUpOpen(true)}
              className="font-extrabold text-pitch-700 hover:text-pitch-800 hover:underline"
            >
              Create Account (Sign Up)
            </button>
          </p>
        </div>

        {/* Language selector (only rendered if enabled by Super Admin) */}
        <LanguageSelect className="pt-2 border-t border-slate-100 justify-center" />
      </form>

      <SignUpModal open={signUpOpen} onClose={closeSignUp} onSwitchToLogin={closeSignUp} />

      <Modal open={forgotOpen} onClose={() => setForgotOpen(false)} title="Forgot Password (WhatsApp)">
        {forgotRes ? (
          <div className="space-y-4 text-xs sm:text-sm">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-900 space-y-1">
              <div className="font-black flex items-center gap-1.5">
                <MessageCircle className="h-4 w-4 text-emerald-600" />
                <span>{forgotRes.mode === 'whatsapp_auto' ? 'Reset Link Sent!' : 'Request Link on WhatsApp'}</span>
              </div>
              <p className="text-xs leading-relaxed text-emerald-800">{forgotRes.message}</p>
            </div>

            {forgotRes.mode !== 'whatsapp_auto' && forgotRes.supportWhatsApp && (
              <a
                href={`https://api.whatsapp.com/send?phone=${forgotRes.supportWhatsApp}&text=${encodeURIComponent(
                  `Hi Admin, I forgot my Cricket Score password.\nUsername / Phone: ${forgotId.trim()}\nPlease send me a password reset link.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-green w-full justify-center py-2.5 text-sm font-black shadow-md"
              >
                <MessageCircle className="h-4 w-4" />
                <span>Get Reset Link on WhatsApp</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => setForgotOpen(false)}
              className="btn btn-outline w-full justify-center text-xs font-bold"
            >
              Back to Login
            </button>
          </div>
        ) : (
          <form onSubmit={submitForgot} className="space-y-3.5 text-xs sm:text-sm">
            <p className="text-xs text-slate-600">
              Enter your team username or mobile number. We&apos;ll open WhatsApp so you can receive a password reset link.
            </p>
            <ErrorBox message={forgotErr} />
            <div>
              <label className="label text-xs font-bold text-slate-700" htmlFor="forgot-id">
                Username or Mobile Number
              </label>
              <div className="relative">
                <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  id="forgot-id"
                  type="text"
                  autoCapitalize="none"
                  className="input pl-9"
                  value={forgotId}
                  onChange={(e) => setForgotId(e.target.value)}
                  placeholder="e.g. username or 9876543210"
                  required
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setForgotOpen(false)}
                className="btn btn-outline text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={forgotBusy}
                className="btn btn-green text-xs font-black"
              >
                {forgotBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                <span>Continue</span>
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
