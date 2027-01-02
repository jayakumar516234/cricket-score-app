import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken, setUnauthorizedHandler } from '../api.js';
import { clearMemoryCache } from '../useFetch.js';
import i18n from '../i18n/i18n.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const BACKUP_KEY = 'cricket_superadmin_backup';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem('cricket_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [impersonator, setImpersonator] = useState(() => {
    try {
      const raw = localStorage.getItem(BACKUP_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  // Instant open: if user is already cached in localStorage, don't block the UI!
  const [loading, setLoading] = useState(() => !!getToken() && !localStorage.getItem('cricket_user'));

  const logout = useCallback((reason) => {
    setToken(null);
    setUser(null);
    setImpersonator(null);
    try {
      localStorage.removeItem('cricket_user');
      localStorage.removeItem(BACKUP_KEY);
      if (reason) {
        sessionStorage.setItem('auth_notice', reason);
      }
    } catch {}
    clearMemoryCache();
    i18n.changeLanguage('en');
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    const t = getToken();
    if (!t) {
      setLoading(false);
      return;
    }
    // If user has stale offline token, clear it so they use real online authentication
    if (t === 'offline_token') {
      logout();
      setLoading(false);
      return;
    }
    // Verify / refresh session in background without stalling app open
    api('/auth/me')
      .then((d) => {
        setUser(d.user);
        try {
          localStorage.setItem('cricket_user', JSON.stringify(d.user));
        } catch {}
      })
      .catch((err) => {
        // Only log out if specifically unauthorized 401
        if (err?.status === 401) {
          logout(err.message);
        }
      })
      .finally(() => setLoading(false));
  }, [logout]);

  // Proactive session heartbeat & app visibility check:
  // Detects if the session has been invalidated by another device login,
  // even while the user is idle or returning to the app tab.
  useEffect(() => {
    if (!user || !getToken() || getToken() === 'offline_token') return;

    let isChecking = false;
    const checkSession = async () => {
      if (isChecking || !getToken()) return;
      isChecking = true;
      try {
        const d = await api('/auth/me');
        if (d?.user) {
          setUser((prev) => {
            try {
              if (JSON.stringify(prev) === JSON.stringify(d.user)) return prev;
            } catch {}
            return d.user;
          });
          try {
            localStorage.setItem('cricket_user', JSON.stringify(d.user));
          } catch {}
        }
      } catch {
        // 401 is handled automatically by api.js handleUnauthorized
      } finally {
        isChecking = false;
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && getToken()) {
        checkSession();
      }
    };

    window.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleVisibility);

    // Periodic check every 25 seconds
    const interval = setInterval(() => {
      if (getToken()) checkSession();
    }, 25000);

    return () => {
      window.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleVisibility);
      clearInterval(interval);
    };
  }, [user]);

  const login = async (identifier, password) => {
    clearMemoryCache();
    const d = await api('/auth/login', { method: 'POST', body: { identifier, password } });
    setToken(d.token);
    setUser(d.user);
    i18n.changeLanguage('en');
    try {
      localStorage.setItem('cricket_user', JSON.stringify(d.user));
      sessionStorage.removeItem('auth_notice');
      localStorage.setItem('cricket_scoring_mode', 'online');
    } catch {}
    return d.user;
  };

  const register = async (name, username, phone, password) => {
    clearMemoryCache();
    const body = { name, username, password };
    if (phone && String(phone).trim()) {
      body.phone = String(phone).trim();
    }
    const d = await api('/auth/register', { method: 'POST', body });
    setToken(d.token);
    setUser(d.user);
    i18n.changeLanguage('en');
    try {
      localStorage.setItem('cricket_user', JSON.stringify(d.user));
      sessionStorage.removeItem('auth_notice');
      localStorage.setItem('cricket_scoring_mode', 'online');
    } catch {}
  };

  const loginWithToken = (newToken, newUser) => {
    clearMemoryCache();
    setToken(newToken);
    setUser(newUser);
    i18n.changeLanguage('en');
    try {
      localStorage.setItem('cricket_user', JSON.stringify(newUser));
      sessionStorage.removeItem('auth_notice');
      localStorage.setItem('cricket_scoring_mode', 'online');
    } catch {}
  };

  const loginOffline = (name = 'Offline Scorer') => {
    const offlineUser = {
      _id: 'offline_user_id',
      id: 'offline_user_id',
      name: name || 'Offline Scorer',
      username: 'offline_scorer',
      role: 'admin',
      isOfflineUser: true,
    };
    setToken('offline_token');
    setUser(offlineUser);
    i18n.changeLanguage('en');
    try {
      localStorage.setItem('cricket_user', JSON.stringify(offlineUser));
      localStorage.setItem('cricket_scoring_mode', 'offline');
      sessionStorage.removeItem('auth_notice');
    } catch {}
    return offlineUser;
  };

  const isSuper = user?.role === 'superadmin';
  const isAdmin = isSuper || user?.role === 'admin';
  const isViewer = user?.role === 'viewer';

  const updateUser = (updated) => {
    setUser((prev) => {
      const next = { ...prev, ...updated };
      try {
        localStorage.setItem('cricket_user', JSON.stringify(next));
      } catch {}
      return next;
    });
  };
  const updateToken = (newToken) => setToken(newToken);

  const impersonateUser = (newToken, targetUser) => {
    let backup = impersonator;
    if (!backup) {
      const currentToken = getToken();
      if (currentToken && user) {
        backup = { token: currentToken, user };
      }
    }
    clearMemoryCache();
    setToken(newToken);
    setUser(targetUser);
    setImpersonator(backup || null);
    try {
      if (backup) {
        localStorage.setItem(BACKUP_KEY, JSON.stringify(backup));
      }
      localStorage.setItem('cricket_user', JSON.stringify(targetUser));
      localStorage.setItem('cricket_scoring_mode', 'online');
      sessionStorage.removeItem('auth_notice');
    } catch {}
  };

  const exitImpersonation = () => {
    let backup = impersonator;
    if (!backup) {
      try {
        const raw = localStorage.getItem(BACKUP_KEY);
        backup = raw ? JSON.parse(raw) : null;
      } catch {
        backup = null;
      }
    }
    if (!backup?.token || !backup?.user) return false;
    clearMemoryCache();
    setToken(backup.token);
    setUser(backup.user);
    setImpersonator(null);
    try {
      localStorage.removeItem(BACKUP_KEY);
      localStorage.setItem('cricket_user', JSON.stringify(backup.user));
      localStorage.setItem('cricket_scoring_mode', 'online');
      sessionStorage.removeItem('auth_notice');
    } catch {}
    api('/auth/me')
      .then((d) => {
        if (d?.user) {
          setUser(d.user);
          try {
            localStorage.setItem('cricket_user', JSON.stringify(d.user));
          } catch {}
        }
      })
      .catch(() => {});
    return true;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        loginOffline,
        loginWithToken,
        logout,
        updateUser,
        updateToken,
        isSuper,
        isAdmin,
        isViewer,
        isImpersonating: Boolean(impersonator),
        impersonatorUser: impersonator?.user || null,
        impersonateUser,
        exitImpersonation,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
