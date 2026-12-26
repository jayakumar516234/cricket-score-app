import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../api.js';
import { useAuth } from './AuthContext.jsx';
import i18n from '../i18n/i18n.js';

const MenuConfigContext = createContext(null);
export const useMenuConfig = () => useContext(MenuConfigContext);

// Keys that are always visible regardless of config
const ALWAYS_VISIBLE = ['home', 'settings'];

let latestConfigSeq = 0;
let lastLoadedUserKey = null;

export function MenuConfigProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id || user?._id || null;
  const userRole = user?.role || null;
  const userKey = userId ? `${userId}:${userRole}` : null;

  const [visibleKeys, setVisibleKeys] = useState(null); // null = not yet loaded
  const [features, setFeatures] = useState(() => {
    const defaults = {
      offlineModeEnabled: false,
      liveMatchEnabled: true,
      liveBallSyncInterval: 1,
      tournamentsEnabled: true,
      tournamentFormats: { knockout: true, league: true, flexible: true },
      allowUserDeleteTeams: false,
      allowUserDeleteMatches: false,
      allowUserDeleteTournaments: false,
      allowUserPlayingXiSetting: true,
      defaultPlayingXiMode: 'fixed',
    };
    try {
      const raw = localStorage.getItem('cricket_c_/config/features/public');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.data?.features) return { ...defaults, ...parsed.data.features };
      }
    } catch {}
    return defaults;
  });

  const loadConfig = useCallback(async () => {
    const seq = ++latestConfigSeq;

    if (!userKey) {
      lastLoadedUserKey = null;
      setVisibleKeys(null);
      try {
        const featRes = await api('/config/features/public').catch(() => null);
        if (seq === latestConfigSeq && featRes?.features) {
          setFeatures(featRes.features);
        }
      } catch {}
      return;
    }

    if (lastLoadedUserKey !== userKey) {
      setVisibleKeys(null);
    }

    try {
      const [featRes, menuRes] = await Promise.all([
        api('/config/features/public').catch(() => null),
        userRole === 'superadmin'
          ? Promise.resolve(null)
          : api('/config/menu-visibility/public'),
      ]);

      if (seq !== latestConfigSeq) return;

      if (featRes?.features) {
        setFeatures(featRes.features);
      }

      if (userRole === 'superadmin') {
        lastLoadedUserKey = userKey;
        setVisibleKeys(null);
        return;
      }

      if (Array.isArray(menuRes?.visibleKeys) && menuRes.visibleKeys.length > 0) {
        lastLoadedUserKey = userKey;
        setVisibleKeys(menuRes.visibleKeys);
      }
    } catch {
      if (seq !== latestConfigSeq) return;
      // Preserve previously loaded keys for the same user on transient errors
      if (lastLoadedUserKey !== userKey) {
        setVisibleKeys(null);
      }
    }
  }, [userKey, userRole]);

  useEffect(() => {
    loadConfig();
    const refreshFeatures = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      api('/config/features/public')
        .then((featRes) => {
          if (featRes?.features) setFeatures(featRes.features);
        })
        .catch(() => {});
    };
    const interval = setInterval(refreshFeatures, 30000);
    window.addEventListener('focus', refreshFeatures);
    document.addEventListener('visibilitychange', refreshFeatures);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', refreshFeatures);
      document.removeEventListener('visibilitychange', refreshFeatures);
    };
  }, [loadConfig]);

  // When language selection is disabled by Super Admin, force non-superadmin users to English
  useEffect(() => {
    const isSuper = user?.role === 'superadmin';
    const langAllowed = Boolean(features?.languageSelectionEnabled) || isSuper;
    if (!langAllowed && i18n.language !== 'en') {
      i18n.changeLanguage('en');
    }
  }, [features?.languageSelectionEnabled, user?.role]);

  // When offline mode is disabled by Super Admin, force scoring mode to online
  useEffect(() => {
    if (!features?.offlineModeEnabled) {
      if (typeof window !== 'undefined') {
        localStorage.setItem('cricket_scoring_mode', 'online');
      }
    }
  }, [features?.offlineModeEnabled]);

  const isVisible = useCallback(
    (key) => {
      if (userRole === 'superadmin') return true;
      if (ALWAYS_VISIBLE.includes(key)) return true;
      if (!visibleKeys) return true; // not loaded yet → show all
      return visibleKeys.includes(key);
    },
    [visibleKeys, userRole]
  );

  return (
    <MenuConfigContext.Provider value={{ visibleKeys, isVisible, features, reload: loadConfig }}>
      {children}
    </MenuConfigContext.Provider>
  );
}
