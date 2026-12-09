import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, apiRequest, ApiError } from "./api";
import {
  customerFromApi,
  customerToApi,
  productFromApi,
  productToApi,
  type ApiCustomer,
  type ApiProduct,
} from "./api-mappers";
import { toast } from "sonner";
import { saveCache } from "./cache";
import {
  customers as seedCustomers,
  products as seedProducts,
  sales as seedSales,
  type Customer,
  type Product,
  type Reservation,
  type Sale,
} from "./mock-data";
import { brl, isOverdue } from "./format";
import { newId } from "./id";
import {
  defaultSettings,
  defaultWhatsApp,
  fillMessage,
  whatsAppNumber,
  type StoreSettings,
  type WhatsAppMessages,
} from "./settings";

export type StockMovement = {
  id: string;
  date: string;
  type: "venda" | "entrada" | "troca" | "ajuste" | "compra" | "devolução" | "reserva";
  productId: string;
  productName: string;
  color: string;
  size: string;
  quantity: number;
  note: string;
};

export type ExchangeRecord = {
  id: string;
  date: string;
  saleId: string;
  saleNumber: number;
  customerId: string | null;
  customerName: string;
  returned: {
    saleItemId: string;
    productId: string;
    productName: string;
    color: string;
    size: string;
    quantity: number;
    unitPrice: number;
  };
  replacement: {
    productId: string;
    productName: string;
    color: string;
    size: string;
    quantity: number;
    unitPrice: number;
  } | null;
  difference: number;
  notes: string;
};

export type ReservationItem = {
  productId: string;
  productName: string;
  color: string;
  size: string;
  quantity: number;
  unitPrice: number;
};
export type NewReservation = {
  kind: "reserva" | "bag";
  customerId: string | null;
  customerName: string;
  until: string;
  notes: string;
  items: Array<{ productId: string; color: string; size: string; quantity: number }>;
};
export type ReservationSale = {
  paymentMethod: string;
  amountPaid?: number;
  dueDate?: string | null;
  entryMethod?: string | null;
  items: Array<{ productId: string; color: string; size: string; quantity: number }>;
};

type NewSale = Omit<Sale, "id" | "number" | "date" | "store" | "paymentStatus" | "seller"> & {
  store?: string;
  seller?: string;
};

type Ctx = {
  products: Product[];
  customers: Customer[];
  reservations: Reservation[];
  sales: Sale[];
  exchanges: ExchangeRecord[];
  stockMovements: StockMovement[];
  settings: StoreSettings;
  saveSettings: (next: StoreSettings) => Promise<boolean>;
  store: string;
  setStore: (s: string) => void;
  reload: () => Promise<void>;
  createSale: (sale: NewSale) => Promise<boolean>;
  updateSale: (id: string, sale: NewSale) => Promise<boolean>;
  cancelSale: (id: string) => Promise<boolean>;
  registerExchange: (input: {
    saleId: string;
    returnedItemId: string;
    returnedQty: number;
    replacement: { productId: string; color: string; size: string; quantity: number } | null;
    difference?: number;
    notes: string;
  }) => Promise<boolean>;
  createReservation: (input: NewReservation) => Promise<boolean>;
  returnReservation: (id: string) => Promise<boolean>;
  sellReservation: (id: string, input: ReservationSale) => Promise<boolean>;
  updateCustomer: (id: string, patch: Partial<Customer>) => void;
  addCustomer: (c: Omit<Customer, "id" | "payments" | "purchases">) => Promise<Customer | null>;
  restock: (productId: string, color: string, size: string, qty: number, note?: string) => void;
  updateProduct: (id: string, patch: Partial<Product>) => void;
  addProduct: (p: Omit<Product, "id">) => void;
  deleteProduct: (id: string) => Promise<void>;
  addLedgerPurchase: (customerId: string, items: string, price: number) => void;
  addLedgerPayment: (customerId: string, amount: number, method: string) => void;
  setAvPlan: (customerId: string, installments: number) => void;
  feed: { id: string; text: string; at: string }[];
};

