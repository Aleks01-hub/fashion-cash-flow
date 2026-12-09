import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { LayoutDashboard, LogOut, Moon, ShoppingCart, Sun } from "lucide-react";
import { StoreProvider, useStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { AuthProvider, useAuth } from "@/lib/auth";
import { LoginScreen } from "@/components/LoginScreen";
import { MobileApp } from "@/components/mobile/MobileApp";
import { DesktopPanel } from "@/components/desktop/DesktopPanel";

export const Route = createFileRoute("/")({
  component: Index,
});

function Index() {
  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  );
}

function BusinessName() {
  const { settings } = useStore();
  return <h1 className="truncate text-sm font-bold">{settings.businessName}</h1>;
}

function AuthenticatedApp() {
  const { user, logout } = useAuth();
  const { dark, setTheme } = useTheme();
  // Quem tem a Gestão pode alternar para a tela de venda, que é a melhor no celular.
  const [selling, setSelling] = useState(false);

  if (!user) return <LoginScreen />;

  const desktopAllowed = user.accessMode === "gestao";
  const mobileAllowed = user.accessMode === "vendedor" || selling;
  const button =
    "grid h-9 w-9 place-items-center rounded-full border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground";

  return (
    <StoreProvider>
      <div className="min-h-screen bg-background text-foreground">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-card/90 px-4 backdrop-blur">
          <div className="flex min-w-0 items-center gap-2">
            <img src="/favicon.svg" alt="" className="h-8 w-8 shrink-0" />
            <div className="min-w-0">
              <BusinessName />
              <p className="truncate text-[11px] text-muted-foreground">
                {user.name} · {mobileAllowed ? "Vendas" : "Gestão"}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {desktopAllowed && (
              <button
                onClick={() => setSelling(!selling)}
                className={button}
                aria-label={selling ? "Voltar para a Gestão" : "Abrir tela de venda"}
                title={selling ? "Gestão" : "Tela de venda"}
              >
                {selling ? (
                  <LayoutDashboard className="h-4 w-4" />
                ) : (
                  <ShoppingCart className="h-4 w-4" />
                )}
              </button>
            )}
            <button
              onClick={() => setTheme(dark ? "light" : "dark")}
              aria-label="Alternar tema"
              className={button}
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            <button onClick={logout} className={button} aria-label="Sair" title="Sair">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>
        {mobileAllowed ? (
          <MobileApp />
        ) : desktopAllowed ? (
          <DesktopPanel />
        ) : (
          <main className="grid min-h-[80vh] place-items-center p-6">
            <div className="max-w-md text-center">
              <h2 className="text-xl font-bold">Acesso não configurado</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Seu usuário ainda não recebeu uma tela de acesso. Peça ao administrador para ajustar
                suas permissões.
              </p>
            </div>
          </main>
        )}
      </div>
    </StoreProvider>
  );
}
