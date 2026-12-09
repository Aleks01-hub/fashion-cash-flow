import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError, getAccessToken, SESSION_EXPIRED_EVENT, setAccessToken } from "./api";

export type AccessMode = "gestao" | "vendedor";
export type Permission =
  | "dashboard"
  | "clientes"
  | "vendas"
  | "produtos"
  | "gestao"
  | "configuracoes"
  | "estoque"
  | "reservas";
export type Role = "Administrador" | "Gerente" | "Vendedor" | "Caixa";
export type AppUser = {
  id: string;
  login: string;
  name: string;
  role: Role;
  accessMode: AccessMode;
  permissions: Permission[];
  active: boolean;
};

// Only a copy of who is signed in, so the screen opens without waiting. The server checks every request.
const USER_KEY = "caixa-central:user";

function cachedUser(): AppUser | null {
  if (typeof window === "undefined" || !getAccessToken()) return null;
  try {
    return JSON.parse(window.localStorage.getItem(USER_KEY) || "null") as AppUser | null;
  } catch {
    return null;
  }
}

type Result = { ok: boolean; message?: string };
type AuthValue = {
  user: AppUser | null;
  isAdmin: boolean;
  login: (login: string, password: string) => Promise<Result>;
  logout: () => void;
  changePassword: (currentPassword: string, newPassword: string) => Promise<Result>;
  refreshUser: () => Promise<void>;
  can: (permission: Permission) => boolean;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const isAdmin = user?.role === "Administrador";

  const remember = (next: AppUser | null) => {
    if (next) window.localStorage.setItem(USER_KEY, JSON.stringify(next));
    else {
      window.localStorage.removeItem(USER_KEY);
      setAccessToken(null);
    }
    setUser(next);
  };

  const refreshUser = async () => {
    if (!getAccessToken()) return;
    try {
      remember(await api.get<AppUser>("/api/auth/me"));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) remember(null);
    }
  };

  useEffect(() => {
    // Old versions kept users and passwords in the browser; they are not used any more.
    ["modah:auth-users", "modah:auth-session", "modah:auth-recovery-code"].forEach((key) =>
      window.localStorage.removeItem(key),
    );
    setUser(cachedUser());
    void refreshUser();
    const expired = () => remember(null);
    window.addEventListener(SESSION_EXPIRED_EVENT, expired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, expired);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      user,
      isAdmin,
      refreshUser,
      login: async (login, password) => {
        try {
          const response = await api.post<{ token: string; user: AppUser }>("/api/auth/login", {
            login: login.trim(),
            password,
          });
          setAccessToken(response.token);
          remember(response.user);
          return { ok: true };
        } catch (error) {
          return {
            ok: false,
            message: error instanceof Error ? error.message : "Não foi possível entrar.",
          };
        }
      },
      logout: () => {
        void api.post<void>("/api/auth/logout", {}).catch(() => {});
        remember(null);
      },
      changePassword: async (currentPassword, newPassword) => {
        try {
          await api.post<void>("/api/auth/password", { currentPassword, newPassword });
          return { ok: true };
        } catch (error) {
          return {
            ok: false,
            message: error instanceof Error ? error.message : "Não foi possível trocar a senha.",
          };
        }
      },
      can: (permission) => Boolean(user && (isAdmin || user.permissions.includes(permission))),
    }),
    // As funções só usam setters estáveis; recriar o valor quando o usuário muda é suficiente.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [user, isAdmin],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}
