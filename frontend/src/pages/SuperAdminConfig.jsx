import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Shield, Eye, EyeOff, Save, RotateCcw, Loader2, CheckCircle2, Info, Radio, MessageSquare, Zap, Trophy, Globe, Wifi, Users, Crown, ImagePlus, Trash2, ChevronRight, HelpCircle, Download } from 'lucide-react';
import { api } from '../api.js';
import { invalidateCache } from '../useFetch.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useMenuConfig } from '../context/MenuConfigContext.jsx';

/** Resizes & center-crops an uploaded image to standard 1200x200 (6:1) leaderboard banner size. */
function resizeBannerImage(file, targetW = 1200, targetH = 200, quality = 0.85) {
  return new Promise((resolve, reject) => {
    if (!file?.type?.startsWith('image/')) return reject(new Error('Please choose a valid image file'));
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        const targetRatio = targetW / targetH;
        const srcRatio = img.width / img.height;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;
        if (srcRatio > targetRatio) {
          sw = img.height * targetRatio;
          sx = (img.width - sw) / 2;
        } else if (srcRatio < targetRatio) {
          sh = img.width / targetRatio;
          sy = (img.height - sh) / 2;
        }
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

const MENU_LABELS = {
  home:        { label: 'Home / Dashboard', desc: 'Main dashboard overview' },
  teams:       { label: 'Teams', desc: 'Team management & squad' },
  matches:     { label: 'Matches', desc: 'Match list & live scoring' },
  tournaments: { label: 'Tournaments', desc: 'Tournament brackets & cups' },
  users:       { label: 'Users', desc: 'User management (admin)' },
  support:     { label: 'Support & Feedback', desc: 'Help & feedback form' },
  audit:       { label: 'Audit Log', desc: 'Activity audit trail (superadmin)' },
  settings:    { label: 'Settings', desc: 'Profile & account settings' },
};

const ROLE_LABELS = {
  superadmin: { label: 'Super Admin', color: 'bg-amber-100 text-amber-800 border-amber-300' },
  admin:      { label: 'Admin', color: 'bg-blue-100 text-blue-800 border-blue-300' },
  teamadmin:  { label: 'Team Admin', color: 'bg-pitch-100 text-pitch-800 border-pitch-300' },
  user:       { label: 'User', color: 'bg-slate-100 text-slate-800 border-slate-300' },
  viewer:     { label: 'Viewer', color: 'bg-purple-100 text-purple-800 border-purple-300' },
};

const DEFAULT_VISIBILITY = {
  superadmin: ['home', 'teams', 'matches', 'tournaments', 'users', 'support', 'audit', 'settings'],
  admin:      ['home', 'teams', 'matches', 'tournaments', 'users', 'support', 'settings'],
  teamadmin:  ['home', 'teams', 'matches', 'tournaments', 'support', 'settings'],
  user:       ['home', 'teams', 'matches', 'tournaments', 'support', 'settings'],
  viewer:     ['home', 'teams', 'matches', 'tournaments', 'support', 'settings'],
};

export default function SuperAdminConfig() {
  const { isSuper, updateUser, user } = useAuth();
  const { reload: reloadMenuConfig } = useMenuConfig() || {};
  const [allKeys, setAllKeys] = useState([]);
  const [visibility, setVisibility] = useState(null);
  const [features, setFeatures] = useState({
    liveMatchEnabled: true,
    liveBallSyncInterval: 1,
    liveChatEnabled: true,
    tournamentsEnabled: true,
    tournamentFormats: { knockout: true, league: true, flexible: true },
    allowUserDeleteTeams: false,
    allowUserDeleteMatches: false,
    allowUserDeleteTournaments: false,
    languageSelectionEnabled: false,
    allowUserPlayingXiSetting: true,
    helpGuideEnabled: true,
    supportWhatsApp: '9363639612',
    defaultPlayingXiMode: 'fixed',
    subscriptionEnabled: false,
    subscriptionTitle: 'Pro & Tournament Plan',
    subscriptionPrice: '₹99 / month',
    subscriptionDescription: 'Ad-free experience & unlimited tournaments',
    adBannerEnabled: false,
    adBannerImage: '',
    adBannerLink: '',
    adBannerAlt: 'Sponsored Banner',
  });
  const bannerInputRef = useRef(null);
  const [bannerBusy, setBannerBusy] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isSuper) return;
    Promise.all([
      api('/config/menu-visibility'),
      api('/config/features').catch(() => ({
        features: {
          liveMatchEnabled: true,
          liveBallSyncInterval: 1,
          liveChatEnabled: true,
          tournamentsEnabled: true,
          languageSelectionEnabled: false,
          allowUserPlayingXiSetting: true,
          defaultPlayingXiMode: 'fixed',
        },
      })),
    ])
      .then(([menuData, featData]) => {
        setVisibility(menuData.visibility);
        setAllKeys(menuData.allKeys || Object.keys(MENU_LABELS));
        if (featData?.features) {
          setFeatures(featData.features);
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [isSuper]);

  const toggle = (role, key) => {
    if (role === 'superadmin') return; // superadmin always sees everything
    setVisibility((prev) => {
      const current = prev[role] || [];
      const next = current.includes(key)
        ? current.filter((k) => k !== key)
        : [...current, key];
      return { ...prev, [role]: next };
    });
    setSaved(false);
  };

  const handleBannerPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBannerBusy(true);
    setError('');
    try {
      const dataUrl = await resizeBannerImage(file, 1200, 200, 0.85);
      setFeatures((prev) => ({ ...prev, adBannerImage: dataUrl }));
      setSaved(false);
    } catch (err) {
      setError(err.message || 'Failed to process banner image');
    } finally {
      setBannerBusy(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      await Promise.all([
        api('/config/menu-visibility', { method: 'PUT', body: { visibility } }),
        api('/config/features', { method: 'PUT', body: features }),
      ]);
      invalidateCache(['/config/features/public']);
      if (reloadMenuConfig) await reloadMenuConfig();
      if (user && !user.fixedXICustom) {
        updateUser({ fixedXI: (features.defaultPlayingXiMode || 'any') === 'fixed' });
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setVisibility(DEFAULT_VISIBILITY);
    setSaved(false);
  };

  if (!isSuper) {
    return (
      <div className="card p-6 text-center text-slate-500 text-sm">
        <Shield className="h-8 w-8 mx-auto mb-2 text-slate-300" />
        Access restricted to Super Admin only.
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  const roles = Object.keys(ROLE_LABELS);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
            <Shield className="h-4 w-4 text-amber-500" />
            Menu Visibility Control
          </h2>
          <p className="text-[10px] sm:text-xs text-slate-500 mt-0.5">
            Control which navigation menus are shown to each user role.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            disabled={backupBusy}
            onClick={async () => {
              setBackupBusy(true);
              setError('');
              try {
                const token = localStorage.getItem('token');
                const base = import.meta.env.VITE_API_URL || '';
                const res = await fetch(`${base}/api/config/backup`, {
                  headers: token ? { Authorization: `Bearer ${token}` } : {},
                });
                if (!res.ok) throw new Error('Could not download backup');
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `cricket-db-backup-${new Date().toISOString().slice(0, 10)}.json`;
                document.body.appendChild(a);
                a.click();
                a.remove();
                URL.revokeObjectURL(url);
              } catch (e) {
                setError(e.message || 'Backup download failed');
              } finally {
                setBackupBusy(false);
              }
            }}
            className="btn btn-outline text-xs !py-1.5 !px-3 text-emerald-700 border-emerald-300 hover:bg-emerald-50 font-bold"
            title="Download full JSON database snapshot"
          >
            {backupBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
            <span>DB Backup</span>
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="btn btn-outline text-xs !py-1.5 !px-3 text-slate-600"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Defaults
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="btn btn-primary text-xs !py-1.5 !px-3"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : saved ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
            {saved ? 'Saved!' : 'Save Changes'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">{error}</div>
      )}

      {/* ─── Global Live & Live Chat Master Controls ─── */}
      <div className="card p-4 space-y-3 bg-gradient-to-br from-slate-900 to-navy-950 text-white rounded-2xl border border-navy-800 shadow-md">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-emerald-400" />
            <h3 className="text-sm font-black tracking-tight text-white uppercase">
              Global Live & Chat Master Controls (Super Admin)
            </h3>
          </div>
          <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold text-amber-300">
            System Control
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          {/* Live Score Updates Master Switch + Ball Sync Interval */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex flex-col gap-3 sm:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-emerald-400" />
                  <span className="text-xs sm:text-sm font-bold text-white">Live Score Updates (Ball-by-Ball)</span>
                </div>
                <p className="text-[10px] text-slate-300 mt-0.5">
                  {features.liveMatchEnabled
                    ? 'ON: Visible in User Settings. Live score syncs only when BOTH Super Admin & User Settings are ON.'
                    : 'OFF: Hidden from User Settings. Scorers store balls locally until innings/match finishes, then upload to DB.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFeatures((prev) => ({ ...prev, liveMatchEnabled: !prev.liveMatchEnabled }));
                  setSaved(false);
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  features.liveMatchEnabled ? 'bg-emerald-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                    features.liveMatchEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2.5 border-t border-white/10">
              <div>
                <span className="text-xs font-bold text-white block">Live Update Interval (Every N Balls)</span>
                <p className="text-[10px] text-slate-300">
                  {(Number(features.liveBallSyncInterval) || 1) === 1
                    ? 'Default (1 Ball): Live DB updates on every single ball.'
                    : `Batched (${Number(features.liveBallSyncInterval)} Balls): Buffers locally and updates live DB every ${Number(features.liveBallSyncInterval)} balls.`}
                </p>
              </div>
              <div className="flex items-center flex-wrap gap-1 rounded-xl bg-white/10 p-1 shrink-0 self-start sm:self-auto">
                {[
                  { val: 1, label: '1 Ball' },
                  { val: 2, label: '2 Balls' },
                  { val: 3, label: '3 Balls' },
                  { val: 6, label: '6 Balls' },
                ].map((opt) => {
                  const active = (Number(features.liveBallSyncInterval) || 1) === opt.val;
                  return (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => {
                        setFeatures((prev) => ({ ...prev, liveBallSyncInterval: opt.val }));
                        setSaved(false);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                        active ? 'bg-emerald-500 text-white shadow-sm' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Dashboard Help Guide Master Switch */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-sky-400" />
                <span className="text-xs sm:text-sm font-bold text-white">User Help Guide (Dashboard Highlights)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                {features.helpGuideEnabled !== false
                  ? 'ON (Default): New users see a 1-time 4–5 module tour on Home; users can also re-enable it in Settings.'
                  : 'OFF: Dashboard Help Guide and its Settings toggle are hidden for all users.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFeatures((prev) => ({ ...prev, helpGuideEnabled: !(prev.helpGuideEnabled !== false) }));
                setSaved(false);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                features.helpGuideEnabled !== false ? 'bg-sky-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  features.helpGuideEnabled !== false ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Support WhatsApp Number for Forgot Password */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-emerald-400" />
                <span className="text-xs sm:text-sm font-bold text-white">Support WhatsApp (Forgot Password)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                Users tap &ldquo;Forgot password?&rdquo; on Login to request a WhatsApp reset link from this number.
              </p>
            </div>
            <input
              type="tel"
              maxLength={14}
              value={features.supportWhatsApp || ''}
              onChange={(e) => {
                setFeatures((prev) => ({ ...prev, supportWhatsApp: e.target.value }));
                setSaved(false);
              }}
              placeholder="9363639612"
              className="w-full sm:w-44 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-mono font-bold text-white placeholder-slate-400 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          {/* Live Fan Chat & Reactions */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-pitch-400" />
                <span className="text-xs sm:text-sm font-bold text-white">Live Fan Chat</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                {features.liveChatEnabled ? 'Active: Fan chat enabled' : 'Disabled: Fan chat off'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFeatures((prev) => ({ ...prev, liveChatEnabled: !prev.liveChatEnabled }));
                setSaved(false);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                features.liveChatEnabled ? 'bg-pitch-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  features.liveChatEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Tournaments Module Master Switch */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex flex-col gap-2.5 sm:col-span-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-amber-400" />
                  <span className="text-xs sm:text-sm font-bold text-white">Tournaments</span>
                </div>
                <p className="text-[10px] text-slate-300 mt-0.5">
                  {features.tournamentsEnabled !== false ? 'Active: Module enabled' : 'Disabled: Module paused'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFeatures((prev) => ({ ...prev, tournamentsEnabled: prev.tournamentsEnabled === false }));
                  setSaved(false);
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  features.tournamentsEnabled !== false ? 'bg-amber-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                    features.tournamentsEnabled !== false ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-white/10">
              <div>
                <span className="text-xs font-bold text-white block">Public / Open Tournaments (Show to All Users)</span>
                <p className="text-[10px] text-slate-300 mt-0.5">
                  {features.allowPublicTournaments
                    ? 'ON: Organizers can publish Public tournaments visible to every user.'
                    : 'OFF (Default): Hidden — tournaments are Invited Only (visible only to organizer & participating teams).'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFeatures((prev) => ({ ...prev, allowPublicTournaments: !prev.allowPublicTournaments }));
                  setSaved(false);
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  features.allowPublicTournaments ? 'bg-emerald-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                    features.allowPublicTournaments ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>
          </div>

          {/* All Users Online Scoring Permission Switch */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-sky-400" />
                <span className="text-xs sm:text-sm font-bold text-white">All Users Online Scoring</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                {features.allowAllUsersOnline
                  ? 'ON: Every user can score online on server and broadcast live.'
                  : 'OFF (Default): Regular users score fast offline on device. Only Admin-approved teams broadcast online.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFeatures((prev) => ({ ...prev, allowAllUsersOnline: !prev.allowAllUsersOnline }));
                setSaved(false);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                features.allowAllUsersOnline ? 'bg-sky-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  features.allowAllUsersOnline ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Offline Mode Master Switch */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <Wifi className="h-4 w-4 text-emerald-400" />
                <span className="text-xs sm:text-sm font-bold text-white">Offline Scoring Feature</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                {features.offlineModeEnabled
                  ? 'ON: Offline local scoring mode, local squads, and offline login are visible to users.'
                  : 'OFF (Hidden): The app behaves purely online. Offline mode options are completely hidden from regular users.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFeatures((prev) => ({ ...prev, offlineModeEnabled: !prev.offlineModeEnabled }));
                setSaved(false);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                features.offlineModeEnabled ? 'bg-emerald-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  features.offlineModeEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Language Selection (English / தமிழ்) Master Switch */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-amber-400" />
                <span className="text-xs sm:text-sm font-bold text-white">Language Selection (English / தமிழ்)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                {features.languageSelectionEnabled
                  ? 'ON: Team and regular users can select language (English / தமிழ்).'
                  : 'OFF (Default): Language selector is hidden from regular users. App defaults to English.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFeatures((prev) => ({ ...prev, languageSelectionEnabled: !prev.languageSelectionEnabled }));
                setSaved(false);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                features.languageSelectionEnabled ? 'bg-amber-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  features.languageSelectionEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
          {/* Playing XI Mode: User Settings Visibility Permission + App Default */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex flex-col gap-3 sm:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-emerald-400" />
                  <span className="text-xs sm:text-sm font-bold text-white">Show Playing XI Mode in User Settings</span>
                </div>
                <p className="text-[10px] text-slate-300 mt-0.5">
                  {features.allowUserPlayingXiSetting
                    ? 'ON: Users can see and change Playing XI Mode (Fixed 11 / Any Players) in their Settings.'
                    : 'OFF (Default): Hidden from regular users. All teams use the Default Playing XI Mode below.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFeatures((prev) => ({ ...prev, allowUserPlayingXiSetting: !prev.allowUserPlayingXiSetting }));
                  setSaved(false);
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  features.allowUserPlayingXiSetting ? 'bg-emerald-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                    features.allowUserPlayingXiSetting ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2.5 border-t border-white/10">
              <div>
                <span className="text-xs font-bold text-white block">Default Playing 11 Mode (All Teams)</span>
                <p className="text-[10px] text-slate-300">
                  {(features.defaultPlayingXiMode || 'fixed') === 'fixed'
                    ? 'ON (Default): Teams select Playing 11 before match; only chosen 11 count in stats'
                    : 'OFF: Any squad player can play; all squad players count in stats'}
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-xl bg-white/10 p-1 shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => {
                    setFeatures((prev) => ({ ...prev, defaultPlayingXiMode: 'fixed' }));
                    setSaved(false);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    (features.defaultPlayingXiMode || 'fixed') === 'fixed'
                      ? 'bg-emerald-500 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Playing 11 (ON)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFeatures((prev) => ({ ...prev, defaultPlayingXiMode: 'any' }));
                    setSaved(false);
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                    features.defaultPlayingXiMode === 'any'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Any Players (OFF)
                </button>
              </div>
            </div>
          </div>

          {/* Dashboard Help Guide Master Switch */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-sky-400" />
                <span className="text-xs sm:text-sm font-bold text-white">User Help Guide (Dashboard Highlights)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                {features.helpGuideEnabled !== false
                  ? 'ON (Default): New users see a 1-time 4–5 module tour on Home; users can also re-enable it in Settings.'
                  : 'OFF: Dashboard Help Guide and its Settings toggle are hidden for all users.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFeatures((prev) => ({ ...prev, helpGuideEnabled: !(prev.helpGuideEnabled !== false) }));
                setSaved(false);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                features.helpGuideEnabled !== false ? 'bg-sky-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  features.helpGuideEnabled !== false ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Support WhatsApp Number for Forgot Password */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-emerald-400" />
                <span className="text-xs sm:text-sm font-bold text-white">Support WhatsApp (Forgot Password)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                Users tap &ldquo;Forgot password?&rdquo; on Login to request a WhatsApp reset link from this number.
              </p>
            </div>
            <input
              type="tel"
              maxLength={14}
              value={features.supportWhatsApp || ''}
              onChange={(e) => {
                setFeatures((prev) => ({ ...prev, supportWhatsApp: e.target.value }));
                setSaved(false);
              }}
              placeholder="9363639612"
              className="w-full sm:w-44 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-mono font-bold text-white placeholder-slate-400 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          {/* Tournament Formats Master Control (Global ON/OFF · 1, 2, or all 3) */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex flex-col gap-3 sm:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-amber-400" />
                  <span className="text-xs sm:text-sm font-bold text-white">Tournament Formats Access (All Teams Default)</span>
                </div>
                <p className="text-[10px] text-slate-300 mt-0.5">
                  Turn ON any 1, 2, or all 3 tournament formats globally for every team. Need a format for specific teams only? Turn it OFF here and enable it per team inside{' '}
                  <Link to="/users" className="text-amber-300 underline font-semibold">Users</Link>.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { key: 'knockout', title: '🥊 Knockout', desc: 'Match-by-match elimination & Byes' },
                { key: 'league', title: '📊 Points Table', desc: 'IPL-style Points, NRR & Qualifiers' },
                { key: 'flexible', title: '🌐 Open Tournament', desc: 'Any team plays any team freely' },
              ].map((fmt) => {
                const tf = features.tournamentFormats || { knockout: true, league: true, flexible: true };
                const activeCount = ['knockout', 'league', 'flexible'].filter((k) => tf[k] !== false).length;
                const isOn = tf[fmt.key] !== false;
                const isLastActive = isOn && activeCount <= 1;
                return (
                  <div
                    key={fmt.key}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition ${
                      isOn ? 'bg-amber-500/15 border-amber-400/40' : 'bg-white/5 border-white/10 opacity-75'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-white block">{fmt.title}</span>
                      <span className="text-[10px] text-slate-300 block truncate">{fmt.desc}</span>
                    </div>
                    <button
                      type="button"
                      disabled={isLastActive}
                      title={isLastActive ? 'At least one tournament format must stay ON' : `Toggle ${fmt.title}`}
                      onClick={() => {
                        setFeatures((prev) => {
                          const cur = prev.tournamentFormats || { knockout: true, league: true, flexible: true };
                          const nextVal = !(cur[fmt.key] !== false);
                          const nextMap = { ...cur, [fmt.key]: nextVal };
                          if (!nextMap.knockout && !nextMap.league && !nextMap.flexible) return prev;
                          return { ...prev, tournamentFormats: nextMap };
                        });
                        setSaved(false);
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed ${
                        isOn ? 'bg-amber-500' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ${
                          isOn ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Dashboard Help Guide Master Switch */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-sky-400" />
                <span className="text-xs sm:text-sm font-bold text-white">User Help Guide (Dashboard Highlights)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                {features.helpGuideEnabled !== false
                  ? 'ON (Default): New users see a 1-time 4–5 module tour on Home; users can also re-enable it in Settings.'
                  : 'OFF: Dashboard Help Guide and its Settings toggle are hidden for all users.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFeatures((prev) => ({ ...prev, helpGuideEnabled: !(prev.helpGuideEnabled !== false) }));
                setSaved(false);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                features.helpGuideEnabled !== false ? 'bg-sky-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  features.helpGuideEnabled !== false ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Support WhatsApp Number for Forgot Password */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-emerald-400" />
                <span className="text-xs sm:text-sm font-bold text-white">Support WhatsApp (Forgot Password)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                Users tap &ldquo;Forgot password?&rdquo; on Login to request a WhatsApp reset link from this number.
              </p>
            </div>
            <input
              type="tel"
              maxLength={14}
              value={features.supportWhatsApp || ''}
              onChange={(e) => {
                setFeatures((prev) => ({ ...prev, supportWhatsApp: e.target.value }));
                setSaved(false);
              }}
              placeholder="9363639612"
              className="w-full sm:w-44 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-mono font-bold text-white placeholder-slate-400 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          {/* Module Delete Permissions (Super Admin Control for Team Users) */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex flex-col gap-3 sm:col-span-3">
            <div>
              <div className="flex items-center gap-2">
                <Trash2 className="h-4 w-4 text-rose-400" />
                <span className="text-xs sm:text-sm font-bold text-white">Delete Permissions (All Modules)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                Super Admin & Admin can always delete. Control whether regular Team Users can delete items in each module.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {[
                { key: 'allowUserDeleteTeams', title: 'Delete Teams', desc: 'Own & guest teams' },
                { key: 'allowUserDeleteMatches', title: 'Delete Matches', desc: 'Created / team matches' },
                { key: 'allowUserDeleteTournaments', title: 'Delete Tournaments', desc: 'Organized tournaments' },
              ].map((perm) => {
                const isOn = Boolean(features[perm.key]);
                return (
                  <div
                    key={perm.key}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition ${
                      isOn ? 'bg-rose-500/15 border-rose-400/40' : 'bg-white/5 border-white/10 opacity-80'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-white block">{perm.title}</span>
                      <span className="text-[10px] text-slate-300 block truncate">{perm.desc}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setFeatures((prev) => ({ ...prev, [perm.key]: !prev[perm.key] }));
                        setSaved(false);
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none ${
                        isOn ? 'bg-rose-500' : 'bg-slate-700'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ${
                          isOn ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Dashboard Help Guide Master Switch */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-sky-400" />
                <span className="text-xs sm:text-sm font-bold text-white">User Help Guide (Dashboard Highlights)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                {features.helpGuideEnabled !== false
                  ? 'ON (Default): New users see a 1-time 4–5 module tour on Home; users can also re-enable it in Settings.'
                  : 'OFF: Dashboard Help Guide and its Settings toggle are hidden for all users.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFeatures((prev) => ({ ...prev, helpGuideEnabled: !(prev.helpGuideEnabled !== false) }));
                setSaved(false);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                features.helpGuideEnabled !== false ? 'bg-sky-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  features.helpGuideEnabled !== false ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Support WhatsApp Number for Forgot Password */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-emerald-400" />
                <span className="text-xs sm:text-sm font-bold text-white">Support WhatsApp (Forgot Password)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                Users tap &ldquo;Forgot password?&rdquo; on Login to request a WhatsApp reset link from this number.
              </p>
            </div>
            <input
              type="tel"
              maxLength={14}
              value={features.supportWhatsApp || ''}
              onChange={(e) => {
                setFeatures((prev) => ({ ...prev, supportWhatsApp: e.target.value }));
                setSaved(false);
              }}
              placeholder="9363639612"
              className="w-full sm:w-44 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-mono font-bold text-white placeholder-slate-400 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          {/* Subscription Plan Feature ON/OFF (Super Admin Only) */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex flex-col gap-3 sm:col-span-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Crown className="h-4 w-4 text-amber-400" />
                  <span className="text-xs sm:text-sm font-bold text-white">Subscription &amp; Match Credits (5 Free/mo · ₹5/match · ₹100/22 · ₹59 Unlimited)</span>
                </div>
                <p className="text-[10px] text-slate-300 mt-0.5">
                  {features.subscriptionEnabled
                    ? 'ON: 5 free matches/mo (resets 1st), then ₹5/match, ₹100 for 22 matches, or ₹59/mo Unlimited.'
                    : 'OFF (Default): Everything is 100% FREE for all users; no subscription cards or locks shown.'}
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <Link
                  to="/superadmin/subscriptions"
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-400 hover:bg-amber-300 px-2.5 py-1 text-[11px] font-black text-slate-950 transition"
                >
                  <span>Plans &amp; Subscribers</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setFeatures((prev) => ({ ...prev, subscriptionEnabled: !prev.subscriptionEnabled }));
                    setSaved(false);
                  }}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                    features.subscriptionEnabled ? 'bg-amber-500' : 'bg-slate-700'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                      features.subscriptionEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          {/* Dashboard Help Guide Master Switch */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-sky-400" />
                <span className="text-xs sm:text-sm font-bold text-white">User Help Guide (Dashboard Highlights)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                {features.helpGuideEnabled !== false
                  ? 'ON (Default): New users see a 1-time 4–5 module tour on Home; users can also re-enable it in Settings.'
                  : 'OFF: Dashboard Help Guide and its Settings toggle are hidden for all users.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFeatures((prev) => ({ ...prev, helpGuideEnabled: !(prev.helpGuideEnabled !== false) }));
                setSaved(false);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                features.helpGuideEnabled !== false ? 'bg-sky-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  features.helpGuideEnabled !== false ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Support WhatsApp Number for Forgot Password */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-emerald-400" />
                <span className="text-xs sm:text-sm font-bold text-white">Support WhatsApp (Forgot Password)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                Users tap &ldquo;Forgot password?&rdquo; on Login to request a WhatsApp reset link from this number.
              </p>
            </div>
            <input
              type="tel"
              maxLength={14}
              value={features.supportWhatsApp || ''}
              onChange={(e) => {
                setFeatures((prev) => ({ ...prev, supportWhatsApp: e.target.value }));
                setSaved(false);
              }}
              placeholder="9363639612"
              className="w-full sm:w-44 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-mono font-bold text-white placeholder-slate-400 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          {/* Ad Banner Image & Master Switch (Super Admin Only) */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex flex-col gap-3 sm:col-span-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <ImagePlus className="h-4 w-4 text-sky-400" />
                  <span className="text-xs sm:text-sm font-bold text-white">Ad Banner Image (ON / OFF)</span>
                </div>
                <p className="text-[10px] text-slate-300 mt-0.5">
                  {features.adBannerEnabled
                    ? 'ON: Uploaded banner displays across the app (1200 × 200 px / 6:1 responsive).'
                    : 'OFF (Default): No ad banner is displayed to users.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFeatures((prev) => ({ ...prev, adBannerEnabled: !prev.adBannerEnabled }));
                  setSaved(false);
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  features.adBannerEnabled ? 'bg-sky-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                    features.adBannerEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="pt-2.5 border-t border-white/10 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold text-white block">
                    Banner Image (Auto-fitted to 1200 × 200 px · 6:1 Ratio)
                  </span>
                  <span className="text-[10px] text-slate-300">
                    Recommended: wide landscape banner image. Automatically cropped &amp; optimized to 1200×200.
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    ref={bannerInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleBannerPick}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={bannerBusy}
                    onClick={() => bannerInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 hover:bg-sky-600 px-3 py-1.5 text-xs font-bold text-white transition"
                  >
                    {bannerBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                    <span>{features.adBannerImage ? 'Replace Banner' : 'Upload Banner'}</span>
                  </button>
                  {features.adBannerImage && (
                    <button
                      type="button"
                      onClick={() => {
                        setFeatures((prev) => ({ ...prev, adBannerImage: '' }));
                        setSaved(false);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-400/30 px-2.5 py-1.5 text-xs font-bold text-red-200 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
              </div>

              {features.adBannerImage ? (
                <div className="space-y-2">
                  <div className="relative w-full aspect-[6/1] max-h-24 overflow-hidden rounded-xl border border-white/20 bg-slate-950">
                    <img
                      src={features.adBannerImage}
                      alt={features.adBannerAlt || 'Ad Banner Preview'}
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute top-1.5 right-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white">
                      1200×200 Preview
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-300 mb-1">
                        Click Link URL (Optional)
                      </label>
                      <input
                        type="url"
                        value={features.adBannerLink || ''}
                        onChange={(e) => {
                          setFeatures((prev) => ({ ...prev, adBannerLink: e.target.value }));
                          setSaved(false);
                        }}
                        placeholder="https://example.com"
                        className="w-full rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs text-white placeholder-slate-400 focus:border-sky-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-300 mb-1">
                        Banner Label / Alt Text
                      </label>
                      <input
                        type="text"
                        value={features.adBannerAlt || ''}
                        onChange={(e) => {
                          setFeatures((prev) => ({ ...prev, adBannerAlt: e.target.value }));
                          setSaved(false);
                        }}
                        placeholder="Sponsored Banner"
                        maxLength={80}
                        className="w-full rounded-lg border border-white/15 bg-white/10 px-2.5 py-1.5 text-xs text-white placeholder-slate-400 focus:border-sky-400 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-white/20 bg-white/5 py-4 text-center text-[11px] text-slate-400">
                  {features.adBannerEnabled
                    ? '⚠️ Ad Banner is ON, please upload a banner image (1200 × 200 px) and click Save Changes.'
                    : 'No banner uploaded yet. Upload an image (auto-sized to 1200 × 200 px) and toggle ON when ready.'}
                </div>
              )}
            </div>
          </div>

          {/* Dashboard Help Guide Master Switch */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-sky-400" />
                <span className="text-xs sm:text-sm font-bold text-white">User Help Guide (Dashboard Highlights)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                {features.helpGuideEnabled !== false
                  ? 'ON (Default): New users see a 1-time 4–5 module tour on Home; users can also re-enable it in Settings.'
                  : 'OFF: Dashboard Help Guide and its Settings toggle are hidden for all users.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFeatures((prev) => ({ ...prev, helpGuideEnabled: !(prev.helpGuideEnabled !== false) }));
                setSaved(false);
              }}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                features.helpGuideEnabled !== false ? 'bg-sky-500' : 'bg-slate-700'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
                  features.helpGuideEnabled !== false ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Support WhatsApp Number for Forgot Password */}
          <div className="rounded-xl bg-white/5 border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:col-span-2">
            <div>
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-emerald-400" />
                <span className="text-xs sm:text-sm font-bold text-white">Support WhatsApp (Forgot Password)</span>
              </div>
              <p className="text-[10px] text-slate-300 mt-0.5">
                Users tap &ldquo;Forgot password?&rdquo; on Login to request a WhatsApp reset link from this number.
              </p>
            </div>
            <input
              type="tel"
              maxLength={14}
              value={features.supportWhatsApp || ''}
              onChange={(e) => {
                setFeatures((prev) => ({ ...prev, supportWhatsApp: e.target.value }));
                setSaved(false);
              }}
              placeholder="9363639612"
              className="w-full sm:w-44 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-mono font-bold text-white placeholder-slate-400 focus:border-emerald-400 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Info note */}
      <div className="flex items-start gap-2 rounded-xl bg-blue-50 border border-blue-200 p-3">
        <Info className="h-3.5 w-3.5 text-blue-500 mt-0.5 shrink-0" />
        <p className="text-[10px] sm:text-xs text-blue-800">
          Changes take effect immediately when users next load the app. Super Admin always sees all menus and cannot be restricted. 
          <strong> Settings & Home are always visible</strong> to all roles for safe navigation.
        </p>
      </div>

      {/* Grid: rows = menu items, cols = roles */}
      <div className="card overflow-hidden border border-slate-200">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50">
                <th className="text-left px-3 py-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 w-44">
                  Menu Item
                </th>
                {roles.map((role) => (
                  <th key={role} className="px-2 py-2.5 text-center min-w-[80px]">
                    <span className={`inline-block rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${ROLE_LABELS[role].color}`}>
                      {ROLE_LABELS[role].label}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {allKeys.map((key, idx) => {
                const meta = MENU_LABELS[key] || { label: key, desc: '' };
                return (
                  <tr key={key} className={`border-b border-slate-100 transition ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}`}>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-slate-900 text-xs">{meta.label}</div>
                      <div className="text-[9px] text-slate-400">{meta.desc}</div>
                    </td>
                    {roles.map((role) => {
                      const isLocked = role === 'superadmin';
                      const isAlwaysOn = key === 'home' || key === 'settings';
                      const isOn = isLocked || (visibility?.[role] || []).includes(key);
                      const disabled = isLocked || isAlwaysOn;

                      return (
                        <td key={role} className="px-2 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => !disabled && toggle(role, key)}
                            disabled={disabled}
                            title={
                              isLocked ? 'Super Admin always sees all menus'
                              : isAlwaysOn ? `${meta.label} is always visible`
                              : isOn ? `Hide from ${ROLE_LABELS[role].label}`
                              : `Show to ${ROLE_LABELS[role].label}`
                            }
                            className={`mx-auto flex h-7 w-7 items-center justify-center rounded-lg border transition-all ${
                              disabled
                                ? 'bg-slate-100 border-slate-200 text-slate-300 cursor-not-allowed'
                                : isOn
                                ? 'bg-pitch-500 border-pitch-600 text-white hover:bg-pitch-600 shadow-sm'
                                : 'bg-white border-slate-200 text-slate-300 hover:border-red-300 hover:text-red-400'
                            }`}
                          >
                            {isOn ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 text-[10px] text-slate-500 px-1">
        <span className="flex items-center gap-1.5">
          <span className="flex h-4 w-4 items-center justify-center rounded bg-pitch-500 text-white">
            <Eye className="h-2.5 w-2.5" />
          </span>
          Visible to role
        </span>
        <span className="flex items-center gap-1.5">
          <span className="flex h-4 w-4 items-center justify-center rounded border border-slate-200 text-slate-300 bg-white">
            <EyeOff className="h-2.5 w-2.5" />
          </span>
          Hidden from role
        </span>
        <span className="flex items-center gap-1.5">
          <span className="flex h-4 w-4 items-center justify-center rounded bg-slate-100 text-slate-300">
            <Eye className="h-2.5 w-2.5" />
          </span>
          Always on (locked)
        </span>
      </div>
    </div>
  );
}
