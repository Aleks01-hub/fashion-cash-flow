import { useEffect, useState } from "react";
import { DatabaseBackup, KeyRound, MessageCircle, Save, Settings } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth";
import type { StoreSettings } from "@/lib/settings";
import { useStore } from "@/lib/store";
import { useTheme, type Theme } from "@/lib/theme";
import { UsersPanel } from "./UsersPanel";

const MESSAGES = [
  ["compra", "Compra lançada na ficha"],
  ["pagamento", "Pagamento recebido"],
  ["parcelamento", "Parcelamento"],
  ["cobranca", "Cobrança (botão do painel)"],
] as const;
const selectClass = "mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm";

export function ProfileSettingsSection() {
  const { user, isAdmin, can } = useAuth();
  return (
    <div className="space-y-5">
      <MyAccess />
      {isAdmin && <UsersPanel />}
      {user && can("configuracoes") && <StoreSettingsForm />}
      <DeviceAndBackup />
    </div>
  );
}

function MyAccess() {
  const { user, changePassword } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [saving, setSaving] = useState(false);

  return (
    <section className="card-elevated rounded-2xl p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-3">
        <KeyRound className="h-5 w-5 shrink-0 text-primary" />
        <div>
          <h2 className="font-bold">Meu acesso</h2>
          <p className="text-sm text-muted-foreground">
            {user?.name} · login {user?.login} · {user?.role}
          </p>
        </div>
      </div>
      <form
        className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        onSubmit={async (event) => {
          event.preventDefault();
          setSaving(true);
          const result = await changePassword(current, next);
          setSaving(false);
          if (!result.ok) {
            toast.error(result.message ?? "Não foi possível trocar a senha.");
            return;
          }
          setCurrent("");
          setNext("");
          toast.success("Senha alterada. Os outros aparelhos precisarão entrar de novo.");
        }}
      >
        <div>
          <Label htmlFor="current-password">Senha atual</Label>
          <Input
            id="current-password"
            type="password"
            autoComplete="current-password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </div>
        <div>
          <Label htmlFor="new-password">Nova senha (mínimo 6)</Label>
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </div>
        <Button type="submit" disabled={!current || next.length < 6 || saving}>
          Trocar senha
        </Button>
      </form>
    </section>
  );
}

function StoreSettingsForm() {
  const { settings, saveSettings } = useStore();
  const [form, setForm] = useState<StoreSettings>(settings);
  const [stores, setStores] = useState(settings.stores.join("\n"));
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  // Mostra o que outro aparelho salvou, sem apagar o que está sendo digitado aqui.
  useEffect(() => {
    if (dirty) return;
    setForm(settings);
    setStores(settings.stores.join("\n"));
  }, [settings, dirty]);

  const change = (patch: Partial<StoreSettings>) => {
    setForm((f) => ({ ...f, ...patch }));
    setDirty(true);
  };
  const save = async () => {
    setSaving(true);
    const ok = await saveSettings({
      ...form,
      stores: stores
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
    });
    setSaving(false);
    if (!ok) return;
    setDirty(false);
    toast.success("Configurações salvas para todos os aparelhos.");
  };

  return (
    <>
      <section className="card-elevated rounded-2xl p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-3">
          <Settings className="h-5 w-5 shrink-0 text-primary" />
          <div>
            <h2 className="font-bold">Dados da loja</h2>
            <p className="text-sm text-muted-foreground">
              Valem para todos os computadores e celulares.
            </p>
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <Label>Nome da loja</Label>
            <Input
              value={form.businessName}
              onChange={(e) => change({ businessName: e.target.value })}
            />
          </div>
          <div>
            <Label>Prazo padrão da ficha (dias)</Label>
            <Input
              type="number"
              min="1"
              inputMode="numeric"
              value={form.defaultDueDays || ""}
              onChange={(e) => change({ defaultDueDays: Number(e.target.value) })}
            />
          </div>
          <div className="md:col-span-2">
            <Label>Unidades (uma por linha)</Label>
            <textarea
              className="mt-1 min-h-20 w-full rounded-md border bg-background px-3 py-2 text-sm"
              value={stores}
              onChange={(e) => {
                setStores(e.target.value);
                setDirty(true);
              }}
            />
          </div>
        </div>
      </section>

      <section className="card-elevated rounded-2xl p-4 sm:p-5">
        <div className="mb-4 flex items-center gap-3">
          <MessageCircle className="h-5 w-5 shrink-0 text-primary" />
          <div>
            <h2 className="font-bold">Mensagens de WhatsApp</h2>
            <p className="text-sm text-muted-foreground">
              A cobrança abre no seu WhatsApp. O envio automático é opcional e exige uma conta da
              API oficial no servidor.
            </p>
          </div>
        </div>
        <label className="mb-4 flex items-center justify-between gap-3 rounded-xl border p-3 text-sm">
          <span>Enviar mensagens automaticamente</span>
          <input
            type="checkbox"
            checked={form.whatsapp.enabled}
            onChange={(e) => change({ whatsapp: { ...form.whatsapp, enabled: e.target.checked } })}
          />
        </label>
        <div className="grid gap-3 md:grid-cols-2">
          {MESSAGES.map(([key, label]) => (
            <div key={key}>
              <Label>{label}</Label>
              <textarea
                className="mt-1 min-h-24 w-full rounded-md border bg-background px-3 py-2 text-sm"
                value={form.whatsapp[key]}
                onChange={(e) => change({ whatsapp: { ...form.whatsapp, [key]: e.target.value } })}
              />
            </div>
          ))}
        </div>
        <p className="mt-3 rounded-xl bg-muted p-3 text-xs text-muted-foreground">
          Você pode usar: {"{cliente}"}, {"{valor}"}, {"{saldo}"}, {"{parcelas}"}, {"{parcela}"} e{" "}
          {"{vencimento}"}.
        </p>
      </section>

      <Button className="w-full sm:w-auto" onClick={save} disabled={!dirty || saving}>
        <Save className="h-4 w-4" /> Salvar configurações
      </Button>
    </>
  );
}

function DeviceAndBackup() {
  const { settings, store, setStore } = useStore();
  const { theme, setTheme } = useTheme();
  return (
    <section className="card-elevated rounded-2xl p-4 sm:p-5">
      <h2 className="mb-4 font-bold">Este aparelho</h2>
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <Label>Unidade em que este aparelho vende</Label>
          <select className={selectClass} value={store} onChange={(e) => setStore(e.target.value)}>
            {settings.stores.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div>
          <Label>Aparência</Label>
          <select
            className={selectClass}
            value={theme}
            onChange={(e) => setTheme(e.target.value as Theme)}
          >
            <option value="system">Igual ao aparelho</option>
            <option value="light">Claro</option>
            <option value="dark">Escuro</option>
          </select>
        </div>
      </div>
      <p className="mt-4 flex gap-2 rounded-xl bg-muted p-3 text-xs text-muted-foreground">
        <DatabaseBackup className="h-4 w-4 shrink-0" />
        Os dados ficam no banco do computador da loja. Enquanto o sistema está ligado, uma cópia é
        feita todo dia na pasta backups do projeto. Leve essa pasta de tempos em tempos para um
        pendrive ou para a nuvem.
      </p>
    </section>
  );
}
