import { createContext, useContext, useEffect, useState } from "react";
import { api } from "./api";

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("nfse_token");
    if (!token) { setLoading(false); return; }
    api.get("/auth/me")
      .then((r) => setUser(r.data))
      .catch(() => localStorage.removeItem("nfse_token"))
      .finally(() => setLoading(false));
  }, []);

  const login = async (email, senha) => {
    const r = await api.post("/auth/login", { email, senha });
    localStorage.setItem("nfse_token", r.data.token);
    setUser(r.data.user);
    return r.data.user;
  };

  const register = async (nome, email, senha) => {
    const r = await api.post("/auth/register", { nome, email, senha });
    localStorage.setItem("nfse_token", r.data.token);
    setUser(r.data.user);
    return r.data.user;
  };

  const logout = () => {
    localStorage.removeItem("nfse_token");
    setUser(null);
    window.location.href = "/login";
  };

  return (
    <AuthCtx.Provider value={{ user, loading, login, register, logout, setUser }}>
      {children}
    </AuthCtx.Provider>
  );
}

export const useAuth = () => useContext(AuthCtx);
