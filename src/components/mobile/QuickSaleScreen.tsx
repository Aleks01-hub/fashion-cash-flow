import { useMemo, useState } from "react";
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  QrCode,
  ReceiptText,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
  WalletCards,
  X,
  Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { StatusBadge } from "@/components/StatusBadge";
import { ProductPhoto } from "@/components/ProductPhoto";
import { customerStatus, useStore } from "@/lib/store";
import { type Product, type SalePaymentMethod, type Size, type Variation } from "@/lib/mock-data";
import { brl, dateTime, localDay, parseMoney } from "@/lib/format";
import { newId } from "@/lib/id";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type CartItem = {
  key: string;
  productId: string;
  productName: string;
  color: string;
  size: string;
  quantity: number;
  unitPrice: number;
};

const PAYMENT_OPTIONS: Array<{ value: SalePaymentMethod; label: string; icon: typeof QrCode }> = [
  { value: "Pix", label: "Pix", icon: QrCode },
  { value: "Dinheiro", label: "Dinheiro", icon: Banknote },
  { value: "Cartão Débito", label: "Débito", icon: CreditCard },
  { value: "Cartão Crédito", label: "Crédito", icon: CreditCard },
  { value: "Ficha (AV)", label: "Ficha", icon: WalletCards },
];

const ENTRY_METHODS = ["Pix", "Dinheiro", "Cartão Débito", "Cartão Crédito"];

function available(v: Variation) {
  return Math.max(0, v.qty);
}

