import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiRequest } from '../services/api';

const AuthContext = createContext(null);
const TOKEN_KEY = 'grocery_marketplace_access_token';

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY));
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(token));

  const saveSession = useCallback((data) => {
    sessionStorage.setItem(TOKEN_KEY, data.token);
    setToken(data.token);
    setUser(data.user);
  }, []);

  const clearSession = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    apiRequest('/auth/me', { token })
      .then((result) => {
        if (!cancelled) setUser(result.data.user);
      })
      .catch(() => {
        if (!cancelled) clearSession();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [token, clearSession]);

  const login = useCallback(async (credentials) => {
    const result = await apiRequest('/auth/login', { method: 'POST', body: credentials });
    saveSession(result.data);
    return result.data.user;
  }, [saveSession]);

  const register = useCallback(async (details) => {
    const result = await apiRequest('/auth/register', { method: 'POST', body: details });
    saveSession(result.data);
    return result.data.user;
  }, [saveSession]);

  const logout = useCallback(async () => {
    try {
      if (token) await apiRequest('/auth/logout', { method: 'POST', token });
    } finally {
      clearSession();
    }
  }, [token, clearSession]);

  const value = useMemo(() => ({
    user, token, loading, login, register, logout,
  }), [user, token, loading, login, register, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