const StoreContext = createContext<Ctx | null>(null);
const UNIT_KEY = "caixa-central:unit";
const REFRESH_MS = 20_000;

// The demo records in mock-data.ts (ids such as "p1", "c1", "s1") are never loaded or imported:
// a real store starts empty. Records created in the app have UUID ids and are kept.
const demoIds = new Set<string>(
  [...seedProducts, ...seedCustomers, ...seedSales].map((row) => row.id),
);
const withoutDemo = <T extends { id: string }>(rows: T[]) =>
  rows.filter((row) => !demoIds.has(row.id));

function load<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    return JSON.parse(window.localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}

const mergeSettings = (remote: Partial<StoreSettings>): StoreSettings => ({
  ...defaultSettings,
  ...remote,
  whatsapp: { ...defaultWhatsApp, ...remote.whatsapp },
});

export function StoreProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>(() =>
    withoutDemo(load<Product[]>("modah:products", [])),
  );
  const [customers, setCustomers] = useState<Customer[]>(() =>
    withoutDemo(load<Customer[]>("modah:customers", [])).map((c) => ({
      ...c,
      birthDate: c.birthDate || c.notes?.match(/Nascimento:\s*(\d{4}-\d{2}-\d{2})/)?.[1] || "",
    })),
  );
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [sales, setSales] = useState<Sale[]>(() => withoutDemo(load<Sale[]>("modah:sales", [])));
  const [exchanges, setExchanges] = useState<ExchangeRecord[]>(() => load("modah:exchanges", []));
  const [stockMovements, setStockMovements] = useState<StockMovement[]>(() =>
    load("modah:stock-movements", []),
  );
  const [settings, setSettings] = useState<StoreSettings>(() =>
    mergeSettings(load("caixa-central:settings", {})),
  );
  const [unit, setUnit] = useState<string>(() => load(UNIT_KEY, ""));
  const [feed, setFeed] = useState<{ id: string; text: string; at: string }[]>([]);
  const store = settings.stores.includes(unit) ? unit : settings.stores[0]!;
  const setStore = useCallback((next: string) => {
    setUnit(next);
    window.localStorage.setItem(UNIT_KEY, JSON.stringify(next));
  }, []);

  const apiReady = useRef(false);
  const apiSyncing = useRef(false);
  const syncAgain = useRef(false);
  // Counts local edits, so a background refresh never overwrites something typed while it was loading.
  const edits = useRef(0);
  const [syncTick, setSyncTick] = useState(0);
  // What the server last saw of each record. Unchanged records are not sent again, so a device that only has
  // the screen open can never overwrite what another device saved in the meantime.
  const synced = useRef(new Map<string, string>());
  const productSnapshot = (item: Product) => JSON.stringify(productToApi(item));
  const customerSnapshot = (item: Customer) => JSON.stringify(customerToApi(item));
  const fail = (error: unknown, fallback: string) =>
    toast.error(error instanceof Error ? error.message : fallback);

  // The API is the source of truth: stock, sales, exchanges and ficha balances are always read back from it.
  const refresh = useCallback(async (background = false) => {
    const editsBefore = edits.current;
    const [
      remoteProducts,
      remoteCustomers,
      remoteSales,
      remoteMovements,
      remoteExchanges,
      remoteReservations,
      remoteSettings,
    ] = await Promise.all([
      api.get<ApiProduct[]>("/api/products"),
      api.get<ApiCustomer[]>("/api/customers"),
      api.get<Sale[]>("/api/sales"),
      api.get<StockMovement[]>("/api/stock/movements"),
      api.get<ExchangeRecord[]>("/api/exchanges"),
      api.get<Reservation[]>("/api/reservations"),
      api.get<StoreSettings>("/api/settings"),
    ]);
    if (background && (edits.current !== editsBefore || apiSyncing.current)) return;
    const nextProducts = remoteProducts.map(productFromApi);
    const nextCustomers = remoteCustomers.map(customerFromApi);
    for (const item of nextProducts)
      synced.current.set("p:" + item.id, JSON.stringify(productToApi(item)));
    for (const item of nextCustomers)
      synced.current.set("c:" + item.id, JSON.stringify(customerToApi(item)));
    setProducts(nextProducts);
    setCustomers(nextCustomers);
    setSales(remoteSales);
    setStockMovements(remoteMovements);
    setExchanges(remoteExchanges);
    setReservations(remoteReservations);
    setSettings(mergeSettings(remoteSettings));
  }, []);

  const reload = useCallback(async () => {
    try {
      await refresh();
    } catch {
      toast.error(
        "A operação foi concluída, mas não foi possível atualizar a tela. Recarregue a página.",
      );
    }
  }, [refresh]);

  const applyCustomer = useCallback((row: ApiCustomer) => {
    const next = customerFromApi(row);
    synced.current.set("c:" + next.id, JSON.stringify(customerToApi(next)));
    setCustomers((current) =>
      current.some((item) => item.id === next.id)
        ? current.map((item) => (item.id === next.id ? next : item))
        : [next, ...current],
    );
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
          for (const product of products)
            await api.post<ApiProduct>("/api/products", productToApi(product));
        }
        if (remoteCustomers.length === 0) {
          for (const customer of customers)
            await api.post<ApiCustomer>("/api/customers", customerToApi(customer));
        }
        if (cancelled) return;
        await refresh();
        apiReady.current = true;
        setSyncTick((tick) => tick + 1);
      } catch (error) {
        console.error("API initialization failed; keeping the local cache available.", error);
        toast.error(
          "Sem conexão com o servidor da loja. Recarregue a página quando ele estiver aberto.",
        );
      }
    };
    void initializeApiData();
    return () => {
      cancelled = true;
    };
    // Initial local data is used only as a one-time import source for an empty API.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keeps the till and the phones showing the same thing without anybody reloading the page.
  useEffect(() => {
    const tick = () => {
      if (document.visibilityState !== "visible" || !apiReady.current || apiSyncing.current) return;
      void refresh(true).catch(() => {});
    };
    const timer = window.setInterval(tick, REFRESH_MS);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [refresh]);

  useEffect(() => saveCache("modah:products", products), [products]);
  useEffect(() => saveCache("modah:customers", customers), [customers]);
  useEffect(() => saveCache("modah:sales", sales), [sales]);
  useEffect(() => saveCache("modah:exchanges", exchanges), [exchanges]);
  useEffect(
    () => saveCache("modah:stock-movements", stockMovements.slice(0, 500)),
    [stockMovements],
  );
  useEffect(() => saveCache("caixa-central:settings", settings), [settings]);

  // Sends only the records that changed on this device. The server ignores stock and ficha fields in these
  // updates; those change only through sales, exchanges, stock adjustments and ficha endpoints.
  useEffect(() => {
    if (!apiReady.current) return;
    if (apiSyncing.current) {
      syncAgain.current = true;
      return;
    }
    const dirtyProducts = products.filter(
      (item) => synced.current.get("p:" + item.id) !== productSnapshot(item),
    );
    const dirtyCustomers = customers.filter(
      (item) => synced.current.get("c:" + item.id) !== customerSnapshot(item),
    );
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
              setProducts((current) =>
                current.map((item) => (item.id === product.id ? next : item)),
              );
            }
          }
        }
        for (const customer of dirtyCustomers) {
          if (!customerIds.has(customer.id)) continue;
          await api.put<ApiCustomer>("/api/customers/" + customer.id, customerToApi(customer));
          synced.current.set("c:" + customer.id, customerSnapshot(customer));
        }
      } catch (error) {
        console.error("API sync failed.", error);
        fail(error, "Não foi possível salvar no servidor.");
        // Show what the server really has instead of a change that was refused.
        apiSyncing.current = false;
        await refresh().catch(() => {});
      } finally {
        apiSyncing.current = false;
        if (syncAgain.current) {
          syncAgain.current = false;
          setSyncTick((tick) => tick + 1);
        }
      }
    })();
  }, [products, customers, syncTick, refresh]);

  const push = useCallback((text: string) => {
    setFeed((f) => [{ id: newId(), text, at: new Date().toISOString() }, ...f].slice(0, 20));
    toast(text);
  }, []);

  /** Runs a server operation, reads everything back and says whether it worked. */
  const run = useCallback(
    async (operation: () => Promise<unknown>, failure: string) => {
      try {
        await operation();
      } catch (error) {
        fail(error, failure);
        return false;
      }
      await reload();
      return true;
    },
    [reload],
  );

  const sendWhatsApp = useCallback(
    (
      event: keyof Omit<WhatsAppMessages, "enabled">,
      phone: string,
      data: Record<string, string>,
    ) => {
      if (!settings.whatsapp.enabled || !phone) return;
      void api
        .post("/api/whatsapp/send", {
          to: whatsAppNumber(phone),
          message: fillMessage(settings.whatsapp[event], data),
          event,
        })
        .catch((error) => fail(error, "Não foi possível enviar a mensagem de WhatsApp."));
    },
    [settings],
  );

  const saveSettings = useCallback(async (next: StoreSettings) => {
    try {
      setSettings(mergeSettings(await api.put<StoreSettings>("/api/settings", next)));
      return true;
    } catch (error) {
      fail(error, "Não foi possível salvar as configurações.");
      return false;
    }
  }, []);

  const createSale = useCallback(
    async (sale: NewSale) => {
      if (!sale.items.length || sale.total <= 0) {
        toast.error("Adicione itens e um valor válido.");
        return false;
      }
      // The API validates stock and registers the sale, stock movements and ficha in one transaction.
      let persisted: Sale;
      try {
        persisted = await api.post<Sale>("/api/sales", { ...sale, store: sale.store || store });
      } catch (error) {
        fail(error, "Não foi possível registrar a venda.");
        return false;
      }
      await reload();
      push(
        "Venda #" +
          persisted.number +
          " registrada — " +
          brl(sale.total) +
          " (" +
          sale.paymentMethod +
          ")",
      );
      return true;
    },
    [push, store, reload],
  );

  const updateSale = useCallback(
    async (id: string, sale: NewSale) => {
      const old = sales.find((s) => s.id === id);
      if (!old) return false;
      if (!sale.items.length || sale.total <= 0) {
        toast.error("Adicione itens e um valor válido.");
        return false;
      }
      const ok = await run(
        () => api.put<Sale>("/api/sales/" + id, { ...sale, store: sale.store || store }),
        "Não foi possível editar a venda.",
      );
      if (ok) push("Venda #" + old.number + " editada");
      return ok;
    },
    [push, sales, store, run],
  );

  const cancelSale = useCallback(
    async (id: string) => {
      const sale = sales.find((s) => s.id === id);
      if (!sale) return false;
      let result: { refund: number; withdraw: number };
      try {
        result = await apiRequest<{ refund: number; withdraw: number }>("/api/sales/" + id, {
          method: "DELETE",
        });
      } catch (error) {
        fail(error, "Não foi possível cancelar a venda.");
        return false;
      }
      await reload();
      push("Venda #" + sale.number + " cancelada e estoque/financeiro estornados");
      if (result.refund > 0) {
        const drawer =
          result.withdraw > 0
            ? " Se sair do caixa, registre uma sangria de " + brl(result.withdraw) + "."
            : "";
        toast.warning("Devolva " + brl(result.refund) + " ao cliente." + drawer, {
          duration: 20_000,
        });
      }
      return true;
    },
    [push, sales, reload],
  );

  const registerExchange = useCallback(
    async (input: {
      saleId: string;
      returnedItemId: string;
      returnedQty: number;
      replacement: { productId: string; color: string; size: string; quantity: number } | null;
      difference?: number;
      notes: string;
    }) => {
      const sale = sales.find((s) => s.id === input.saleId);
      if (!sale) return false;
      if (!input.returnedItemId || input.returnedQty < 1) {
        toast.error("Selecione um item e uma quantidade válida.");
        return false;
      }
      // The difference is calculated by the API from the sale price and the current replacement price.
      const ok = await run(
        () =>
          api.post("/api/sales/" + sale.id + "/exchanges", {
            returnedItemId: input.returnedItemId,
            returnedQty: input.returnedQty,
            replacement: input.replacement,
            notes: input.notes,
          }),
        "Não foi possível registrar a troca.",
      );
      if (ok) push("Troca da venda #" + sale.number + " registrada");
      return ok;
    },
    [push, sales, run],
  );

  const createReservation = useCallback(
    async (input: NewReservation) => {
      const ok = await run(
        () => api.post("/api/reservations", input),
        "Não foi possível registrar a reserva.",
      );
      if (ok)
        push(
          (input.kind === "bag" ? "Condicional" : "Reserva") +
            " de " +
            input.customerName +
            " registrada",
        );
      return ok;
    },
    [push, run],
  );
  const returnReservation = useCallback(
    async (id: string) => {
      const ok = await run(
        () => api.post("/api/reservations/" + id + "/return", {}),
        "Não foi possível registrar a devolução.",
      );
      if (ok) push("Peças devolvidas ao estoque");
      return ok;
    },
    [push, run],
  );
  const sellReservation = useCallback(
    async (id: string, input: ReservationSale) => {
      const ok = await run(
        () => api.post("/api/reservations/" + id + "/sell", { ...input, store }),
        "Não foi possível registrar a venda.",
      );
      if (ok) push("Venda da reserva registrada");
      return ok;
    },
    [push, run, store],
  );

  const updateCustomer = useCallback((id: string, patch: Partial<Customer>) => {
    edits.current++;
    setCustomers((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);
  // Saved before returning, so a sale can be made to the new customer right away.
  const addCustomer = useCallback(
    async (c: Omit<Customer, "id" | "payments" | "purchases">) => {
      try {
        const created = applyCustomer(
          await api.post<ApiCustomer>(
            "/api/customers",
            customerToApi({ ...c, id: "", payments: [], purchases: [] }),
          ),
        );
        push("Nova ficha cadastrada: " + created.name);
        return created;
      } catch (error) {
        fail(error, "Não foi possível cadastrar o cliente.");
        return null;
      }
    },
    [push, applyCustomer],
  );

  const restock = useCallback(
    (productId: string, color: string, size: string, qty: number, note = "Entrada manual") => {
      if (qty <= 0) return;
      void run(
        () =>
          api.post("/api/stock/adjustments", {
            productId,
            color,
            size,
            quantity: qty,
            type: "entrada",
            note,
          }),
        "Não foi possível atualizar o estoque.",
      ).then((ok) => {
        if (ok) push("Entrada de estoque: " + color + " " + size + " +" + qty);
      });
    },
    [push, run],
  );

  const updateProduct = useCallback(
    (id: string, patch: Partial<Product>) => {
      const current = products.find((p) => p.id === id);
      edits.current++;
      setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
      if (!current || !patch.variations) return;
      // Quantities are not saved with the catalogue data: a changed quantity becomes a stock adjustment.
      const changes = patch.variations.flatMap((v) => {
        const before = current.variations.find((x) => x.color === v.color && x.size === v.size);
        return before && before.qty !== v.qty
          ? [{ color: v.color, size: v.size, quantity: v.qty - before.qty }]
          : [];
      });
      // Saved here, in order (catalogue first, then stock), so the reload cannot bring old data back.
      const next = { ...current, ...patch };
      synced.current.set("p:" + id, productSnapshot(next));
      void (async () => {
        try {
          await api.put("/api/products/" + id, productToApi(next));
          for (const change of changes)
            await api.post("/api/stock/adjustments", {
              productId: id,
              ...change,
              type: "ajuste",
              note: "Ajuste manual no cadastro do produto",
            });
        } catch (error) {
          fail(error, "Não foi possível salvar o produto.");
        }
        await reload();
      })();
    },
    [products, reload],
  );
  const addProduct = useCallback((p: Omit<Product, "id">) => {
    edits.current++;
    setProducts((prev) => [{ ...p, id: newId() }, ...prev]);
  }, []);
  const deleteProduct = useCallback(async (id: string) => {
    try {
      await api.delete("/api/products/" + id);
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) {
        fail(error, "Não foi possível excluir o produto.");
        return;
      }
    }
    synced.current.delete("p:" + id);
    setProducts((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const addLedgerPurchase = useCallback(
    async (customerId: string, items: string, price: number) => {
      try {
        const next = applyCustomer(
          await api.post<ApiCustomer>("/api/customers/" + customerId + "/av/purchases", {
            items,
            price,
          }),
        );
        sendWhatsApp("compra", next.whatsapp, {
          cliente: next.name,
          valor: brl(price),
          saldo: brl(next.av?.balance ?? 0),
        });
        push("Compra na ficha: " + items + " — " + brl(price));
      } catch (error) {
        fail(error, "Não foi possível registrar a compra na ficha.");
      }
    },
    [push, applyCustomer, sendWhatsApp],
  );

  const setAvPlan = useCallback(
    async (customerId: string, installments: number) => {
      if (installments < 1) return;
      try {
        const next = applyCustomer(
          await api.put<ApiCustomer>("/api/customers/" + customerId + "/av/plan", { installments }),
        );
        const balance = next.av?.balance ?? 0;
        sendWhatsApp("parcelamento", next.whatsapp, {
          cliente: next.name,
          saldo: brl(balance),
          parcelas: String(installments),
          parcela: installments > 1 ? brl(balance / installments) : "pagamento livre",
        });
        push("Parcelamento da ficha atualizado");
      } catch (error) {
        fail(error, "Não foi possível atualizar o parcelamento.");
      }
    },
    [push, applyCustomer, sendWhatsApp],
  );

  const addLedgerPayment = useCallback(
    async (customerId: string, amount: number, method: string) => {
      if (amount <= 0) return;
      try {
        const next = applyCustomer(
          await api.post<ApiCustomer>("/api/customers/" + customerId + "/av/payments", {
            amount,
            method,
          }),
        );
        sendWhatsApp("pagamento", next.whatsapp, {
          cliente: next.name,
          valor: brl(amount),
          saldo: brl(next.av?.balance ?? 0),
        });
        push("Abatimento de " + brl(amount) + " registrado (" + method + ")");
      } catch (error) {
        fail(error, "Não foi possível registrar o abatimento.");
      }
    },
    [push, applyCustomer, sendWhatsApp],
  );

  const value = useMemo(
    () => ({
      products,
      customers,
      reservations,
      sales,
      exchanges,
      stockMovements,
      settings,
      saveSettings,
      store,
      setStore,
      reload,
      createSale,
      updateSale,
      cancelSale,
      registerExchange,
      createReservation,
      returnReservation,
      sellReservation,
      updateCustomer,
      addCustomer,
      restock,
      updateProduct,
      addProduct,
      deleteProduct,
      addLedgerPurchase,
      addLedgerPayment,
      setAvPlan,
      feed,
    }),
    [
      products,
      customers,
      reservations,
      sales,
      exchanges,
      stockMovements,
      settings,
      saveSettings,
      store,
      setStore,
      reload,
      createSale,
      updateSale,
      cancelSale,
      registerExchange,
      createReservation,
      returnReservation,
      sellReservation,
      updateCustomer,
      addCustomer,
      restock,
      updateProduct,
      addProduct,
      deleteProduct,
      addLedgerPurchase,
      addLedgerPayment,
      setAvPlan,
      feed,
    ],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore precisa do StoreProvider");
  return ctx;
}

export const customerStatus = (c: Customer) =>
  c.av && c.av.balance > 0 && isOverdue(c.av.dueDate) ? "atraso" : "em_dia";
