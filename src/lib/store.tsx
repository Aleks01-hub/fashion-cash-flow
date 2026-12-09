import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "./api";
import { customerFromApi, customerToApi, productFromApi, productToApi, type ApiCustomer, type ApiProduct } from "./api-mappers";
import { toast } from "sonner";
import { customers as seedCustomers, products as seedProducts, sales as seedSales, stores, type Customer, type Product, type Reservation, type Sale, type SalePaymentMethod } from "./mock-data";
import { brl, isOverdue } from "./format";

export type ParsedCommand =
  | { type: "venda"; produto: string; cor: string; tamanho: string; quantidade: number; forma_pagamento: string; valor: number; productId: string }
  | { type: "abate_av"; cliente: string; customerId: string; valor: number; forma_pagamento: string };

export type StockMovement = {
  id: string; date: string; type: "venda" | "entrada" | "troca" | "ajuste" | "compra" | "devolução";
  productId: string; productName: string; color: string; size: string; quantity: number; note: string;
};

export type ExchangeRecord = {
  id: string; date: string; saleId: string; saleNumber: number; customerId: string | null; customerName: string;
  returned: { saleItemId: string; productId: string; productName: string; color: string; size: string; quantity: number; unitPrice: number };
  replacement: { productId: string; productName: string; color: string; size: string; quantity: number; unitPrice: number } | null;
  difference: number; notes: string;
};

type NewSale = Omit<Sale, "id" | "number" | "date" | "store" | "paymentStatus"> & { store?: string };

type Ctx = {
  products: Product[]; customers: Customer[]; reservations: Reservation[]; sales: Sale[];
  exchanges: ExchangeRecord[]; stockMovements: StockMovement[];
  store: string; setStore: (s: string) => void; online: boolean; setOnline: (v: boolean) => void;
  registerSale: (c: Extract<ParsedCommand, { type: "venda" }>) => void;
  createSale: (sale: NewSale) => Promise<boolean>; updateSale: (id: string, sale: NewSale) => Promise<boolean>; cancelSale: (id: string) => Promise<boolean>;
  registerExchange: (input: { saleId: string; returnedItemId: string; returnedQty: number; replacement: { productId: string; color: string; size: string; quantity: number } | null; difference?: number; notes: string }) => Promise<boolean>;
  registerAv: (c: Extract<ParsedCommand, { type: "abate_av" }>) => void;
  updateCustomer: (id: string, patch: Partial<Customer>) => void;
  addCustomer: (c: Omit<Customer, "id" | "payments" | "purchases">) => void;
  restock: (productId: string, color: string, size: string, qty: number, note?: string) => void;
  updateProduct: (id: string, patch: Partial<Product>) => void; addProduct: (p: Omit<Product, "id">) => void; deleteProduct: (id: string) => Promise<void>;
  addLedgerPurchase: (customerId: string, items: string, price: number) => void; addLedgerPayment: (customerId: string, amount: number, method: string) => void;
  setAvPlan: (customerId: string, installments: number) => void;
  feed: { id: string; text: string; at: string }[];
};

const StoreContext = createContext<Ctx | null>(null);

// The demo records in mock-data.ts (ids such as "p1", "c1", "s1") are never loaded or imported:
// a real store starts empty. Records created in the app have UUID ids and are kept.
const demoIds = new Set<string>([...seedProducts, ...seedCustomers, ...seedSales].map((row) => row.id));
const withoutDemo = <T extends { id: string }>(rows: T[]) => rows.filter((row) => !demoIds.has(row.id));

function load<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try { return JSON.parse(window.localStorage.getItem(key) || "null") ?? fallback; } catch { return fallback; }
}