export function QuickSaleScreen() {
  const { products, customers, sales, store, setStore, settings, createSale, addCustomer } =
    useStore();
  const [entryMethod, setEntryMethod] = useState("Pix");
  const [saving, setSaving] = useState(false);
  const [productQuery, setProductQuery] = useState("");
  const [customerQuery, setCustomerQuery] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [payment, setPayment] = useState<SalePaymentMethod>("Pix");
  const [discountText, setDiscountText] = useState("");
  const [paidText, setPaidText] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: "", whatsapp: "" });
  const [cartOpen, setCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) ?? null;
  const activeProducts = useMemo(() => products.filter((p) => !p.details?.inactive), [products]);

  const productResults = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return activeProducts.slice(0, 8);
    return activeProducts
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.tags.some((tag) => tag.toLowerCase().includes(q)) ||
          Boolean(p.details?.barcode?.toLowerCase().includes(q)) ||
          Boolean(p.details?.reference?.toLowerCase().includes(q)),
      )
      .slice(0, 8);
  }, [activeProducts, productQuery]);

  const customerResults = useMemo(() => {
    const q = customerQuery.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    if (!q) return customers.slice(0, 6);
    return customers
      .filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          Boolean(digits && c.whatsapp.replace(/\D/g, "").includes(digits)) ||
          Boolean(digits && c.cpf.replace(/\D/g, "").includes(digits)),
      )
      .slice(0, 6);
  }, [customers, customerQuery]);

  const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const discount = Math.min(subtotal, Math.max(0, parseMoney(discountText)));
  const total = Math.max(0, subtotal - discount);
  const paid =
    payment === "Pix" || payment === "Cartão Débito" || payment === "Cartão Crédito"
      ? total
      : Math.max(0, parseMoney(paidText));
  const change = payment === "Dinheiro" ? Math.max(0, paid - total) : 0;
  const invalidCash = payment === "Dinheiro" && paid < total;
  const invalidAvAmount = payment === "Ficha (AV)" && paid > total;
  const overdueCustomer = selectedCustomer ? customerStatus(selectedCustomer) === "atraso" : false;
  const canFinish =
    !saving &&
    cart.length > 0 &&
    total > 0 &&
    !invalidCash &&
    !invalidAvAmount &&
    !(payment === "Ficha (AV)" && (!selectedCustomer || overdueCustomer));

  const todaySales = useMemo(() => {
    const d = localDay();
    return sales.filter((s) => localDay(s.date) === d);
  }, [sales]);

  const todayTotal = todaySales.reduce((sum, sale) => sum + sale.total, 0);
  const lowStockCount = products.reduce(
    (count, p) => count + p.variations.filter((v) => available(v) <= p.minStock).length,
    0,
  );

  const addVariation = (product: Product, variation: Variation) => {
    if (available(variation) <= 0) return;
    const key = product.id + "|" + variation.color + "|" + variation.size;
    setCart((current) => {
      const existing = current.find((item) => item.key === key);
      if (existing) {
        if (existing.quantity >= available(variation)) return current;
        return current.map((item) =>
          item.key === key ? { ...item, quantity: item.quantity + 1 } : item,
        );
      }
      return [
        ...current,
        {
          key,
          productId: product.id,
          productName: product.name,
          color: variation.color,
          size: variation.size,
          quantity: 1,
          unitPrice: product.price,
        },
      ];
    });
  };

  const updateQuantity = (key: string, delta: number) => {
    setCart((current) =>
      current.flatMap((item) => {
        if (item.key !== key) return [item];
        const product = products.find((p) => p.id === item.productId);
        const variation = product?.variations.find(
          (v) => v.color === item.color && v.size === item.size,
        );
        const max = variation ? available(variation) : item.quantity;
        const next = Math.max(0, Math.min(max, item.quantity + delta));
        return next > 0 ? [{ ...item, quantity: next }] : [];
      }),
    );
  };

  const finishSale = async () => {
    if (!canFinish) return;
    const customerName = selectedCustomer?.name ?? "Consumidor não identificado";
    const effectiveDueDate =
      payment === "Ficha (AV)"
        ? dueDate ||
          selectedCustomer?.av?.dueDate ||
          localDay(new Date(Date.now() + settings.defaultDueDays * 864e5))
        : null;

    // Evita registrar a mesma venda duas vezes com um toque duplo no celular.
    setSaving(true);
    const ok = await createSale({
      customerId: selectedCustomerId,
      customerName,
      items: cart.map((item) => ({
        id: newId(),
        productId: item.productId,
        productName: item.productName,
        color: item.color,
        size: item.size,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: 0,
        total: item.unitPrice * item.quantity,
      })),
      subtotal,
      discount,
      total,
      paymentMethod: payment,
      amountPaid: paid,
      change,
      dueDate: effectiveDueDate,
      entryMethod: payment === "Ficha (AV)" && paid > 0 ? entryMethod : null,
      notes: "Venda rápida pelo mobile",
    });
    setSaving(false);

    if (ok) {
      setCart([]);
      setDiscountText("");
      setPaidText("");
      setDueDate("");
      setProductQuery("");
      setPayment("Pix");
      setSelectedCustomerId(null);
      setCustomerQuery("");
    }
  };

  const saveNewCustomer = async () => {
    if (!newCustomer.name.trim() || !newCustomer.whatsapp.trim()) return;
    const created = await addCustomer({
      name: newCustomer.name.trim(),
      whatsapp: newCustomer.whatsapp.trim(),
      cpf: "",
      address: "",
      preferredSize: "M",
      birthDate: "",
      notes: "",
      av: null,
    });
    if (!created) return;
    setSelectedCustomerId(created.id);
    setCustomerQuery("");
    setNewCustomer({ name: "", whatsapp: "" });
    setNewCustomerOpen(false);
  };

  return (
    <div className="space-y-4 px-4 pb-28 pt-4">
      <header className="space-y-1">
        <p className="text-xs font-medium text-muted-foreground">Venda rápida · {store}</p>
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-xl font-bold">Vender</h1>
          <Select value={store} onValueChange={setStore}>
            <SelectTrigger className="h-9 w-36 rounded-xl text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {settings.stores.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </header>

      <div className="grid grid-cols-3 gap-2">
        <div className="card-elevated rounded-2xl p-3">
          <p className="text-[11px] text-muted-foreground">Hoje</p>
          <p className="mt-1 text-base font-bold">{brl(todayTotal)}</p>
          <p className="text-[11px] text-muted-foreground">{todaySales.length} vendas</p>
        </div>
        <div className="card-elevated rounded-2xl p-3">
          <p className="text-[11px] text-muted-foreground">Carrinho</p>
          <p className="mt-1 text-base font-bold">
            {cart.reduce((n, item) => n + item.quantity, 0)} un
          </p>
          <p className="text-[11px] text-muted-foreground">{brl(total)}</p>
        </div>
        <div className="card-elevated rounded-2xl p-3">
          <p className="text-[11px] text-muted-foreground">Estoque</p>
          <p className="mt-1 text-base font-bold">{lowStockCount}</p>
          <p className="text-[11px] text-muted-foreground">variações no mínimo</p>
        </div>
      </div>

      <section className="card-elevated rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold">1. Adicionar produto</p>
            <p className="text-xs text-muted-foreground">
              Toque na cor/tamanho para lançar no carrinho.
            </p>
          </div>
          <ShoppingCart className="h-5 w-5 text-primary" />
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={productQuery}
            onChange={(e) => setProductQuery(e.target.value)}
            placeholder="Nome, código ou referência"
            className="h-11 rounded-xl pl-9"
          />
        </div>
        <div className="mt-3 space-y-2">
          {productResults.map((p) => (
            <div key={p.id} className="rounded-xl border border-border p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{p.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.category} · {brl(p.price)}
                    {p.details?.barcode ? " · " + p.details.barcode : ""}
                  </p>
                </div>
                <StatusBadge tone="primary">
                  {p.variations.reduce((n, v) => n + available(v), 0)} un
                </StatusBadge>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {p.variations.map((v) => {
                  const qty = available(v);
                  return (
                    <button
                      key={v.color + "|" + v.size}
                      disabled={qty <= 0}
                      onClick={() => addVariation(p, v)}
                      className="rounded-xl border border-border bg-background p-2 text-left active:scale-[0.98] disabled:opacity-40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-medium">
                          {v.color} · {v.size}
                        </span>
                        <span className="text-[11px] font-semibold">{qty}</span>
                      </div>
                      <span className="mt-1 flex items-center gap-1 text-[11px] text-primary">
                        <Plus className="h-3 w-3" /> Adicionar
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {productResults.length === 0 && (
            <p className="py-3 text-sm text-muted-foreground">Nenhum produto encontrado.</p>
          )}
        </div>
      </section>

      <section className="card-elevated rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-bold">2. Cliente</p>
            <p className="text-xs text-muted-foreground">Opcional, exceto para venda em ficha.</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => setNewCustomerOpen(true)}>
            <UserPlus className="h-4 w-4" /> Novo
          </Button>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={selectedCustomer ? selectedCustomer.name : customerQuery}
            onChange={(e) => {
              setSelectedCustomerId(null);
              setCustomerQuery(e.target.value);
            }}
            placeholder="Nome, WhatsApp ou CPF"
            className="h-11 rounded-xl pl-9"
          />
          {selectedCustomer && (
            <button
              type="button"
              onClick={() => {
                setSelectedCustomerId(null);
                setCustomerQuery("");
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground"
              aria-label="Limpar cliente"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {!selectedCustomer && (
          <div className="mt-2 space-y-2">
            {customerResults.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSelectedCustomerId(c.id);
                  setCustomerQuery("");
                  setDueDate(c.av?.dueDate || "");
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-border p-3 text-left"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground">{c.whatsapp}</p>
                </div>
                <StatusBadge tone={customerStatus(c) === "atraso" ? "danger" : "success"}>
                  {c.av ? brl(c.av.balance) : "Sem AV"}
                </StatusBadge>
              </button>
            ))}
          </div>
        )}

        {selectedCustomer && (
          <div className="mt-2 rounded-xl bg-muted p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold">{selectedCustomer.name}</p>
              <StatusBadge tone={overdueCustomer ? "danger" : "success"}>
                {overdueCustomer
                  ? "AV em atraso"
                  : selectedCustomer.av
                    ? "AV " + brl(selectedCustomer.av.balance)
                    : "Cliente"}
              </StatusBadge>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {selectedCustomer.whatsapp} · Tamanho {selectedCustomer.preferredSize}
            </p>
          </div>
        )}
      </section>

      <section className="card-elevated rounded-2xl p-4">
        <p className="mb-3 text-sm font-bold">3. Pagamento</p>
        <div className="grid grid-cols-2 gap-2">
          {PAYMENT_OPTIONS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              onClick={() => {
                setPayment(value);
                setPaidText("");
                if (value !== "Ficha (AV)") setDueDate("");
              }}
              className={
                "flex items-center gap-2 rounded-xl border p-3 text-left " +
                (payment === value ? "border-primary bg-primary/10" : "border-border")
              }
            >
              <Icon className="h-4 w-4" />
              <span className="text-sm font-medium">{label}</span>
            </button>
          ))}
        </div>

        {payment === "Ficha (AV)" && overdueCustomer && (
          <div className="mt-3 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger">
            Esta ficha está vencida. Regularize o cliente no módulo de fichas antes de vender a
            prazo.
          </div>
        )}

        {payment === "Dinheiro" && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <div>
              <Label>Valor recebido</Label>
              <Input
                inputMode="decimal"
                value={paidText}
                onChange={(e) => setPaidText(e.target.value)}
                placeholder={brl(total).replace("R$", "").trim()}
              />
            </div>
            <div className="rounded-xl bg-muted p-3">
              <p className="text-[11px] text-muted-foreground">Troco</p>
              <p
                className={
                  "mt-1 text-lg font-bold " + (invalidCash ? "text-danger" : "text-foreground")
                }
              >
                {brl(change)}
              </p>
            </div>
          </div>
        )}

        {payment === "Ficha (AV)" && (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div>
              <Label>Entrada / pagamento hoje</Label>
              <Input
                inputMode="decimal"
                value={paidText}
                onChange={(e) => setPaidText(e.target.value)}
                placeholder="0,00"
              />
            </div>
            <div>
              <Label>Vencimento</Label>
              <Input
                type="date"
                value={dueDate || selectedCustomer?.av?.dueDate || ""}
                min={localDay()}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
            {paid > 0 && (
              <div className="sm:col-span-2">
                <Label>Como a entrada foi paga</Label>
                <select
                  className="mt-1 h-10 w-full rounded-md border bg-background px-3 text-sm"
                  value={entryMethod}
                  onChange={(e) => setEntryMethod(e.target.value)}
                >
                  {ENTRY_METHODS.map((method) => (
                    <option key={method}>{method}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2">
          <div>
            <Label>Desconto</Label>
            <Input
              inputMode="decimal"
              value={discountText}
              onChange={(e) => setDiscountText(e.target.value)}
              placeholder="0,00"
            />
          </div>
          <div className="rounded-xl bg-muted p-3">
            <p className="text-[11px] text-muted-foreground">Total</p>
            <p className="mt-1 text-xl font-black text-primary">{brl(total)}</p>
          </div>
        </div>
      </section>

      {cart.length > 0 && (
        <section className="card-elevated rounded-2xl p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm font-bold">Carrinho</p>
            <span className="text-xs text-muted-foreground">{cart.length} item(ns)</span>
          </div>
          <div className="space-y-2">
            {cart.map((item) => (
              <div key={item.key} className="rounded-xl border border-border p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{item.productName}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.color} · {item.size} · {brl(item.unitPrice)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCart((current) => current.filter((x) => x.key !== item.key))}
                    className="p-1 text-muted-foreground"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={() => updateQuantity(item.key, -1)}
                    >
                      <Minus className="h-4 w-4" />
                    </Button>
                    <span className="w-8 text-center font-bold">{item.quantity}</span>
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={() => updateQuantity(item.key, 1)}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                  <p className="font-bold">{brl(item.unitPrice * item.quantity)}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-3 border-t pt-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Subtotal</span>
              <span>{brl(subtotal)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Desconto</span>
              <span>- {brl(discount)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-base font-bold">
              <span>Total</span>
              <span className="text-primary">{brl(total)}</span>
            </div>
          </div>
        </section>
      )}

      <Button
        size="lg"
        className="h-14 w-full rounded-2xl text-base font-bold"
        disabled={!canFinish}
        onClick={finishSale}
      >
        <CheckCircle2 className="h-5 w-5" /> Finalizar venda · {brl(total)}
      </Button>

      {cart.length > 0 && (
        <button
          type="button"
          onClick={() => setCartOpen(true)}
          className="fixed bottom-20 right-4 z-40 flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 shadow-xl active:scale-95"
          aria-label="Abrir carrinho"
        >
          <span className="relative flex h-11 w-11 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <ShoppingCart className="h-5 w-5" />
            <span className="absolute -right-1 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-card bg-destructive px-1 text-[11px] font-bold text-destructive-foreground">
              {cart.reduce((n, item) => n + item.quantity, 0)}
            </span>
          </span>
          <span className="text-left">
            <span className="block text-[11px] text-muted-foreground">Carrinho</span>
            <span className="block text-base font-black">{brl(total)}</span>
          </span>
        </button>
      )}

      <Dialog
        open={Boolean(selectedProduct)}
        onOpenChange={(open) => !open && setSelectedProduct(null)}
      >
        <DialogContent className="max-h-[88vh] max-w-md overflow-y-auto rounded-2xl p-0">
          {selectedProduct && (
            <>
              <div className="relative">
                <ProductPhoto
                  src={selectedProduct.photo}
                  alt={selectedProduct.name}
                  className="h-64 w-full"
                />
                <div className="absolute bottom-3 left-3 rounded-full bg-background/90 px-3 py-1 text-xs font-medium backdrop-blur">
                  {selectedProduct.category}
                </div>
              </div>
              <div className="space-y-4 p-5">
                <DialogHeader className="text-left">
                  <DialogTitle className="text-xl">{selectedProduct.name}</DialogTitle>
                  <p className="text-2xl font-black text-primary">{brl(selectedProduct.price)}</p>
                </DialogHeader>

                {selectedProduct.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedProduct.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-muted px-2.5 py-1 text-[11px] font-medium"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-muted p-3">
                    <p className="text-[11px] text-muted-foreground">Estoque total</p>
                    <p className="mt-1 text-lg font-bold">
                      {selectedProduct.variations.reduce((n, v) => n + available(v), 0)} un
                    </p>
                  </div>
                  <div className="rounded-xl bg-muted p-3">
                    <p className="text-[11px] text-muted-foreground">Estoque mínimo</p>
                    <p className="mt-1 text-lg font-bold">{selectedProduct.minStock} un</p>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-sm font-bold">Informações</p>
                  <div className="space-y-2 rounded-xl border border-border p-3 text-xs">
                    {selectedProduct.details?.brand && (
                      <div className="flex justify-between gap-3">
                        <span className="text-muted-foreground">Marca</span>
                        <span className="font-medium text-right">
                          {selectedProduct.details.brand}
                        </span>
                      </div>
                    )}
                    {selectedProduct.details?.reference && (
                      <div className="flex justify-between gap-3">
                        <span className="text-muted-foreground">Referência</span>
                        <span className="font-medium text-right">
                          {selectedProduct.details.reference}
                        </span>
                      </div>
                    )}
                    {selectedProduct.details?.barcode && (
                      <div className="flex justify-between gap-3">
                        <span className="text-muted-foreground">Código de barras</span>
                        <span className="font-medium text-right">
                          {selectedProduct.details.barcode}
                        </span>
                      </div>
                    )}
                    {selectedProduct.details?.unit && (
                      <div className="flex justify-between gap-3">
                        <span className="text-muted-foreground">Unidade</span>
                        <span className="font-medium text-right">
                          {selectedProduct.details.unit}
                        </span>
                      </div>
                    )}
                    {selectedProduct.details?.supplier && (
                      <div className="flex justify-between gap-3">
                        <span className="text-muted-foreground">Fornecedor</span>
                        <span className="font-medium text-right">
                          {selectedProduct.details.supplier}
                        </span>
                      </div>
                    )}
                    {selectedProduct.details?.location && (
                      <div className="flex justify-between gap-3">
                        <span className="text-muted-foreground">Localização</span>
                        <span className="font-medium text-right">
                          {selectedProduct.details.location}
                        </span>
                      </div>
                    )}
                    {selectedProduct.details?.notes && (
                      <div className="border-t pt-2">
                        <span className="text-muted-foreground">Observações</span>
                        <p className="mt-1 font-medium">{selectedProduct.details.notes}</p>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-sm font-bold">Cores e tamanhos</p>
                  <div className="space-y-2">
                    {selectedProduct.variations.map((v) => {
                      const qty = available(v);
                      return (
                        <button
                          key={v.color + "|" + v.size}
                          type="button"
                          disabled={qty <= 0}
                          onClick={() => addVariation(selectedProduct, v)}
                          className="flex w-full items-center justify-between rounded-xl border border-border p-3 text-left disabled:opacity-40"
                        >
                          <div>
                            <p className="text-sm font-medium">
                              {v.color} · {v.size}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {qty > 0 ? qty + " disponível(is)" : "Sem estoque"}
                            </p>
                          </div>
                          <span className="flex items-center gap-1 text-xs font-semibold text-primary">
                            <Plus className="h-4 w-4" /> Adicionar
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <Button
                  className="w-full rounded-xl"
                  variant="outline"
                  onClick={() => setSelectedProduct(null)}
                >
                  Fechar
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={cartOpen} onOpenChange={setCartOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Carrinho · {cart.reduce((n, item) => n + item.quantity, 0)} itens
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {cart.map((item) => (
              <div key={item.key} className="rounded-xl border border-border p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{item.productName}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.color} · {item.size} · {brl(item.unitPrice)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCart((current) => current.filter((x) => x.key !== item.key))}
                    className="p-1 text-muted-foreground"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={() => updateQuantity(item.key, -1)}
                    >
                      <Minus className="h-4 w-4" />
                    </Button>
                    <span className="w-8 text-center font-bold">{item.quantity}</span>
                    <Button
                      size="icon"
                      variant="outline"
                      onClick={() => updateQuantity(item.key, 1)}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                  <span className="font-bold">{brl(item.unitPrice * item.quantity)}</span>
                </div>
              </div>
            ))}
          </div>
          <div className="border-t pt-3">
            <div className="flex items-center justify-between text-lg font-black">
              <span>Total</span>
              <span className="text-primary">{brl(total)}</span>
            </div>
          </div>
          <DialogFooter>
            <Button className="w-full" onClick={() => setCartOpen(false)}>
              Voltar para venda
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <section className="card-elevated rounded-2xl p-4">
        <div className="mb-3 flex items-center gap-2">
          <ReceiptText className="h-4 w-4 text-primary" />
          <h2 className="font-bold">Últimas vendas</h2>
        </div>
        <div className="space-y-2">
          {sales.slice(0, 5).map((sale) => (
            <button
              type="button"
              key={sale.id}
              onClick={() => setSelectedSaleId(sale.id)}
              className="w-full rounded-xl bg-muted p-3 text-left transition hover:bg-accent"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Venda #{sale.number}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {sale.customerName} · {sale.paymentMethod}
                  </p>
                </div>
                <p className="font-bold">{brl(sale.total)}</p>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <p className="text-[11px] text-muted-foreground">{dateTime(sale.date)}</p>
                <span className="flex items-center gap-1 text-[11px] font-semibold text-primary">
                  <Eye className="h-3 w-3" />
                  Ver detalhes
                </span>
              </div>
            </button>
          ))}
          {sales.length === 0 && (
            <p className="text-sm text-muted-foreground">Nenhuma venda registrada.</p>
          )}
        </div>
      </section>

      <Dialog open={!!selectedSaleId} onOpenChange={(v) => !v && setSelectedSaleId(null)}>
        <DialogContent className="max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Detalhes da venda</DialogTitle>
          </DialogHeader>
          {selectedSaleId &&
            (() => {
              const sale = sales.find((s) => s.id === selectedSaleId);
              if (!sale) return null;
              return (
                <div className="space-y-4 text-sm">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-muted-foreground">Venda</span>
                      <p className="font-bold">#{sale.number}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Data</span>
                      <p>{dateTime(sale.date)}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Cliente</span>
                      <p>{sale.customerName}</p>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Pagamento</span>
                      <p>{sale.paymentMethod}</p>
                    </div>
                  </div>
                  <div className="rounded-xl bg-muted p-3 space-y-2">
                    {sale.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex justify-between gap-3 border-b py-2 last:border-0"
                      >
                        <div>
                          <p className="font-medium">{item.productName}</p>
                          <p className="text-xs text-muted-foreground">
                            {item.color} · {item.size} · {item.quantity}x {brl(item.unitPrice)}
                          </p>
                        </div>
                        <b>{brl(item.total)}</b>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2 border-t pt-3">
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <b>{brl(sale.subtotal)}</b>
                    </div>
                    <div className="flex justify-between">
                      <span>Desconto</span>
                      <b>{brl(sale.discount)}</b>
                    </div>
                    <div className="flex justify-between text-lg">
                      <span>Total</span>
                      <b className="text-primary">{brl(sale.total)}</b>
                    </div>
                    <div className="flex justify-between">
                      <span>Recebido</span>
                      <b>{brl(sale.amountPaid)}</b>
                    </div>
                    {sale.change > 0 && (
                      <div className="flex justify-between">
                        <span>Troco</span>
                        <b>{brl(sale.change)}</b>
                      </div>
                    )}
                  </div>
                  {sale.notes && (
                    <div className="rounded-xl border p-3">
                      <p className="text-xs text-muted-foreground">Observações</p>
                      <p className="mt-1">{sale.notes}</p>
                    </div>
                  )}
                </div>
              );
            })()}
        </DialogContent>
      </Dialog>

      <Dialog open={newCustomerOpen} onOpenChange={setNewCustomerOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo cliente rápido</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>Nome</Label>
              <Input
                value={newCustomer.name}
                onChange={(e) => setNewCustomer({ ...newCustomer, name: e.target.value })}
              />
            </div>
            <div>
              <Label>WhatsApp</Label>
              <Input
                inputMode="tel"
                value={newCustomer.whatsapp}
                onChange={(e) => setNewCustomer({ ...newCustomer, whatsapp: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              disabled={!newCustomer.name.trim() || !newCustomer.whatsapp.trim()}
              onClick={saveNewCustomer}
            >
              <UserPlus className="h-4 w-4" /> Salvar cliente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
