import { useCallback, useEffect, useMemo, useState } from 'react';
import AuthContext from './auth-context';
import { apiRequest } from '../services/api';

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

  const updateUser = useCallback((nextUser) => setUser(nextUser), []);

  const clearSession = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!token) return undefined;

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

  const loginStaff = useCallback(async (credentials) => {
    const result = await apiRequest('/auth/staff/login', { method: 'POST', body: credentials });
    saveSession(result.data);
    return result.data.user;
  }, [saveSession]);

  const requestRegistrationOtp = useCallback(async (details) => {
    return apiRequest('/auth/register/request-otp', { method: 'POST', body: details });
  }, []);

  const verifyRegistrationOtp = useCallback(async (details) => {
    const result = await apiRequest('/auth/register/verify-otp', { method: 'POST', body: details });
    saveSession(result.data);
    return result.data.user;
  }, [saveSession]);

  const logout = useCallback(async () => {
    try {
      if (token) await apiRequest('/auth/logout', { method: 'POST', token });
    } catch {
      // Clear the browser session even if the API is temporarily unreachable.
    } finally {
      clearSession();
    }
  }, [token, clearSession]);

  const value = useMemo(() => ({
    user, token, loading, login, loginStaff, requestRegistrationOtp, verifyRegistrationOtp, logout, updateUser,
  }), [user, token, loading, login, loginStaff, requestRegistrationOtp, verifyRegistrationOtp, logout, updateUser]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
