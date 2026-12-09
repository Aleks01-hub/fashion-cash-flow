import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { brl, dateTime, parseMoney } from "@/lib/format";
import { useResource } from "@/lib/use-resource";

type CashView = {
  id: string;
  openedAt: string;
  openedBy: string;
  opening: number;
  closedAt: string | null;
  closedBy: string | null;
  counted: number | null;
  difference: number | null;
  cashSales: number;
  fichaReceipts: number;
  additions: number;
  withdrawals: number;
  expected: number;
  byMethod: Record<string, number>;
  movements: Array<{
    id: string;
    date: string;
    type: "sangria" | "suprimento";
    amount: number;
    note: string;
    userName: string;
  }>;
};

export function CashTab() {
  const { data, loading, run } = useResource<{ current: CashView | null; history: CashView[] }>(
    "/api/cash",
    { current: null, history: [] },
  );
  const [opening, setOpening] = useState("");
  const [counted, setCounted] = useState("");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const cash = data.current;

  const move = async (type: "sangria" | "suprimento") => {
    const value = parseMoney(amount);
    if (value <= 0) return;
    if (
      await run(() => api.post("/api/cash/movements", { type, amount: value, note: note.trim() }))
    ) {
      setAmount("");
      setNote("");
    }
  };

  const close = async () => {
    if (!counted.trim()) return;
    if (!window.confirm("Fechar o caixa agora?")) return;
    if (await run(() => api.post("/api/cash/close", { counted: parseMoney(counted) })))
      setCounted("");
  };

  return (
    <div className="space-y-4">
      <section className="card-elevated space-y-5 rounded-2xl p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-bold">Caixa</h2>
            <p className="text-sm text-muted-foreground">
              {cash
                ? `Aberto em ${dateTime(cash.openedAt)} por ${cash.openedBy}`
                : "Abra o caixa no começo do dia e feche ao encerrar."}
            </p>
          </div>
          <span
            className={
              "shrink-0 rounded-full px-3 py-1 text-xs font-semibold " +
              (cash ? "bg-success/15 text-success" : "bg-muted")
            }
          >
            {cash ? "Aberto" : "Fechado"}
          </span>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : !cash ? (
          <form
            className="flex max-w-sm gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => api.post("/api/cash/open", { opening: parseMoney(opening) })).then(
                (ok) => ok && setOpening(""),
              );
            }}
          >
            <Input
              inputMode="decimal"
              placeholder="Troco inicial (R$)"
              value={opening}
              onChange={(e) => setOpening(e.target.value)}
            />
            <Button type="submit">Abrir caixa</Button>
          </form>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              {[
                ["Troco inicial", cash.opening],
                ["Vendas em dinheiro", cash.cashSales],
                ["Fichas em dinheiro", cash.fichaReceipts],
                ["Suprimentos", cash.additions],
                ["Sangrias", cash.withdrawals],
                ["Esperado na gaveta", cash.expected],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-muted p-3">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <b className="text-lg">{brl(Number(value))}</b>
                </div>
              ))}
            </div>

            <div className="space-y-2 rounded-xl border p-4">
              <h3 className="font-semibold">Sangria ou suprimento</h3>
              <div className="grid gap-2 sm:grid-cols-[9rem_minmax(0,1fr)_auto_auto]">
                <Input
                  inputMode="decimal"
                  placeholder="Valor (R$)"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                />
                <Input
                  placeholder="Motivo"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <Button
                  variant="outline"
                  disabled={parseMoney(amount) <= 0}
                  onClick={() => move("sangria")}
                >
                  Tirar (sangria)
                </Button>
                <Button
                  variant="outline"
                  disabled={parseMoney(amount) <= 0}
                  onClick={() => move("suprimento")}
                >
                  Colocar (suprimento)
                </Button>
              </div>
              {cash.movements.map((m) => (
                <div key={m.id} className="flex justify-between gap-3 text-sm">
                  <span className="min-w-0">
                    {dateTime(m.date)} · {m.type === "sangria" ? "Sangria" : "Suprimento"}
                    {m.note && ` · ${m.note}`} · {m.userName}
                  </span>
                  <b
                    className={
                      "shrink-0 " + (m.type === "sangria" ? "text-danger" : "text-success")
                    }
                  >
                    {brl(m.amount)}
                  </b>
                </div>
              ))}
            </div>

            <div className="rounded-xl border p-4">
              <h3 className="mb-3 font-semibold">Vendas deste caixa por forma de pagamento</h3>
              {Object.keys(cash.byMethod).length === 0 && (
                <p className="text-sm text-muted-foreground">Nenhuma venda ainda.</p>
              )}
              {Object.entries(cash.byMethod).map(([method, value]) => (
                <div key={method} className="flex justify-between text-sm">
                  <span>{method}</span>
                  <b>{brl(value)}</b>
                </div>
              ))}
            </div>

            <div className="space-y-2">
              <Label htmlFor="counted">Dinheiro contado na gaveta</Label>
              <div className="flex max-w-md gap-2">
                <Input
                  id="counted"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={counted}
                  onChange={(e) => setCounted(e.target.value)}
                />
                <Button disabled={!counted.trim()} onClick={close}>
                  Fechar caixa
                </Button>
              </div>
              {counted.trim() && (
                <p className="text-sm text-muted-foreground">
                  Diferença: {brl(parseMoney(counted) - cash.expected)}
                </p>
              )}
            </div>
          </>
        )}
      </section>

      {data.history.length > 0 && (
        <section className="card-elevated rounded-2xl p-4">
          <h3 className="mb-3 font-bold">Fechamentos anteriores</h3>
          <div className="space-y-2">
            {data.history.map((c) => (
              <div key={c.id} className="rounded-xl bg-muted p-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span>
                    {dateTime(c.closedAt!)} · {c.closedBy}
                  </span>
                  <b
                    className={
                      c.difference! < 0 ? "text-danger" : c.difference! > 0 ? "text-success" : ""
                    }
                  >
                    {c.difference === 0 ? "Conferido" : `Diferença ${brl(c.difference!)}`}
                  </b>
                </div>
                <p className="text-xs text-muted-foreground">
                  Esperado {brl(c.expected)} · contado {brl(c.counted!)}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
