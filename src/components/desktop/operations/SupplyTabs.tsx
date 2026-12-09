import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { brl, dateOnly, parseMoney } from "@/lib/format";
import { importLocal } from "@/lib/import-local";
import { useStore } from "@/lib/store";
import { useResource } from "@/lib/use-resource";

type Supplier = { id: string; name: string; phone: string; contact: string };
type Line = {
  productId: string;
  productName: string;
  color: string;
  size: string;
  quantity: number;
  cost: number;
};
type Purchase = {
  id: string;
  date: string;
  supplier: string;
  total: number;
  notes: string;
  itemsJson: string;
};

const selectClass = "mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm";
const lines = (purchase: Purchase): Line[] => {
  try {
    return JSON.parse(purchase.itemsJson) as Line[];
  } catch {
    return [];
  }
};

export function PurchasesTab() {
  const { products, reload } = useStore();
  const { data: purchases, run } = useResource<Purchase[]>("/api/purchases", []);
  const { data: suppliers } = useResource<Supplier[]>("/api/suppliers", []);
  const [supplier, setSupplier] = useState("");
  const [notes, setNotes] = useState("");
  const [productId, setProductId] = useState("");
  const [variation, setVariation] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [cost, setCost] = useState("");
  const [cart, setCart] = useState<Line[]>([]);
  const [saving, setSaving] = useState(false);

  const product = products.find((p) => p.id === productId);
  const selected = product?.variations.find((v) => `${v.color}|${v.size}` === variation);
  const total = cart.reduce((sum, l) => sum + l.quantity * l.cost, 0);
  const units = Math.floor(Number(quantity) || 0);

  const addLine = () => {
    const unit = parseMoney(cost);
    if (!product || !selected || units < 1 || unit <= 0) return;
    const same = (l: Line) =>
      l.productId === product.id && l.color === selected.color && l.size === selected.size;
    setCart((current) =>
      current.some(same)
        ? current.map((l) => (same(l) ? { ...l, quantity: l.quantity + units, cost: unit } : l))
        : [
            ...current,
            {
              productId: product.id,
              productName: product.name,
              color: selected.color,
              size: selected.size,
              quantity: units,
              cost: unit,
            },
          ],
    );
    setVariation("");
    setQuantity("1");
  };

  const save = async () => {
    if (!supplier.trim() || !cart.length || saving) return;
    setSaving(true);
    const ok = await run(() =>
      api.post("/api/purchases", { supplier: supplier.trim(), notes: notes.trim(), items: cart }),
    );
    setSaving(false);
    if (!ok) return;
    setSupplier("");
    setNotes("");
    setCart([]);
    await reload();
  };

  const cancel = async (purchase: Purchase) => {
    if (!window.confirm(`Cancelar a compra de ${purchase.supplier}? As peças saem do estoque.`))
      return;
    if (await run(() => api.delete("/api/purchases/" + purchase.id))) await reload();
  };

  return (
    <div className="space-y-4">
      <section className="card-elevated space-y-4 rounded-2xl p-4">
        <div>
          <h2 className="font-bold">Nova compra de mercadoria</h2>
          <p className="text-sm text-muted-foreground">
            As peças entram no estoque e o custo do produto é atualizado.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label>Fornecedor</Label>
            <Input
              list="suppliers"
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
            />
            <datalist id="suppliers">
              {suppliers.map((s) => (
                <option key={s.id} value={s.name} />
              ))}
            </datalist>
          </div>
          <div>
            <Label>Observações</Label>
            <Input value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 rounded-xl border p-3 lg:grid-cols-[1.3fr_1fr_6rem_8rem_auto] lg:items-end">
          <div className="col-span-2 lg:col-span-1">
            <Label>Produto</Label>
            <select
              className={selectClass}
              value={productId}
              onChange={(e) => {
                setProductId(e.target.value);
                setVariation("");
                setCost("");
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
          <div className="col-span-2 lg:col-span-1">
            <Label>Cor / tamanho</Label>
            <select
              className={selectClass}
              value={variation}
              onChange={(e) => setVariation(e.target.value)}
              disabled={!product}
            >
              <option value="">Selecione...</option>
              {product?.variations.map((v) => (
                <option key={`${v.color}|${v.size}`} value={`${v.color}|${v.size}`}>
                  {v.color}/{v.size}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label>Qtd.</Label>
            <Input
              type="number"
              min="1"
              inputMode="numeric"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>
          <div>
            <Label>Custo por peça</Label>
            <Input
              inputMode="decimal"
              placeholder="0,00"
              value={cost}
              onChange={(e) => setCost(e.target.value)}
            />
          </div>
          <Button
            className="col-span-2 lg:col-span-1"
            variant="outline"
            onClick={addLine}
            disabled={!selected || units < 1 || parseMoney(cost) <= 0}
          >
            <Plus className="h-4 w-4" /> Adicionar item
          </Button>
        </div>
        {cart.map((l) => (
          <div
            key={`${l.productId}|${l.color}|${l.size}`}
            className="flex items-center justify-between gap-3 rounded-xl bg-muted p-3 text-sm"
          >
            <span className="min-w-0">
              {l.quantity}x {l.productName} · {l.color}/{l.size} · {brl(l.cost)}
            </span>
            <span className="flex shrink-0 items-center gap-2">
              <b>{brl(l.quantity * l.cost)}</b>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Tirar item"
                onClick={() => setCart((current) => current.filter((x) => x !== l))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </span>
          </div>
        ))}
        <Button
          className="w-full"
          disabled={!supplier.trim() || !cart.length || saving}
          onClick={save}
        >
          Registrar compra · {brl(total)}
        </Button>
      </section>

      <section className="card-elevated rounded-2xl p-4">
        <h3 className="mb-3 font-bold">Compras registradas</h3>
        {purchases.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhuma compra registrada.</p>
        )}
        <div className="space-y-2">
          {purchases.map((p) => (
            <div
              key={p.id}
              className="flex items-start justify-between gap-3 rounded-xl bg-muted p-3 text-sm"
            >
              <div className="min-w-0">
                <p className="font-semibold">
                  {p.supplier} · {brl(p.total)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {dateOnly(p.date)}
                  {p.notes && ` · ${p.notes}`}
                </p>
                <p className="text-xs">
                  {lines(p)
                    .map((l) => `${l.quantity}x ${l.productName} ${l.color}/${l.size}`)
                    .join(", ")}
                </p>
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Cancelar compra"
                onClick={() => cancel(p)}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function SuppliersTab() {
  const { data: suppliers, loading, load, run } = useResource<Supplier[]>("/api/suppliers", []);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [contact, setContact] = useState("");

  useEffect(() => {
    if (loading) return;
    void importLocal<Supplier>("modah:suppliers", "/api/suppliers", suppliers.length, (s) => ({
      name: s.name,
      phone: s.phone,
      contact: s.contact,
    })).then((imported) => {
      if (imported) void load();
    });
  }, [loading, suppliers.length, load]);

  const add = async () => {
    if (!name.trim()) return;
    if (
      await run(() =>
        api.post("/api/suppliers", {
          name: name.trim(),
          phone: phone.trim(),
          contact: contact.trim(),
        }),
      )
    ) {
      setName("");
      setPhone("");
      setContact("");
    }
  };

  return (
    <section className="card-elevated space-y-4 rounded-2xl p-4">
      <h2 className="font-bold">Fornecedores</h2>
      <div className="grid gap-2 md:grid-cols-[1fr_1fr_1fr_auto]">
        <Input placeholder="Fornecedor" value={name} onChange={(e) => setName(e.target.value)} />
        <Input
          placeholder="Telefone"
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
        <Input placeholder="Contato" value={contact} onChange={(e) => setContact(e.target.value)} />
        <Button onClick={add} disabled={!name.trim()}>
          Cadastrar
        </Button>
      </div>
      <div className="space-y-2">
        {suppliers.map((s) => (
          <div
            key={s.id}
            className="flex items-center justify-between gap-3 rounded-xl bg-muted p-3 text-sm"
          >
            <div className="min-w-0">
              <p className="font-semibold">{s.name}</p>
              <p className="text-xs text-muted-foreground">
                {[s.phone, s.contact].filter(Boolean).join(" · ")}
              </p>
            </div>
            <Button
              size="icon"
              variant="ghost"
              aria-label={`Excluir ${s.name}`}
              onClick={() => {
                if (window.confirm(`Excluir o fornecedor ${s.name}?`))
                  void run(() => api.delete("/api/suppliers/" + s.id));
              }}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ))}
        {suppliers.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhum fornecedor cadastrado.</p>
        )}
      </div>
    </section>
  );
}
