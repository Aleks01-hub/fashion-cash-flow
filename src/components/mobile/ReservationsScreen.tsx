import { useMemo, useState } from "react";
import { PackagePlus, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusBadge } from "@/components/StatusBadge";
import { useStore } from "@/lib/store";
import type { Reservation } from "@/lib/mock-data";
import { brl, dateOnly, localDay, parseMoney } from "@/lib/format";
import { reservationItems, variationId } from "@/lib/reservations";

type Kind = Reservation["kind"];
const KIND_LABEL: Record<Kind, string> = { reserva: "reserva", bag: "condicional" };
const METHODS = ["Pix", "Dinheiro", "Cartão Débito", "Cartão Crédito", "Ficha (AV)"];
const selectClass = "mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm";

export function ReservationsScreen({ embedded = false }: { embedded?: boolean }) {
  const { reservations, returnReservation } = useStore();
  const [creating, setCreating] = useState<Kind | null>(null);
  const [selling, setSelling] = useState<Reservation | null>(null);

  const list = (kind: Kind) => {
    const open = reservations.filter((r) => r.kind === kind && r.status === "aberta");
    const closed = reservations
      .filter((r) => r.kind === kind && r.status !== "aberta")
      .slice(0, 20);
    return (
      <>
        <Button className="w-full" onClick={() => setCreating(kind)}>
          <Plus className="h-4 w-4" /> Nova {KIND_LABEL[kind]}
        </Button>
        {open.map((r) => (
          <div key={r.id} className="card-elevated space-y-3 rounded-2xl p-4">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">{r.customerName}</p>
                {reservationItems(r).map((i) => (
                  <p
                    key={variationId(i.productId, i.color, i.size)}
                    className="text-xs text-muted-foreground"
                  >
                    {i.quantity}x {i.productName} · {i.color} {i.size}
                  </p>
                ))}
                {r.notes && <p className="text-xs">{r.notes}</p>}
                <p className="mt-1 text-sm font-semibold">{brl(r.value)}</p>
              </div>
              <StatusBadge
                tone={r.until < localDay() ? "danger" : kind === "reserva" ? "primary" : "warning"}
              >
                até {dateOnly(r.until)}
              </StatusBadge>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (window.confirm(`Devolver ao estoque as peças de ${r.customerName}?`))
                    void returnReservation(r.id);
                }}
              >
                Devolveu tudo
              </Button>
              <Button size="sm" onClick={() => setSelling(r)}>
                Vender
              </Button>
            </div>
          </div>
        ))}
        {open.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhuma {KIND_LABEL[kind]} em aberto.</p>
        )}
        {closed.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">
              Encerradas ({closed.length})
            </summary>
            <ul className="mt-2 space-y-2">
              {closed.map((r) => (
                <li key={r.id} className="flex justify-between gap-3 rounded-xl bg-muted p-3">
                  <span className="min-w-0 truncate">
                    {r.customerName} · {brl(r.value)}
                  </span>
                  <span className="shrink-0 text-muted-foreground">
                    {r.status === "vendida" ? "Vendida" : "Devolvida"}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </>
    );
  };

  return (
    <div className={embedded ? "space-y-4" : "space-y-4 px-4 pb-28 pt-4"}>
      <h1 className="text-xl font-bold">Reservas e condicionais</h1>
      <Tabs defaultValue="reserva">
        <TabsList className="w-full">
          <TabsTrigger value="reserva" className="flex-1 text-xs">
            Reservas
          </TabsTrigger>
          <TabsTrigger value="bag" className="flex-1 text-xs">
            Condicionais
          </TabsTrigger>
          <TabsTrigger value="repor" className="flex-1 text-xs">
            Repor estoque
          </TabsTrigger>
        </TabsList>
        <TabsContent value="reserva" className="mt-3 space-y-3">
          {list("reserva")}
        </TabsContent>
        <TabsContent value="bag" className="mt-3 space-y-3">
          {list("bag")}
        </TabsContent>
        <TabsContent value="repor" className="mt-3 space-y-3">
          <Restock />
        </TabsContent>
      </Tabs>

      <Dialog open={!!creating} onOpenChange={(open) => !open && setCreating(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nova {creating ? KIND_LABEL[creating] : ""}</DialogTitle>
          </DialogHeader>
          {creating && <ReservationForm kind={creating} onDone={() => setCreating(null)} />}
        </DialogContent>
      </Dialog>
      <Dialog open={!!selling} onOpenChange={(open) => !open && setSelling(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Vender · {selling?.customerName}</DialogTitle>
          </DialogHeader>
          {selling && <SellForm reservation={selling} onDone={() => setSelling(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ReservationForm({ kind, onDone }: { kind: Kind; onDone: () => void }) {
  const { products, customers, createReservation } = useStore();
  const [customerId, setCustomerId] = useState("");
  const [name, setName] = useState("");
  const [until, setUntil] = useState(() =>
    localDay(new Date(Date.now() + (kind === "bag" ? 2 : 3) * 864e5)),
  );
  const [notes, setNotes] = useState("");
  const [productId, setProductId] = useState("");
  const [variation, setVariation] = useState("");
  const [items, setItems] = useState<
    Array<{ productId: string; color: string; size: string; quantity: number; label: string }>
  >([]);
  const [saving, setSaving] = useState(false);

  const product = products.find((p) => p.id === productId);
  const used = (id: string, color: string, size: string) =>
    items.find((i) => i.productId === id && i.color === color && i.size === size)?.quantity ?? 0;
  const customerName = customers.find((c) => c.id === customerId)?.name ?? name.trim();
  const ready = !!customerName && items.length > 0 && !!until && !saving;

  const add = () => {
    const chosen = product?.variations.find((v) => `${v.color}|${v.size}` === variation);
    if (!product || !chosen || chosen.qty - used(product.id, chosen.color, chosen.size) < 1) return;
    setItems((current) => {
      const same = (i: (typeof current)[number]) =>
        i.productId === product.id && i.color === chosen.color && i.size === chosen.size;
      return current.some(same)
        ? current.map((i) => (same(i) ? { ...i, quantity: i.quantity + 1 } : i))
        : [
            ...current,
            {
              productId: product.id,
              color: chosen.color,
              size: chosen.size,
              quantity: 1,
              label: `${product.name} · ${chosen.color} ${chosen.size}`,
            },
          ];
    });
  };

  const save = async () => {
    if (!ready) return;
    setSaving(true);
    const ok = await createReservation({
      kind,
      customerId: customerId || null,
      customerName,
      until,
      notes: notes.trim(),
      items: items.map(({ productId, color, size, quantity }) => ({
        productId,
        color,
        size,
        quantity,
      })),
    });
    setSaving(false);
    if (ok) onDone();
  };

  return (
    <div className="space-y-3">
      <div>
        <Label>Cliente cadastrado</Label>
        <select
          className={selectClass}
          value={customerId}
          onChange={(e) => setCustomerId(e.target.value)}
        >
          <option value="">Não cadastrado</option>
          {customers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      {!customerId && (
        <div>
          <Label>Nome da pessoa</Label>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </div>
      )}
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end">
        <div>
          <Label>Produto</Label>
          <select
            className={selectClass}
            value={productId}
            onChange={(e) => {
              setProductId(e.target.value);
              setVariation("");
            }}
          >
            <option value="">Selecione...</option>
            {products
              .filter((p) => !p.details?.inactive)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </div>
        <div>
          <Label>Cor / tamanho</Label>
          <select
            className={selectClass}
            value={variation}
            onChange={(e) => setVariation(e.target.value)}
            disabled={!product}
          >
            <option value="">Selecione...</option>
            {product?.variations
              .filter((v) => v.qty > 0)
              .map((v) => (
                <option key={`${v.color}|${v.size}`} value={`${v.color}|${v.size}`}>
                  {v.color} {v.size} ({v.qty})
                </option>
              ))}
          </select>
        </div>
        <Button type="button" variant="outline" onClick={add} disabled={!variation}>
          <Plus className="h-4 w-4" /> Peça
        </Button>
      </div>
      {items.map((item) => (
        <div
          key={variationId(item.productId, item.color, item.size)}
          className="flex items-center justify-between gap-2 rounded-xl bg-muted p-2 text-sm"
        >
          <span className="min-w-0 truncate">
            {item.quantity}x {item.label}
          </span>
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Tirar peça"
            onClick={() => setItems((current) => current.filter((x) => x !== item))}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <Label>Vale até</Label>
          <Input
            type="date"
            min={localDay()}
            value={until}
            onChange={(e) => setUntil(e.target.value)}
          />
        </div>
        <div>
          <Label>Observação</Label>
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </div>
      <Button className="w-full" disabled={!ready} onClick={save}>
        Salvar e separar as peças
      </Button>
    </div>
  );
}

function SellForm({ reservation, onDone }: { reservation: Reservation; onDone: () => void }) {
  const { sellReservation } = useStore();
  const items = useMemo(() => reservationItems(reservation), [reservation]);
  const [kept, setKept] = useState<Record<string, number>>(() =>
    Object.fromEntries(items.map((i) => [variationId(i.productId, i.color, i.size), i.quantity])),
  );
  const [method, setMethod] = useState("Pix");
  const [entry, setEntry] = useState("");
  const [entryMethod, setEntryMethod] = useState("Pix");
  const [dueDate, setDueDate] = useState("");
  const [saving, setSaving] = useState(false);

  const count = (i: (typeof items)[number]) => kept[variationId(i.productId, i.color, i.size)] ?? 0;
  const total = items.reduce((sum, i) => sum + i.unitPrice * count(i), 0);
  const onFicha = method === "Ficha (AV)";
  const paid = Math.min(total, Math.max(0, parseMoney(entry)));
  const ready = total > 0 && !saving && !(onFicha && !reservation.customerId);

  const sell = async () => {
    if (!ready) return;
    setSaving(true);
    const ok = await sellReservation(reservation.id, {
      paymentMethod: method,
      amountPaid: onFicha ? paid : total,
      dueDate: onFicha ? dueDate || null : null,
      entryMethod: onFicha && paid > 0 ? entryMethod : null,
      items: items.map((i) => ({
        productId: i.productId,
        color: i.color,
        size: i.size,
        quantity: count(i),
      })),
    });
    setSaving(false);
    if (ok) onDone();
  };

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Quantas peças ficaram com a pessoa? O restante volta ao estoque.
      </p>
      {items.map((i) => (
        <div
          key={variationId(i.productId, i.color, i.size)}
          className="flex items-center justify-between gap-3 rounded-xl bg-muted p-3 text-sm"
        >
          <span className="min-w-0">
            {i.productName} · {i.color} {i.size}
            <span className="block text-xs text-muted-foreground">{brl(i.unitPrice)} cada</span>
          </span>
          <select
            aria-label={`Quantidade vendida de ${i.productName}`}
            className="h-10 w-20 shrink-0 rounded-md border bg-background px-2"
            value={count(i)}
            onChange={(e) =>
              setKept({
                ...kept,
                [variationId(i.productId, i.color, i.size)]: Number(e.target.value),
              })
            }
          >
            {Array.from({ length: i.quantity + 1 }, (_, n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
      ))}
      <div>
        <Label>Forma de pagamento</Label>
        <select className={selectClass} value={method} onChange={(e) => setMethod(e.target.value)}>
          {METHODS.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </div>
      {onFicha && !reservation.customerId && (
        <p className="rounded-lg bg-warning/15 p-2 text-xs">
          Para vender na ficha, a reserva precisa ser de um cliente cadastrado.
        </p>
      )}
      {onFicha && (
        <div className="grid gap-2 sm:grid-cols-2">
          <div>
            <Label>Entrada</Label>
            <Input
              inputMode="decimal"
              placeholder="0,00"
              value={entry}
              onChange={(e) => setEntry(e.target.value)}
            />
          </div>
          <div>
            <Label>Vencimento</Label>
            <Input
              type="date"
              min={localDay()}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
          {paid > 0 && (
            <div className="sm:col-span-2">
              <Label>Como a entrada foi paga</Label>
              <select
                className={selectClass}
                value={entryMethod}
                onChange={(e) => setEntryMethod(e.target.value)}
              >
                {METHODS.slice(0, 4).map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
      <Button className="w-full" disabled={!ready} onClick={sell}>
        Finalizar venda · {brl(total)}
      </Button>
    </div>
  );
}

/** Lista de compras: o que está no mínimo, com entrada direta quando a mercadoria chega. */
function Restock() {
  const { products, restock } = useStore();
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const low = products
    .filter((p) => !p.details?.inactive)
    .flatMap((p) =>
      p.variations
        .filter((v) => v.qty <= p.minStock)
        .map((v) => ({ product: p, ...v, key: variationId(p.id, v.color, v.size) })),
    );

  if (low.length === 0)
    return <p className="text-sm text-muted-foreground">Nenhuma peça no estoque mínimo.</p>;
  return (
    <>
      <p className="text-sm text-muted-foreground">
        Peças no mínimo. Quando chegarem, informe a quantidade e dê entrada.
      </p>
      {low.map((l) => {
        const quantity = Math.floor(Number(quantities[l.key]) || 0);
        return (
          <div key={l.key} className="card-elevated space-y-2 rounded-2xl p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">{l.product.name}</p>
                <p className="text-xs text-muted-foreground">
                  {l.color} · {l.size} — mínimo {l.product.minStock}
                </p>
              </div>
              <StatusBadge tone={l.qty === 0 ? "danger" : "warning"}>{l.qty} un</StatusBadge>
            </div>
            <div className="flex gap-2">
              <Input
                type="number"
                min="1"
                inputMode="numeric"
                placeholder="Quantidade que chegou"
                value={quantities[l.key] ?? ""}
                onChange={(e) => setQuantities({ ...quantities, [l.key]: e.target.value })}
              />
              <Button
                variant="outline"
                disabled={quantity < 1}
                onClick={() => {
                  restock(l.product.id, l.color, l.size, quantity);
                  setQuantities({ ...quantities, [l.key]: "" });
                }}
              >
                <PackagePlus className="h-4 w-4" /> Entrada
              </Button>
            </div>
          </div>
        );
      })}
    </>
  );
}
