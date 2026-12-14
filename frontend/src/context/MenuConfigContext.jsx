import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../api.js';
import { useAuth } from './AuthContext.jsx';
import i18n from '../i18n/i18n.js';

const MenuConfigContext = createContext(null);
export const useMenuConfig = () => useContext(MenuConfigContext);

// Keys that are always visible regardless of config
const ALWAYS_VISIBLE = ['home', 'settings'];

export function MenuConfigProvider({ children }) {
  const { user } = useAuth();
  const [visibleKeys, setVisibleKeys] = useState(null); // null = not yet loaded
  const [features, setFeatures] = useState({ offlineModeEnabled: false, liveMatchEnabled: true });

  const loadConfig = useCallback(async () => {
    try {
      const featRes = await api('/config/features/public').catch(() => null);
      if (featRes?.features) {
        setFeatures(featRes.features);
      }
    } catch {}

    if (!user) {
      setVisibleKeys(null);
      return;
    }
    try {
      const d = await api('/config/menu-visibility/public');
      setVisibleKeys(d.visibleKeys);
    } catch {
      // On error, show all menus (fail open)
      setVisibleKeys(null);
    }
  }, [user]);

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
      if (!visibleKeys) return true; // not loaded yet → show all
      if (ALWAYS_VISIBLE.includes(key)) return true;
      return visibleKeys.includes(key);
    },
    [visibleKeys]
  );

  return (
    <MenuConfigContext.Provider value={{ visibleKeys, isVisible, features, reload: loadConfig }}>
      {children}
    </MenuConfigContext.Provider>
  );
}
