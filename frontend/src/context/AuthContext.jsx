import { createContext, useContext, useMemo, useState } from 'react';
import { apiRequest } from '../api/client';

const AuthContext = createContext(null);

function decodeJwtPayload(token) {
  try {
    const payload = token.split('.')[1];
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('swiftwake_token') || '');
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('swiftwake_user');
    return saved ? JSON.parse(saved) : null;
  });

  const role = useMemo(() => {
    if (!token) return '';
    return user?.role || decodeJwtPayload(token)?.role || '';
  }, [token, user]);

  function applyAuthResponse(data, fallbackEmail = '') {
    if (!data?.token) {
      throw new Error('Authentication succeeded without a session token.');
    }
    const resolvedUser =
      data.user || decodeJwtPayload(data.token) || (fallbackEmail ? { email: fallbackEmail } : null);

    localStorage.setItem('swiftwake_token', data.token);
    if (resolvedUser) {
      localStorage.setItem('swiftwake_user', JSON.stringify(resolvedUser));
    }
    setToken(data.token);
    setUser(resolvedUser);
    return resolvedUser;
  }

  async function login(email, password) {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    return applyAuthResponse(data, email);
  }

  function completeAuth(data) {
    return applyAuthResponse(data);
  }

  function logout() {
    localStorage.removeItem('swiftwake_token');
    localStorage.removeItem('swiftwake_user');
    setToken('');
    setUser(null);
  }

  const value = {
    token,
    user,
    role,
    isAuthenticated: Boolean(token),
    login,
    completeAuth,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}