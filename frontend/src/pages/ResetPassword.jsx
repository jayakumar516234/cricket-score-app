import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Lock, Eye, EyeOff, Loader2, CheckCircle2, AlertTriangle, ArrowLeft, KeyRound } from 'lucide-react';
import { api } from '../api.js';
import { CricketBallIcon, ErrorBox } from '../components/ui.jsx';

export default function ResetPassword() {
  const { token } = useParams();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [account, setAccount] = useState(null);
  const [invalidMsg, setInvalidMsg] = useState('');

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancel = false;
    setChecking(true);
    setInvalidMsg('');
    api(`/auth/reset-password/${encodeURIComponent(token || '')}`)
      .then((res) => {
        if (!cancel) setAccount(res);
      })
      .catch((err) => {
        if (!cancel) setInvalidMsg(err.message || 'This password reset link is invalid or expired.');
      })
      .finally(() => {
        if (!cancel) setChecking(false);
      });
    return () => { cancel = true; };
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (!password || password.length < 4) {
      return setError('Password must be at least 4 characters');
    }
    if (password !== confirm) {
      return setError('Passwords do not match');
    }
    setBusy(true);
    try {
      await api(`/auth/reset-password/${encodeURIComponent(token || '')}`, {
        method: 'POST',
        body: { password },
      });
      setDone(true);
    } catch (err) {
      setError(err.message || 'Could not reset password');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-gradient-to-b from-navy-950 via-navy-900 to-navy-800 p-4 select-none">
      <div className="mb-5 flex flex-col items-center text-white text-center">
        <CricketBallIcon className="h-14 w-14 mb-2 drop-shadow-md" />
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Cricket Score</h1>
        <p className="text-xs sm:text-sm text-slate-300">Reset Account Password</p>
      </div>

      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl space-y-4">
        {checking ? (
          <div className="py-8 flex flex-col items-center gap-2 text-slate-600">
            <Loader2 className="h-6 w-6 animate-spin text-pitch-600" />
            <span className="text-xs font-semibold">Verifying reset link...</span>
          </div>
        ) : invalidMsg ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-600">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">Link Expired or Invalid</h2>
              <p className="text-xs text-slate-600 mt-1">{invalidMsg}</p>
            </div>
            <Link to="/login" className="btn btn-primary w-full justify-center text-sm font-bold">
              <ArrowLeft className="h-4 w-4" /> Back to Login
            </Link>
          </div>
        ) : done ? (
          <div className="space-y-4 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">Password Updated!</h2>
              <p className="text-xs text-slate-600 mt-1">
                Your password has been changed. Log in with your new password to continue.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/login', { replace: true })}
              className="btn btn-green w-full justify-center text-sm font-black"
            >
              Go to Login
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4" noValidate>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-pitch-100 text-pitch-700">
                <KeyRound className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-black text-slate-900 leading-tight">Set New Password</h2>
                <p className="text-xs text-slate-500 truncate">
                  {account?.name}{account?.username ? ` (@${account.username})` : ''}
                </p>
              </div>
            </div>

            <ErrorBox message={error} />

            <div>
              <label className="label text-xs font-bold text-slate-700" htmlFor="new-pw">
                New Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  id="new-pw"
                  type={show ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="input pl-9 pr-10"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 4 characters"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShow((v) => !v)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
                  aria-label="Toggle password"
                >
                  {show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <div>
              <label className="label text-xs font-bold text-slate-700" htmlFor="confirm-pw">
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  id="confirm-pw"
                  type={show ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="input pl-9"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="Re-enter new password"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="btn btn-primary w-full py-3 text-sm font-black justify-center"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>Save New Password</span>
            </button>

            <div className="text-center pt-1">
              <Link to="/login" className="text-xs font-bold text-slate-500 hover:text-slate-800">
                ← Back to Login
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
