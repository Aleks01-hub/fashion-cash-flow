import { useState } from "react";
import { LockKeyhole, LogIn, UserCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";

export function LoginScreen() {
  const { login } = useAuth();
  const [loginValue, setLoginValue] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [help, setHelp] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setBusy(true);
    const result = await login(loginValue, password);
    setBusy(false);
    if (!result.ok) setError(result.message || "Login ou senha inválidos.");
  };

  return (
    <main className="grid min-h-screen place-items-center bg-[radial-gradient(60rem_30rem_at_50%_-10%,color-mix(in_oklab,var(--primary)_14%,transparent),transparent)] bg-background px-4 py-6">
      <form onSubmit={submit} className="card-elevated w-full max-w-md rounded-3xl p-6 sm:p-8">
        <div className="mb-8 text-center">
          <img src="/favicon.svg" alt="" className="mx-auto h-14 w-14" />
          <h1 className="mt-4 text-2xl font-black">Caixa Central</h1>
          <p className="mt-1 text-sm text-muted-foreground">Entre para acessar o sistema.</p>
        </div>
        <div className="space-y-4">
          <div>
            <Label htmlFor="login">Login</Label>
            <div className="relative mt-1">
              <UserCircle className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="login"
                autoFocus
                autoComplete="username"
                autoCapitalize="none"
                value={loginValue}
                onChange={(e) => setLoginValue(e.target.value)}
                className="h-11 pl-9"
                placeholder="Seu login"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="password">Senha</Label>
            <div className="relative mt-1">
              <LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-11 pl-9"
                placeholder="Sua senha"
              />
            </div>
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-danger/10 p-3 text-sm text-danger">
              {error}
            </p>
          )}
          <Button
            className="w-full"
            size="lg"
            type="submit"
            disabled={busy || !loginValue.trim() || !password}
          >
            <LogIn className="h-4 w-4" />
            {busy ? "Entrando..." : "Entrar"}
          </Button>
          <button
            type="button"
            className="mx-auto block text-sm font-medium text-primary hover:underline"
            onClick={() => setHelp(!help)}
          >
            Primeiro acesso ou senha esquecida?
          </button>
          {help && (
            <div className="space-y-2 rounded-xl bg-muted p-3 text-xs text-muted-foreground">
              <p>
                <b>Primeiro acesso:</b> login <b>admin</b> e a senha definida em{" "}
                <b>INITIAL_ADMIN_PASSWORD</b>, no arquivo .env do computador da loja.
              </p>
              <p>
                <b>Vendedor sem a senha:</b> peça ao administrador para criar uma nova em
                Configurações → Usuários.
              </p>
              <p>
                <b>Administrador sem a senha:</b> no .env, acrescente RESET_ADMIN_PASSWORD com a
                nova senha, reinicie o sistema, entre e apague essa linha.
              </p>
            </div>
          )}
        </div>
      </form>
    </main>
  );
}
