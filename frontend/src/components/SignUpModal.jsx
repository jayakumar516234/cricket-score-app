import { useEffect, useRef, useState } from 'react';
import { AtSign, CheckCircle2, Eye, EyeOff, Loader2, Lock, Phone, User, UserPlus } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { ErrorBox, Modal } from './ui.jsx';

const digits = (v) => (v || '').replace(/\D/g, '');
const USERNAME_PATTERN = /^[a-zA-Z0-9_.]{3,30}$/;

const EMPTY_FORM = { name: '', username: '', phone: '', password: '' };

export function SignUpModal({ open, onClose, onSwitchToLogin }) {
  const { register } = useAuth();
  const [f, setF] = useState(EMPTY_FORM);
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState('idle'); // 'idle' | 'checking' | 'available' | 'taken'
  const checkTimerRef = useRef(null);
  const lastCheckedRef = useRef('');

  useEffect(() => {
    if (!open) {
      setF(EMPTY_FORM);
      setShow(false);
      setErrors({});
      setError('');
      setBusy(false);
      setUsernameStatus('idle');
      lastCheckedRef.current = '';
      if (checkTimerRef.current) clearTimeout(checkTimerRef.current);
    }
  }, [open]);

  const checkUsernameAvailability = async (rawValue) => {
    const uname = rawValue.trim().toLowerCase();
    if (!USERNAME_PATTERN.test(uname) || !/[a-z]/.test(uname)) {
      setUsernameStatus('idle');
      return;
    }
    if (lastCheckedRef.current === uname && (usernameStatus === 'available' || usernameStatus === 'taken')) {
      return;
    }
    setUsernameStatus('checking');
    lastCheckedRef.current = uname;
    try {
      const res = await api(`/auth/check-username?username=${encodeURIComponent(uname)}`);
      if (lastCheckedRef.current !== uname) return;
      if (res?.available) {
        setUsernameStatus('available');
      } else if (res?.valid === false) {
        setUsernameStatus('idle');
      } else {
        setUsernameStatus('taken');
      }
    } catch {
      if (lastCheckedRef.current === uname) setUsernameStatus('idle');
    }
  };

  const setField = (k) => (e) => {
    const val = e.target.value;
    setF((prev) => ({ ...prev, [k]: val }));
    if (errors[k]) setErrors((prev) => ({ ...prev, [k]: '' }));
    if (error) setError('');

    if (k === 'username') {
      setUsernameStatus('idle');
      if (checkTimerRef.current) clearTimeout(checkTimerRef.current);
      checkTimerRef.current = setTimeout(() => {
        checkUsernameAvailability(val);
      }, 400);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const er = {};
    if (f.name.trim().length < 2) {
      er.name = 'Please enter your full name (at least 2 letters)';
    }

    const uname = f.username.trim().toLowerCase();
    if (!USERNAME_PATTERN.test(uname) || !/[a-z]/.test(uname)) {
      er.username = 'Username must be 3-30 characters (letters, numbers, dot or underscore)';
    } else if (usernameStatus === 'taken') {
      er.username = 'This username is already taken by another team. Please choose a different username';
    }

    let p = digits(f.phone);
    if (p.length === 12 && p.startsWith('91')) p = p.slice(2);
    if (p.length === 11 && p.startsWith('0')) p = p.slice(1);
    if (p.length > 0 && !/^[6-9]\d{9}$/.test(p)) {
      er.phone = 'Please enter a valid 10-digit mobile number (or leave blank)';
    }

    if (f.password.length < 4) {
      er.password = 'Password must be at least 4 characters';
    }

    setErrors(er);
    if (Object.keys(er).length) return;

    setBusy(true);
    setError('');
    try {
      await register(f.name.trim(), uname, p || undefined, f.password);
    } catch (err) {
      const msg = err?.message || 'Registration failed';
      setError(msg);
      if (/username/i.test(msg)) {
        setUsernameStatus('taken');
      }
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Create Account">
      <form onSubmit={submit} className="space-y-3" noValidate>
        <p className="-mt-2 text-xs text-slate-500">
          Choose a unique username for your team account. Mobile number is optional.
        </p>

        <ErrorBox message={error} />

        {/* 1. Full Name */}
        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600" htmlFor="signup-name">
            Your Name *
          </label>
          <div className="relative">
            <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden />
            <input
              id="signup-name"
              name="name"
              type="text"
              autoComplete="name"
              enterKeyHint="next"
              autoFocus
              className={`input pl-9 text-xs sm:text-sm ${errors.name ? 'input-error' : ''}`}
              value={f.name}
              onChange={setField('name')}
              placeholder="e.g. Suresh Kumar"
              required
            />
          </div>
          {errors.name && <span className="mt-1 block text-[11px] font-semibold text-red-600">{errors.name}</span>}
        </div>

        {/* 2. Unique Username */}
        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600" htmlFor="signup-username">
            Username *
          </label>
          <div className="relative">
            <AtSign className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden />
            <input
              id="signup-username"
              name="username"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="next"
              className={`input pl-9 pr-8 font-mono text-xs sm:text-sm ${errors.username || usernameStatus === 'taken' ? 'input-error' : ''}`}
              value={f.username}
              onChange={setField('username')}
              onBlur={() => checkUsernameAvailability(f.username)}
              placeholder="e.g. suresh_cricket"
              required
            />
            {usernameStatus === 'checking' && (
              <Loader2 className="absolute right-3 top-2.5 h-4 w-4 animate-spin text-slate-400" aria-hidden />
            )}
            {usernameStatus === 'available' && !errors.username && (
              <CheckCircle2 className="absolute right-3 top-2.5 h-4 w-4 text-emerald-600" aria-hidden />
            )}
          </div>
          {errors.username ? (
            <span className="mt-1 block text-[11px] font-semibold text-red-600">{errors.username}</span>
          ) : usernameStatus === 'taken' ? (
            <span className="mt-1 block text-[11px] font-semibold text-red-600">
              This username is already taken by another team
            </span>
          ) : usernameStatus === 'available' ? (
            <span className="mt-1 block text-[11px] font-semibold text-emerald-600">
              Username is available
            </span>
          ) : (
            <span className="mt-1 block text-[10.5px] text-slate-400">
              Must be unique across all teams (3-30 letters, numbers, dot or underscore)
            </span>
          )}
        </div>

        {/* 3. Mobile Number (Optional) */}
        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600" htmlFor="signup-phone">
            Mobile Number <span className="font-semibold normal-case text-slate-400">(Optional)</span>
          </label>
          <div className="relative">
            <Phone className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden />
            <input
              id="signup-phone"
              name="phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              enterKeyHint="next"
              className={`input pl-9 text-xs sm:text-sm ${errors.phone ? 'input-error' : ''}`}
              value={f.phone}
              onChange={setField('phone')}
              placeholder="Optional — e.g. 9876543210"
              maxLength={14}
            />
          </div>
          {errors.phone && <span className="mt-1 block text-[11px] font-semibold text-red-600">{errors.phone}</span>}
        </div>

        {/* 4. Password */}
        <div>
          <label className="mb-1 block text-[11px] font-bold uppercase tracking-wider text-slate-600" htmlFor="signup-password">
            Password *
          </label>
          <div className="relative">
            <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden />
            <input
              id="signup-password"
              name="new-password"
              type={show ? 'text' : 'password'}
              autoComplete="new-password"
              enterKeyHint="done"
              className={`input pl-9 pr-10 text-xs sm:text-sm ${errors.password ? 'input-error' : ''}`}
              value={f.password}
              onChange={setField('password')}
              placeholder="At least 4 characters"
              required
            />
            <button
              type="button"
              onClick={() => setShow((prev) => !prev)}
              className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600"
              aria-label={show ? 'Hide password' : 'Show password'}
            >
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <span className="mt-1 block text-[11px] font-semibold text-red-600">{errors.password}</span>}
        </div>

        <button
          type="submit"
          className="btn btn-primary mt-2 w-full py-2.5 text-sm font-black shadow-lg shadow-pitch-600/25 flex items-center justify-center gap-2"
          disabled={busy}
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Creating account...</span>
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4" />
              <span>Create Account</span>
            </>
          )}
        </button>

        <div className="border-t border-slate-100 pt-2.5 text-center">
          <p className="text-xs text-slate-600">
            Have an account?{' '}
            <button
              type="button"
              onClick={() => (onSwitchToLogin ? onSwitchToLogin() : onClose?.())}
              className="font-extrabold text-pitch-700 hover:text-pitch-800 hover:underline"
            >
              Log in
            </button>
          </p>
        </div>
      </form>
    </Modal>
  );
}