function sendConfiguredWhatsApp(event: "compra" | "pagamento" | "parcelamento", data: Record<string,string>) {
  if (typeof window === "undefined") return;
  try {
    const cfg = JSON.parse(window.localStorage.getItem("modah:whatsapp-messages") || "null");
    if (!cfg?.enabled || !cfg.apiUrl || !data["phone"]) return;
    const templates: Record<string,string> = { compra: cfg.compra, pagamento: cfg.pagamento, parcelamento: cfg.parcelamento };
    const template = templates[event];
    if (!template) return;
    const message = String(template).replace(/\{(\w+)\}/g, (_: string, key: string) => data[key] ?? "");
    void fetch(cfg.apiUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ to: data["phone"], message, event }) }).catch(() => {});
  } catch { /* ignore */ }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>(() => withoutDemo(load<Product[]>("modah:products", [])));
  const [customers, setCustomers] = useState<Customer[]>(() => withoutDemo(load<Customer[]>("modah:customers", [])).map((c) => ({ ...c, birthDate: c.birthDate || c.notes?.match(/Nascimento:\s*(\d{4}-\d{2}-\d{2})/)?.[1] || "" })));
  const [reservations] = useState<Reservation[]>([]);
  const [sales, setSales] = useState<Sale[]>(() => withoutDemo(load<Sale[]>("modah:sales", [])));
  const [exchanges, setExchanges] = useState<ExchangeRecord[]>(() => load("modah:exchanges", []));
  const [stockMovements, setStockMovements] = useState<StockMovement[]>(() => load("modah:stock-movements", []));
  const [store, setStore] = useState<string>(stores[0]!);
  const [online, setOnline] = useState(true);
  const [feed, setFeed] = useState<{ id: string; text: string; at: string }[]>([]);

  const apiReady = useRef(false);
  const apiSyncing = useRef(false);
  const syncAgain = useRef(false);
  const [syncTick, setSyncTick] = useState(0);
  // What the server last saw of each record. Unchanged records are not sent again, so a device that only has
  // the screen open can never overwrite what another device saved in the meantime.
  const synced = useRef(new Map<string, string>());
  const productSnapshot = (item: Product) => JSON.stringify(productToApi(item));
  const customerSnapshot = (item: Customer) => JSON.stringify(customerToApi(item));
  const fail = (error: unknown, fallback: string) => toast.error(error instanceof Error ? error.message : fallback);

  // The API is the source of truth: stock, sales, exchanges and ficha balances are always read back from it.
  const refresh = useCallback(async () => {
    const [remoteProducts, remoteCustomers, remoteSales, remoteMovements, remoteExchanges] = await Promise.all([
      api.get<ApiProduct[]>("/api/products"),
      api.get<ApiCustomer[]>("/api/customers"),
      api.get<Sale[]>("/api/sales"),
      api.get<StockMovement[]>("/api/stock/movements"),
      api.get<ExchangeRecord[]>("/api/exchanges"),
    ]);
    const nextProducts = remoteProducts.map(productFromApi);
    const nextCustomers = remoteCustomers.map(customerFromApi);
    for (const item of nextProducts) synced.current.set("p:" + item.id, JSON.stringify(productToApi(item)));
    for (const item of nextCustomers) synced.current.set("c:" + item.id, JSON.stringify(customerToApi(item)));
    setProducts(nextProducts);
    setCustomers(nextCustomers);
    setSales(remoteSales);
    setStockMovements(remoteMovements);
    setExchanges(remoteExchanges);
  }, []);

  const reload = useCallback(async () => {
    try { await refresh(); } catch { toast.error("A operação foi concluída, mas não foi possível atualizar a tela. Recarregue a página."); }
  }, [refresh]);

  const applyCustomer = useCallback((row: ApiCustomer) => {
    const next = customerFromApi(row);
    synced.current.set("c:" + next.id, JSON.stringify(customerToApi(next)));
    setCustomers((current) => current.map((item) => item.id === next.id ? next : item));
    return next;
  }, []);

  // Existing local products and customers are imported only when the server collection is empty.
  useEffect(() => {
    let cancelled = false;
    const initializeApiData = async () => {
      try {
        const remoteProducts = await api.get<ApiProduct[]>("/api/products");
        const remoteCustomers = await api.get<ApiCustomer[]>("/api/customers");
        if (remoteProducts.length === 0) {
          for (const product of products) await api.post<ApiProduct>("/api/products", productToApi(product));
        }
        if (remoteCustomers.length === 0) {
          for (const customer of customers) await api.post<ApiCustomer>("/api/customers", customerToApi(customer));
        }
        if (cancelled) return;
        await refresh();
        apiReady.current = true;
        setSyncTick((tick) => tick + 1);
      } catch (error) {
        console.error("API initialization failed; keeping the local cache available.", error);
        toast.error("API indisponível. Produtos e clientes permanecem no cache local até reconectar.");
      }
    };
    void initializeApiData();
    return () => { cancelled = true; };
    // Initial local data is used only as a one-time import source for an empty API.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { window.localStorage.setItem("modah:products", JSON.stringify(products)); }, [products]);
  useEffect(() => { window.localStorage.setItem("modah:customers", JSON.stringify(customers)); }, [customers]);
  useEffect(() => { window.localStorage.setItem("modah:sales", JSON.stringify(sales)); }, [sales]);
  useEffect(() => { window.localStorage.setItem("modah:exchanges", JSON.stringify(exchanges)); }, [exchanges]);
  useEffect(() => { window.localStorage.setItem("modah:stock-movements", JSON.stringify(stockMovements.slice(0, 500))); }, [stockMovements]);

  // Sends only the records that changed on this device. The server ignores stock and ficha fields in these
  // updates; those change only through sales, exchanges, stock adjustments and ficha endpoints.
  useEffect(() => {
    if (!apiReady.current) return;
    if (apiSyncing.current) { syncAgain.current = true; return; }
    const dirtyProducts = products.filter((item) => synced.current.get("p:" + item.id) !== productSnapshot(item));
    const dirtyCustomers = customers.filter((item) => synced.current.get("c:" + item.id) !== customerSnapshot(item));
    if (!dirtyProducts.length && !dirtyCustomers.length) return;
    apiSyncing.current = true;
    void (async () => {
      try {
        const [remoteProducts, remoteCustomers] = await Promise.all([
          api.get<ApiProduct[]>("/api/products"),
          api.get<ApiCustomer[]>("/api/customers"),
        ]);
        const productIds = new Set(remoteProducts.map((item) => item.id));
        const customerIds = new Set(remoteCustomers.map((item) => item.id));

        for (const product of dirtyProducts) {
          const payload = productToApi(product);
          if (productIds.has(product.id)) {
            await api.put<ApiProduct>("/api/products/" + product.id, payload);
            synced.current.set("p:" + product.id, productSnapshot(product));
          } else {
            const created = await api.post<ApiProduct>("/api/products", payload);
            if (created.id && created.id !== product.id) {
              const next = productFromApi(created);
              synced.current.set("p:" + next.id, productSnapshot(next));
              setProducts((current) => current.map((item) => item.id === product.id ? next : item));
            }
          }
        }
        for (const customer of dirtyCustomers) {
          const payload = customerToApi(customer);
          if (customerIds.has(customer.id)) {
            await api.put<ApiCustomer>("/api/customers/" + customer.id, payload);
            synced.current.set("c:" + customer.id, customerSnapshot(customer));
          } else {
            const created = await api.post<ApiCustomer>("/api/customers", payload);
            if (created.id && created.id !== customer.id) {
              const next = customerFromApi(created);
              synced.current.set("c:" + next.id, customerSnapshot(next));
              setCustomers((current) => current.map((item) => item.id === customer.id ? next : item));
            }
          }
        }
      } catch (error) {
        console.error("API sync failed.", error);
        toast.error("Não foi possível sincronizar produtos e clientes com a API.");
      } finally {
        apiSyncing.current = false;
        if (syncAgain.current) { syncAgain.current = false; setSyncTick((tick) => tick + 1); }
      }
    })();
  }, [products, customers, syncTick]);

  const push = useCallback((text: string) => {
    const entry = { id: crypto.randomUUID(), text, at: new Date().toISOString() };
    setFeed((f) => [entry, ...f].slice(0, 20));
    toast(text, { description: online ? "Sincronizado em tempo real" : "Salvo localmente (offline)" });
  }, [online]);

  const createSale = useCallback(async (sale: NewSale) => {
    if (!sale.items.length || sale.total <= 0) { toast.error("Adicione itens e um valor válido."); return false; }
    // The API validates stock and registers the sale, stock movements and ficha in one transaction.
    let persisted: Sale;
    try {
      persisted = await api.post<Sale>("/api/sales", { ...sale, store: sale.store || store });
    } catch (error) {
      fail(error, "Não foi possível registrar a venda na API.");
      return false;
    }
    await reload();
    push("Venda #" + persisted.number + " registrada — " + brl(sale.total) + " (" + sale.paymentMethod + ")");
    return true;
  }, [push, store, reload]);

  const updateSale = useCallback(async (id: string, sale: NewSale) => {
    const old = sales.find((s) => s.id === id);
    if (!old) return false;
    if (!sale.items.length || sale.total <= 0) { toast.error("Adicione itens e um valor válido."); return false; }
    try {
      await api.put<Sale>("/api/sales/" + id, { ...sale, store: sale.store || store });
    } catch (error) {
      fail(error, "Não foi possível editar a venda na API.");
      return false;
    }
    await reload();
    push("Venda #" + old.number + " editada");
    return true;
  }, [push, sales, store, reload]);

  const cancelSale = useCallback(async (id: string) => {
    const sale = sales.find((s) => s.id === id);
    if (!sale) return false;
    try {
      await api.delete("/api/sales/" + id);
    } catch (error) {
      fail(error, "Não foi possível cancelar a venda na API.");
      return false;
    }
    await reload();
    push("Venda #" + sale.number + " cancelada e estoque/financeiro estornados");
    return true;
  }, [push, sales, reload]);

  const registerExchange = useCallback(async (input: { saleId: string; returnedItemId: string; returnedQty: number; replacement: { productId: string; color: string; size: string; quantity: number } | null; difference?: number; notes: string }) => {
    const sale = sales.find((s) => s.id === input.saleId);
    if (!sale) return false;
    if (!input.returnedItemId || input.returnedQty < 1) { toast.error("Selecione um item e uma quantidade válida."); return false; }
    // The difference is calculated by the API from the sale price and the current replacement price.
    try {
      await api.post("/api/sales/" + sale.id + "/exchanges", { returnedItemId: input.returnedItemId, returnedQty: input.returnedQty, replacement: input.replacement, notes: input.notes });
    } catch (error) {
      fail(error, "Não foi possível registrar a troca na API.");
      return false;
    }
    await reload();
    push("Troca da venda #" + sale.number + " registrada");
    return true;
  }, [push, sales, reload]);

  const registerSale = useCallback((c: Extract<ParsedCommand, { type: "venda" }>) => {
    void createSale({
      customerId: null, customerName: "Consumidor não identificado", seller: "Alex",
      items: [{ id: crypto.randomUUID(), productId: c.productId, productName: c.produto, color: c.cor, size: c.tamanho, quantity: c.quantidade, unitPrice: c.valor / c.quantidade, discount: 0, total: c.valor }],
      subtotal: c.valor, discount: 0, total: c.valor, paymentMethod: c.forma_pagamento as SalePaymentMethod,
      amountPaid: c.valor, change: 0, dueDate: null, notes: "",
    });
  }, [createSale]);

  const registerAv = useCallback(async (c: Extract<ParsedCommand, { type: "abate_av" }>) => {
    try {
      applyCustomer(await api.post<ApiCustomer>("/api/customers/" + c.customerId + "/av/payments", { amount: c.valor, method: c.forma_pagamento }));
      push("Vendedor Alex registrou abate de " + brl(c.valor) + " no AV de " + c.cliente + " (" + c.forma_pagamento + ")");
    } catch (error) { fail(error, "Não foi possível registrar o abatimento na API."); }
  }, [push, applyCustomer]);

  const updateCustomer = useCallback((id: string, patch: Partial<Customer>) => setCustomers((prev) => prev.map((c) => c.id === id ? { ...c, ...patch } : c)), []);
  const addCustomer = useCallback((c: Omit<Customer, "id" | "payments" | "purchases">) => {
    setCustomers((prev) => [{ ...c, id: crypto.randomUUID(), payments: [], purchases: [] }, ...prev]);
    push("Nova ficha cadastrada: " + c.name);
  }, [push]);
  const restock = useCallback((productId: string, color: string, size: string, qty: number, note = "Entrada manual") => {
    if (qty <= 0) return;
    const p = products.find((x) => x.id === productId);
    const v = p?.variations.find((x) => x.color === color && x.size === size);
    if (!p || !v) { toast.error("Produto ou variação não encontrada."); return; }
    void api.post("/api/stock/adjustments", { productId, color, size, quantity: qty, type: "entrada", note })
      .then(async () => {
        await reload();
        push("Entrada de estoque: " + color + " " + size + " +" + qty);
      })
      .catch((error) => fail(error, "Não foi possível atualizar o estoque na API."));
  }, [push, products, reload]);

  const updateProduct = useCallback((id: string, patch: Partial<Product>) => {
    const current = products.find((p) => p.id === id);
    setProducts((prev) => prev.map((p) => p.id === id ? { ...p, ...patch } : p));
    if (!current || !patch.variations) return;
    // Quantities are not saved with the catalogue data: a changed quantity becomes a stock adjustment on the API.
    const changes = patch.variations.flatMap((v) => {
      const before = current.variations.find((x) => x.color === v.color && x.size === v.size);
      return before && before.qty !== v.qty ? [{ color: v.color, size: v.size, quantity: v.qty - before.qty }] : [];
    });
    if (!changes.length) return;
    void (async () => {
      try {
        for (const change of changes) await api.post("/api/stock/adjustments", { productId: id, ...change, type: "ajuste", note: "Ajuste manual no cadastro do produto" });
      } catch (error) { fail(error, "Não foi possível ajustar o estoque na API."); }
      await reload();
    })();
  }, [products, reload]);
  const addProduct = useCallback((p: Omit<Product, "id">) => setProducts((prev) => [{ ...p, id: crypto.randomUUID() }, ...prev]), []);
  const deleteProduct = useCallback(async (id: string) => {
    try {
      await api.delete("/api/products/" + id);
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) { fail(error, "Não foi possível excluir o produto na API."); return; }
    }
    synced.current.delete("p:" + id);
    setProducts((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const addLedgerPurchase = useCallback(async (customerId: string, items: string, price: number) => {
    try {
      const next = applyCustomer(await api.post<ApiCustomer>("/api/customers/" + customerId + "/av/purchases", { items, price }));
      sendConfiguredWhatsApp("compra", { phone: next.whatsapp, cliente: next.name, valor: brl(price), saldo: brl(next.av?.balance ?? 0) });
      push("Compra na ficha: " + items + " — " + brl(price));
    } catch (error) { fail(error, "Não foi possível registrar a compra na ficha."); }
  }, [push, applyCustomer]);

  const setAvPlan = useCallback(async (customerId: string, installments: number) => {
    if (installments < 1) return;
    try {
      const next = applyCustomer(await api.put<ApiCustomer>("/api/customers/" + customerId + "/av/plan", { installments }));
      const balance = next.av?.balance ?? 0;
      sendConfiguredWhatsApp("parcelamento", { phone: next.whatsapp, cliente: next.name, saldo: brl(balance), parcelas: String(installments), parcela: installments > 1 ? brl(balance / installments) : "pagamento livre" });
      push("Parcelamento da ficha atualizado");
    } catch (error) { fail(error, "Não foi possível atualizar o parcelamento na API."); }
  }, [push, applyCustomer]);

  const addLedgerPayment = useCallback(async (customerId: string, amount: number, method: string) => {
    if (amount <= 0) return;
    try {
      const next = applyCustomer(await api.post<ApiCustomer>("/api/customers/" + customerId + "/av/payments", { amount, method }));
      sendConfiguredWhatsApp("pagamento", { phone: next.whatsapp, cliente: next.name, valor: brl(amount), saldo: brl(next.av?.balance ?? 0) });
      push("Abatimento de " + brl(amount) + " registrado (" + method + ")");
    } catch (error) { fail(error, "Não foi possível registrar o abatimento na API."); }
  }, [push, applyCustomer]);

  const value = useMemo(() => ({ products, customers, reservations, sales, exchanges, stockMovements, store, setStore, online, setOnline, registerSale, createSale, updateSale, cancelSale, registerExchange, registerAv, updateCustomer, addCustomer, restock, updateProduct, addProduct, deleteProduct, addLedgerPurchase, addLedgerPayment, setAvPlan, feed }), [products, customers, reservations, sales, exchanges, stockMovements, store, online, registerSale, createSale, updateSale, cancelSale, registerExchange, registerAv, updateCustomer, addCustomer, restock, updateProduct, addProduct, deleteProduct, addLedgerPurchase, addLedgerPayment, setAvPlan, feed]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore precisa do StoreProvider");
  return ctx;
}

export const customerStatus = (c: Customer) => c.av && c.av.balance > 0 && isOverdue(c.av.dueDate) ? "atraso" : "em_dia";
