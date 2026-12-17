import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { AUTH_EXPIRED_EVENT, AUTH_STORAGE_KEY, apiRequest, loadStoredAuth } from "@/lib/api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => loadStoredAuth());
  const navigate = useNavigate();
  const expiringRef = useRef(false);

  const persist = useCallback((payload) => {
    if (payload) {
      localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(payload));
    } else {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
    setUser(payload);
  }, []);

  const logout = useCallback((options = {}) => {
    persist(null);
    if (options.redirect !== false) {
      navigate("/login", { replace: true });
    }
  }, [navigate, persist]);

  // api.js dispatches this on any non-auth 401 (expired/invalid JWT).
  useEffect(() => {
    const onExpired = () => {
      if (expiringRef.current) return;
      expiringRef.current = true;
      persist(null);
      toast.error("Your session has expired. Please log in again.");
      navigate("/login", { replace: true });
      window.setTimeout(() => { expiringRef.current = false; }, 1000);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, [navigate, persist]);

  const login = useCallback(async (email, password) => {
    const data = await apiRequest("/api/auth/login", { method: "POST", body: { email, password } });
    persist(data);
    return data;
  }, [persist]);

  const register = useCallback(async (payload) => {
    const data = await apiRequest("/api/auth/register", { method: "POST", body: payload });
    persist(data);
    return data;
  }, [persist]);

  const value = useMemo(
    () => ({ user, token: user?.token || null, role: user?.role || null, login, register, logout, setUser: persist }),
    [user, login, register, logout, persist]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
