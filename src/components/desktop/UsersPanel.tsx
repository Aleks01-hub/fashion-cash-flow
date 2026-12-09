import { useCallback, useEffect, useState } from "react";
import { Pencil, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { type AccessMode, type AppUser, type Permission, type Role, useAuth } from "@/lib/auth";

const ROLES: Role[] = ["Administrador", "Gerente", "Vendedor", "Caixa"];
const PERMISSIONS: Record<AccessMode, Array<[Permission, string]>> = {
  gestao: [
    ["dashboard", "Dashboard"],
    ["clientes", "Clientes e fichas"],
    ["vendas", "Editar, trocar e cancelar vendas"],
    ["produtos", "Produtos"],
    ["gestao", "Caixa, compras e relatórios"],
    ["reservas", "Reservas"],
    ["configuracoes", "Configurações"],
  ],
  vendedor: [
    ["clientes", "Clientes e fichas"],
    ["estoque", "Estoque"],
    ["reservas", "Reservas"],
    ["vendas", "Editar, trocar e cancelar vendas"],
  ],
};
const emptyForm = {
  name: "",
  login: "",
  password: "",
  role: "Vendedor" as Role,
  accessMode: "vendedor" as AccessMode,
  permissions: ["clientes", "estoque", "reservas"] as Permission[],
  active: true,
};

export function UsersPanel() {
  const { user: me, refreshUser } = useAuth();
  const [users, setUsers] = useState<AppUser[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);

  const fail = (error: unknown) =>
    toast.error(error instanceof Error ? error.message : "Não foi possível concluir.");
  const load = useCallback(() => api.get<AppUser[]>("/api/users").then(setUsers).catch(fail), []);
  useEffect(() => {
    void load();
  }, [load]);

  const reset = () => {
    setEditingId(null);
    setForm(emptyForm);
  };
  const edit = (u: AppUser) => {
    setEditingId(u.id);
    setForm({
      name: u.name,
      login: u.login,
      password: "",
      role: u.role,
      accessMode: u.accessMode,
      permissions: u.permissions,
      active: u.active,
    });
  };
  const toggle = (permission: Permission) =>
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(permission)
        ? f.permissions.filter((p) => p !== permission)
        : [...f.permissions, permission],
    }));

  const save = async () => {
    try {
      if (editingId) await api.put("/api/users/" + editingId, form);
      else await api.post("/api/users", form);
      toast.success(editingId ? "Usuário atualizado." : "Usuário criado.");
      if (editingId === me?.id) await refreshUser();
      reset();
      await load();
    } catch (error) {
      fail(error);
    }
  };
  const remove = async (u: AppUser) => {
    if (!window.confirm(`Excluir o usuário ${u.name}?`)) return;
    try {
      await api.delete("/api/users/" + u.id);
      await load();
    } catch (error) {
      fail(error);
    }
  };

  const select = "mt-1 h-10 w-full rounded-md border bg-background px-3";
  return (
    <section className="card-elevated rounded-2xl p-4 sm:p-5">
      <div className="mb-5 flex items-center gap-3">
        <Users className="h-5 w-5 text-primary" />
        <div>
          <h2 className="font-bold">Usuários e permissões</h2>
          <p className="text-sm text-muted-foreground">
            Cada pessoa entra com o próprio login, no computador ou no celular.
          </p>
        </div>
      </div>
      <div className="rounded-2xl border p-4">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold">{editingId ? "Editar usuário" : "Novo usuário"}</h3>
          {editingId && (
            <Button variant="ghost" size="sm" onClick={reset}>
              Cancelar
            </Button>
          )}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <div>
            <Label>Nome</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <Label>Login</Label>
            <Input
              autoCapitalize="none"
              autoComplete="off"
              value={form.login}
              onChange={(e) => setForm({ ...form, login: e.target.value })}
            />
          </div>
          <div>
            <Label>{editingId ? "Nova senha (opcional)" : "Senha (mínimo 6)"}</Label>
            <Input
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
          <div>
            <Label>Perfil</Label>
            <select
              className={select}
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value as Role })}
            >
              {ROLES.map((role) => (
                <option key={role}>{role}</option>
              ))}
            </select>
          </div>
          <div>
            <Label>Tela de acesso</Label>
            <select
              className={select}
              value={form.accessMode}
              onChange={(e) => {
                const accessMode = e.target.value as AccessMode;
                setForm({
                  ...form,
                  accessMode,
                  permissions:
                    accessMode === "gestao"
                      ? ["dashboard", "clientes", "vendas", "produtos", "gestao"]
                      : ["clientes", "estoque", "reservas"],
                });
              }}
            >
              <option value="vendedor">Vendedor · celular</option>
              <option value="gestao">Gestão · computador</option>
            </select>
          </div>
          <label className="flex items-center justify-between rounded-xl border p-3 text-sm">
            <span>Usuário ativo</span>
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
            />
          </label>
        </div>
        <div className="mt-4">
          <p className="mb-2 text-sm font-semibold">Permissões</p>
          {form.role === "Administrador" ? (
            <p className="text-sm text-muted-foreground">Administrador pode fazer tudo.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {PERMISSIONS[form.accessMode].map(([id, label]) => (
                <label key={id} className="flex items-center gap-2 rounded-xl border p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={form.permissions.includes(id)}
                    onChange={() => toggle(id)}
                  />
                  {label}
                </label>
              ))}
            </div>
          )}
        </div>
        <Button
          className="mt-4 w-full sm:w-auto"
          onClick={save}
          disabled={
            !form.name.trim() || !form.login.trim() || (!editingId && form.password.length < 6)
          }
        >
          {editingId ? (
            <>
              <Pencil className="h-4 w-4" />
              Salvar usuário
            </>
          ) : (
            <>
              <UserPlus className="h-4 w-4" />
              Criar usuário
            </>
          )}
        </Button>
      </div>
      <div className="mt-4 space-y-2">
        {users.map((u) => (
          <div
            key={u.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"
          >
            <div className="min-w-0">
              <p className="font-medium">
                {u.name} <span className="text-xs text-muted-foreground">(@{u.login})</span>
              </p>
              <p className="text-xs text-muted-foreground">
                {u.role} · {u.accessMode === "gestao" ? "Gestão" : "Vendedor"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={
                  "rounded-full px-2.5 py-1 text-xs " +
                  (u.active ? "bg-success/15 text-success" : "bg-muted text-muted-foreground")
                }
              >
                {u.active ? "Ativo" : "Inativo"}
              </span>
              <Button size="sm" variant="outline" onClick={() => edit(u)}>
                <Pencil className="h-4 w-4" />
                Editar
              </Button>
              {u.id !== me?.id && (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={"Excluir " + u.name}
                  onClick={() => remove(u)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
