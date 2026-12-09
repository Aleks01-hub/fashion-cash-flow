import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useStore } from "@/lib/store";
import { dateTime } from "@/lib/format";

export function StockTab() {
  const { products, restock } = useStore();
  const [filter, setFilter] = useState("");
  const low = products.filter((p) => p.variations.reduce((n, v) => n + v.qty, 0) <= p.minStock);
  const rows = products.filter((p) => p.name.toLowerCase().includes(filter.toLowerCase()));
  const enter = (productId: string, color: string, size: string) => {
    const quantity = Math.floor(
      Number(window.prompt(`Quantas peças ${color} ${size} chegaram?`)) || 0,
    );
    if (quantity > 0) restock(productId, color, size, quantity);
  };

  return (
    <section className="card-elevated rounded-2xl p-4">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Input
          className="w-full sm:w-72"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Buscar produto..."
        />
        <div className="rounded-xl bg-danger/10 px-3 py-2 text-sm font-semibold text-danger">
          {low.length} com estoque baixo
        </div>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Produto</TableHead>
            <TableHead className="hidden sm:table-cell">Variação</TableHead>
            <TableHead>Estoque</TableHead>
            <TableHead className="hidden sm:table-cell">Mínimo</TableHead>
            <TableHead>Ação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.flatMap((p) =>
            p.variations.map((v) => (
              <TableRow key={p.id + v.color + v.size}>
                <TableCell>
                  {p.name}
                  <span className="block text-xs text-muted-foreground sm:hidden">
                    {v.color} / {v.size}
                  </span>
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  {v.color} / {v.size}
                </TableCell>
                <TableCell className={v.qty <= p.minStock ? "font-bold text-danger" : ""}>
                  {v.qty}
                </TableCell>
                <TableCell className="hidden sm:table-cell">{p.minStock}</TableCell>
                <TableCell>
                  <Button size="sm" variant="outline" onClick={() => enter(p.id, v.color, v.size)}>
                    <Plus className="h-3 w-3" /> Entrada
                  </Button>
                </TableCell>
              </TableRow>
            )),
          )}
        </TableBody>
      </Table>
      {rows.length === 0 && (
        <p className="py-8 text-center text-sm text-muted-foreground">Nenhum produto cadastrado.</p>
      )}
    </section>
  );
}

export function StockMovementsTab() {
  const { stockMovements } = useStore();
  const [filter, setFilter] = useState("");
  const rows = stockMovements
    .filter(
      (m) =>
        !filter ||
        [m.productName, m.color, m.size, m.type, m.note]
          .join(" ")
          .toLowerCase()
          .includes(filter.toLowerCase()),
    )
    .slice(0, 200);

  return (
    <section className="card-elevated rounded-2xl p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-bold">Histórico de movimentações</h2>
          <p className="text-sm text-muted-foreground">
            Entradas, vendas, trocas, reservas e ajustes.
          </p>
        </div>
        <Input
          className="w-full sm:w-72"
          placeholder="Filtrar..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Data</TableHead>
            <TableHead className="hidden md:table-cell">Tipo</TableHead>
            <TableHead>Produto</TableHead>
            <TableHead className="hidden md:table-cell">Variação</TableHead>
            <TableHead>Qtd.</TableHead>
            <TableHead className="hidden md:table-cell">Observação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((m) => (
            <TableRow key={m.id}>
              <TableCell>
                {dateTime(m.date)}
                <span className="block text-xs text-muted-foreground md:hidden">{m.type}</span>
              </TableCell>
              <TableCell className="hidden md:table-cell">{m.type}</TableCell>
              <TableCell>
                {m.productName}
                <span className="block text-xs text-muted-foreground md:hidden">
                  {m.color}/{m.size}
                </span>
              </TableCell>
              <TableCell className="hidden md:table-cell">
                {m.color}/{m.size}
              </TableCell>
              <TableCell
                className={
                  m.quantity < 0 ? "font-semibold text-danger" : "font-semibold text-success"
                }
              >
                {m.quantity > 0 ? "+" + m.quantity : m.quantity}
              </TableCell>
              <TableCell className="hidden md:table-cell">{m.note}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {rows.length === 0 && (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Nenhuma movimentação encontrada.
        </p>
      )}
    </section>
  );
}
