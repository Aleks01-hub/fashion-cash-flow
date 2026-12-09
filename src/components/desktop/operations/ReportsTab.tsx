import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useStore } from "@/lib/store";
import { brl, localDay } from "@/lib/format";

const DAY = 864e5;

export function ReportsTab() {
  const { sales, products } = useStore();
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");

  const filtered = sales.filter(
    (s) => (!start || localDay(s.date) >= start) && (!end || localDay(s.date) <= end),
  );
  const pieces = filtered.reduce((n, s) => n + s.items.reduce((a, i) => a + i.quantity, 0), 0);
  const revenue = filtered.reduce((n, s) => n + s.total, 0);
  const received = filtered.reduce((n, s) => n + Math.max(0, s.amountPaid - s.change), 0);
  const cost = filtered.reduce(
    (n, s) =>
      n +
      s.items.reduce(
        (a, i) => a + (products.find((p) => p.id === i.productId)?.details?.cost || 0) * i.quantity,
        0,
      ),
    0,
  );
  const customers = new Set(filtered.map((s) => s.customerId).filter(Boolean)).size;

  const inStock = (p: (typeof products)[number]) => p.variations.reduce((n, v) => n + v.qty, 0);
  const low = products.filter((p) => inStock(p) <= p.minStock);
  const lastSale = new Map<string, string>();
  for (const sale of sales) {
    for (const item of sale.items) {
      if ((lastSale.get(item.productId) ?? "") < sale.date) lastSale.set(item.productId, sale.date);
    }
  }
  const daysWithoutSale = (id: string) => {
    const last = lastSale.get(id);
    return last ? Math.floor((Date.now() - new Date(last).getTime()) / DAY) : null;
  };
  const stuck = products
    .filter((p) => inStock(p) > 0 && (daysWithoutSale(p.id) ?? Infinity) > 30)
    .sort((a, b) => (lastSale.get(a.id) ?? "").localeCompare(lastSale.get(b.id) ?? ""));

  return (
    <section className="space-y-4">
      <div className="card-elevated rounded-2xl p-4">
        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-end">
          <div>
            <Label>De</Label>
            <Input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </div>
          <div>
            <Label>Até</Label>
            <Input type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
          <Button
            variant="outline"
            onClick={() => {
              setStart(localDay());
              setEnd(localDay());
            }}
          >
            Hoje
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setStart("");
              setEnd("");
            }}
          >
            Todo o período
          </Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Faturamento", brl(revenue)],
          ["Recebido na venda", brl(received)],
          ["Custo estimado", brl(cost)],
          ["Lucro bruto", brl(revenue - cost)],
          ["Vendas", String(filtered.length)],
          ["Peças", String(pieces)],
          ["Clientes", String(customers)],
          ["Ticket médio", brl(filtered.length ? revenue / filtered.length : 0)],
        ].map(([label, value]) => (
          <div key={label} className="card-elevated rounded-2xl p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <b className="text-lg">{value}</b>
          </div>
        ))}
      </div>
      <div className="card-elevated rounded-2xl p-4">
        <h2 className="mb-3 font-bold">Estoque baixo</h2>
        {low.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhum produto abaixo do mínimo.</p>
        )}
        <ul className="space-y-2">
          {low.map((p) => (
            <li key={p.id} className="flex justify-between gap-3 rounded-xl bg-muted p-3 text-sm">
              <span>{p.name}</span>
              <b>{inStock(p)} un.</b>
            </li>
          ))}
        </ul>
      </div>
      <div className="card-elevated rounded-2xl p-4">
        <h2 className="mb-3 font-bold">Produtos parados há mais de 30 dias</h2>
        {stuck.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhum produto parado.</p>
        )}
        <ul className="space-y-2">
          {stuck.slice(0, 10).map((p) => (
            <li key={p.id} className="flex justify-between gap-3 rounded-xl bg-muted p-3 text-sm">
              <span>
                {p.name}
                <span className="ml-2 text-xs text-muted-foreground">
                  {daysWithoutSale(p.id) === null
                    ? "Nunca vendido"
                    : `${daysWithoutSale(p.id)} dias sem venda`}
                </span>
              </span>
              <b className="shrink-0">{inStock(p)} un.</b>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
