import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AuthContext } from './auth-context.js';
import {
  apiWithToken,
  logoutAuthSession,
  refreshAuthSession,
} from './api.js';

export function AuthProvider({ children }) {
  const [accessToken, setAccessToken] = useState(null);
  const [user, setUser] = useState(null);
  const [isRestoring, setIsRestoring] = useState(true);

  const accessTokenRef = useRef(null);
  const inFlightRefreshRef = useRef(null);
  const sessionGenerationRef = useRef(0);

  const setSession = useCallback((token, userData) => {
    accessTokenRef.current = token;
    setAccessToken(token);
    setUser(userData);
  }, []);

  const clearSession = useCallback(() => {
    accessTokenRef.current = null;
    setAccessToken(null);
    setUser(null);
  }, []);

  const refreshSession = useCallback(async () => {
    if (inFlightRefreshRef.current) {
      return inFlightRefreshRef.current;
    }

    const requestGeneration = sessionGenerationRef.current;

    const refreshPromise = (async () => {
      try {
        const data = await refreshAuthSession();
        if (!data?.token || !data?.user) {
          if (sessionGenerationRef.current === requestGeneration) {
            clearSession();
          }
          return null;
        }

        if (sessionGenerationRef.current === requestGeneration) {
          setSession(data.token, data.user);
        }

        return data;
      } catch {
        if (sessionGenerationRef.current === requestGeneration) {
          clearSession();
        }
        return null;
      } finally {
        if (inFlightRefreshRef.current === refreshPromise) {
          inFlightRefreshRef.current = null;
        }
      }
    })();

    inFlightRefreshRef.current = refreshPromise;
    return refreshPromise;
  }, [clearSession, setSession]);

  useEffect(() => {
    let active = true;

    refreshSession().finally(() => {
      if (active) {
        setIsRestoring(false);
      }
    });

    return () => {
      active = false;
    };
  }, [refreshSession]);

  const login = useCallback((token, userData) => {
    sessionGenerationRef.current += 1;
    setSession(token, userData);
    setIsRestoring(false);
  }, [setSession]);
  const updateUser = useCallback((userData) => setUser(userData), []);

  const logout = useCallback(async () => {
    sessionGenerationRef.current += 1;
    clearSession();
    setIsRestoring(false);

    try {
      await logoutAuthSession();
    } catch {
      // Client state is already cleared; avoid trapping user on backend logout failure.
    }
  }, [clearSession]);

  const authorizedRequest = useCallback(async (path, options = {}) => {
    const initialToken = accessTokenRef.current;

    try {
      return await apiWithToken(initialToken, path, options);
    } catch (error) {
      if (error?.status !== 401) {
        throw error;
      }

      const latestToken = accessTokenRef.current;
      if (latestToken && latestToken !== initialToken) {
        return apiWithToken(latestToken, path, options);
      }

      const refreshed = await refreshSession();
      if (!refreshed?.token) {
        throw error;
      }

      return apiWithToken(refreshed.token, path, options);
    }
  }, [refreshSession]);

  const value = useMemo(() => ({
    accessToken,
    user,
    isAuthenticated: Boolean(accessToken && user),
    isRestoring,
    login,
    updateUser,
    logout,
    refreshSession,
    authorizedRequest,
  }), [
    accessToken,
    user,
    isRestoring,
    login,
    updateUser,
    logout,
    refreshSession,
    authorizedRequest,
  ]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}
