import type { Permission } from "@/lib/auth";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  LayoutDashboard,
  MessageCircle,
  Radio,
  Users,
  Menu,
  ShoppingBag,
  X,
  Package,
  Wallet as WalletIcon,
  Settings,
  UserCircle,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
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
import { StatusBadge } from "@/components/StatusBadge";
import { customerStatus, useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { brl, dateOnly, dateTime, localDay, parseMoney } from "@/lib/format";
import { fillMessage, whatsAppNumber } from "@/lib/settings";
import { CustomerLedger } from "./CustomerLedger";
import { ProductsSection } from "./ProductsSection";
import { NewCustomerDialog } from "./NewCustomerDialog";
import { SalesPage } from "./SalesPage";
import { OperationsSection } from "./OperationsSection";
import { ProfileSettingsSection } from "./ProfileSettingsSection";

const PIE_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, hint: "Resumo da loja" },
  { id: "fichas", label: "Clientes", icon: Users, hint: "Fichas, saldos e cobranças" },
  { id: "vendas", label: "Vendas", icon: ShoppingBag, hint: "Histórico e novas vendas" },
  { id: "produtos", label: "Produtos", icon: Package, hint: "Cadastro e estoque" },
  {
    id: "fechamento",
    label: "Gestão",
    icon: BarChart3,
    hint: "Caixa, compras, agenda e relatórios",
  },
  {
    id: "configuracoes",
    label: "Configurações",
    icon: Settings,
    hint: "Loja, usuários e mensagens",
  },
] as const;

export function DesktopPanel() {
  const { customers, products, sales, feed, updateProduct, store, settings } = useStore();
  const { can, user } = useAuth();
  const permOf = (id: string): Permission =>
    (id === "fichas" ? "clientes" : id === "fechamento" ? "gestao" : id) as Permission;
  const allowedNav = NAV.filter((n) => can(permOf(n.id)));
  const [section, setSection] = useState<(typeof NAV)[number]["id"]>(
    () => allowedNav[0]?.id || "dashboard",
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [tab, setTab] = useState<"todos" | "atraso">("todos");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newCustomerOpen, setNewCustomerOpen] = useState(false);
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [customerSearch, setCustomerSearch] = useState("");
  const selected = customers.find((c) => c.id === selectedId) ?? null;

  useEffect(() => {
    const handler = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (id) openCustomer(id);
    };
    window.addEventListener("modah:open-customer", handler);
    return () => window.removeEventListener("modah:open-customer", handler);
  }, []);

  const overdue = customers.filter((c) => customerStatus(c) === "atraso");
  const totals = useMemo(() => {
    const vendas = sales.reduce((s, sale) => s + sale.total, 0);
    const arrecadado = sales.reduce((s, sale) => s + Math.max(0, sale.amountPaid - sale.change), 0);
    const pecas = sales.reduce((s, sale) => s + sale.items.reduce((n, i) => n + i.quantity, 0), 0);
    // Tudo o que os clientes devem, vencido ou não.
    const pendente = customers.reduce((s, c) => s + (c.av?.balance ?? 0), 0);
    return { arrecadado, vendas, pecas, pendente };
  }, [sales, customers]);

  const go = (id: (typeof NAV)[number]["id"]) => {
    if (!can(permOf(id))) return;
    setSection(id);
    setSelectedId(null);
    setMenuOpen(false);
  };
  const openCustomer = (id: string) => {
    setSection("fichas");
    setSelectedId(id);
  };
  const list = (tab === "atraso" ? overdue : customers).filter(
    (c) =>
      !customerSearch ||
      [c.name, c.whatsapp, c.cpf, c.address]
        .join(" ")
        .toLowerCase()
        .includes(customerSearch.toLowerCase()),
  );

  return (
    <div className="relative min-h-[calc(100vh-3.5rem)] lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
      {menuOpen && (
        <div
          className="fixed inset-0 z-40 bg-foreground/30 lg:hidden"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside
        className={`fixed left-0 top-0 z-50 h-full w-64 overflow-y-auto border-r border-border bg-sidebar p-4 transition-transform duration-200 lg:sticky lg:top-14 lg:z-20 lg:h-[calc(100vh-3.5rem)] lg:w-auto lg:translate-x-0 lg:transition-none ${menuOpen ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="mb-4 flex items-center gap-2 lg:hidden">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-primary text-primary-foreground">
            <Radio className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold">{settings.businessName}</p>
            <p className="truncate text-xs text-muted-foreground">{store}</p>
          </div>
          <button
            onClick={() => setMenuOpen(false)}
            aria-label="Fechar menu"
            className="rounded-lg p-1 hover:bg-accent"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <button
          onClick={() => go("configuracoes")}
          className="mb-4 flex w-full items-center gap-3 rounded-xl border bg-card p-3 text-left hover:bg-accent"
        >
          <div className="grid h-9 w-9 place-items-center rounded-full bg-primary/10 text-primary">
            <UserCircle className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{user?.name}</p>
            <p className="text-xs text-muted-foreground">Perfil e configurações</p>
          </div>
        </button>
        <nav className="space-y-1">
          {allowedNav.map((n) => (
            <button
              key={n.id}
              onClick={() => go(n.id)}
              aria-current={section === n.id ? "page" : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${section === n.id ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
            >
              <n.icon className="h-4 w-4 shrink-0" />
              <span>{n.label}</span>
            </button>
          ))}
        </nav>
      </aside>

      <main className="mx-auto w-full min-w-0 max-w-[1400px] space-y-6 p-4 md:p-8">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="icon"
            className="lg:hidden"
            aria-label="Abrir menu"
            onClick={() => setMenuOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-bold tracking-tight md:text-2xl">
              {NAV.find((n) => n.id === section)?.label}
            </h1>
            <p className="truncate text-sm text-muted-foreground">
              {NAV.find((n) => n.id === section)?.hint}
            </p>
          </div>
        </div>

        {section === "vendas" && <SalesPage />}
        {section === "produtos" && <ProductsSection />}

        {section === "fichas" && selected && (
          <CustomerLedger
            customer={selected}
            onBack={() => setSelectedId(null)}
            onEdit={() => setEditingCustomerId(selected.id)}
          />
        )}
        {section === "fichas" && !selected && (
          <section className="card-elevated overflow-x-auto rounded-2xl p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                {(["todos", "atraso"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium ${tab === t ? "border-primary bg-primary text-primary-foreground" : "border-border"}`}
                  >
                    {t === "todos"
                      ? `Todos os clientes (${customers.length})`
                      : `Em atraso (${overdue.length})`}
                  </button>
                ))}
              </div>
              <div className="flex w-full gap-2 sm:w-auto">
                <Input
                  className="h-9 min-w-0 flex-1 sm:w-56"
                  placeholder="Buscar cliente..."
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                />
                <Button size="sm" onClick={() => setNewCustomerOpen(true)}>
                  Novo cliente
                </Button>
              </div>
            </div>
            <div className="space-y-2 md:hidden">
              {list.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => openCustomer(c.id)}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border p-3 text-left"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-primary">{c.name}</span>
                    <span className="block text-xs text-muted-foreground">{c.whatsapp}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-semibold">{brl(c.av?.balance ?? 0)}</span>
                    {customerStatus(c) === "atraso" && (
                      <StatusBadge tone="danger">Em atraso</StatusBadge>
                    )}
                  </span>
                </button>
              ))}
            </div>
            <div className="hidden md:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Telefone</TableHead>
                    <TableHead>Nascimento</TableHead>
                    <TableHead>Última compra</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead>Saldo</TableHead>
                    <TableHead>Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.map((c) => {
                    const last = c.purchases.reduce((max, p) => (p.date > max ? p.date : max), "");
                    const spent = c.purchases.reduce((n, p) => n + p.price, 0);
                    return (
                      <TableRow
                        key={c.id}
                        className="cursor-pointer"
                        onClick={() => openCustomer(c.id)}
                      >
                        <TableCell>
                          <div className="font-medium text-primary">{c.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {brl(spent)} em compras registradas
                          </div>
                        </TableCell>
                        <TableCell>{c.whatsapp}</TableCell>
                        <TableCell>
                          {c.birthDate
                            ? new Date(c.birthDate + "T12:00:00").toLocaleDateString("pt-BR")
                            : "—"}
                        </TableCell>
                        <TableCell>
                          {last ? new Date(last).toLocaleDateString("pt-BR") : "—"}
                        </TableCell>
                        <TableCell>
                          {customerStatus(c) === "atraso" ? (
                            <StatusBadge tone="danger">Em atraso</StatusBadge>
                          ) : (
                            <StatusBadge tone="success">Em dia</StatusBadge>
                          )}
                        </TableCell>
                        <TableCell className="font-semibold">{brl(c.av?.balance ?? 0)}</TableCell>
                        <TableCell>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingCustomerId(c.id);
                            }}
                          >
                            <Settings className="h-4 w-4 mr-1" />
                            Editar
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            {list.length === 0 && (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Nenhum cliente encontrado.
              </p>
            )}
          </section>
        )}

        {section === "dashboard" && (
          <>
            <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
              <Metric
                label="Total de Vendas"
                value={brl(totals.vendas)}
                icon={BarChart3}
                tone="primary"
              />
              <Metric
                label="Recebido"
                value={brl(totals.arrecadado)}
                icon={WalletIcon}
                tone="success"
              />
              <Metric
                label="Peças Vendidas"
                value={String(totals.pecas)}
                icon={Boxes}
                tone="warning"
              />
              <Metric
                label="Pendente em Fichas"
                value={brl(totals.pendente)}
                icon={AlertTriangle}
                tone="danger"
              />
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <SalesRanking sales={sales} />
              <CustomerRanking sales={sales} customers={customers} />
            </div>
            <div className="grid gap-4 xl:grid-cols-2">
              <PaymentChart sales={sales} />
              <SalesTrendChart sales={sales} />
            </div>
            <MiniCalendar customers={customers} />
            <section className="card-elevated rounded-2xl p-4">
              <h2 className="mb-3 flex items-center gap-2 font-bold">
                <Radio className="h-4 w-4 text-primary" /> Monitor em tempo real
              </h2>
              <div className="space-y-2">
                {feed.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aguardando eventos…</p>
                ) : (
                  feed.map((f) => (
                    <div key={f.id} className="rounded-xl bg-muted p-3 text-sm">
                      {f.text}
                      <span className="ml-2 text-xs text-muted-foreground">{dateTime(f.at)}</span>
                    </div>
                  ))
                )}
              </div>
            </section>
            <section className="card-elevated overflow-x-auto rounded-2xl p-4">
              <h2 className="mb-3 font-bold">Clientes em Atraso</h2>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cliente</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Saldo</TableHead>
                    <TableHead>Cobrança</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {overdue.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell
                        className="cursor-pointer font-medium text-primary"
                        onClick={() => openCustomer(c.id)}
                      >
                        {c.name}
                      </TableCell>
                      <TableCell>
                        <StatusBadge tone="danger">{dateOnly(c.av!.dueDate)}</StatusBadge>
                      </TableCell>
                      <TableCell className="font-semibold">{brl(c.av!.balance)}</TableCell>
                      <TableCell>
                        <Button asChild size="sm" variant="outline">
                          <a
                            href={`https://wa.me/${whatsAppNumber(c.whatsapp)}?text=${encodeURIComponent(fillMessage(settings.whatsapp.cobranca, { cliente: c.name, saldo: brl(c.av!.balance), vencimento: dateOnly(c.av!.dueDate) }))}`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <MessageCircle className="h-4 w-4" /> WhatsApp
                          </a>
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </section>
          </>
        )}

        {section === "dashboard" && (
          <ProductTable
            products={products}
            updateProduct={updateProduct}
            editable={can("produtos")}
          />
        )}
        {section === "fichas" && !selected && (
          <NewCustomerDialog open={newCustomerOpen} onOpenChange={setNewCustomerOpen} />
        )}
        <NewCustomerDialog
          open={!!editingCustomerId}
          onOpenChange={(open) => !open && setEditingCustomerId(null)}
          customer={customers.find((c) => c.id === editingCustomerId) ?? null}
        />

        {section === "fechamento" && <OperationsSection />}
        {section === "configuracoes" && <ProfileSettingsSection />}
      </main>
    </div>
  );
}

function ProductTable({
  products,
  updateProduct,
  editable,
}: {
  products: ReturnType<typeof useStore>["products"];
  updateProduct: ReturnType<typeof useStore>["updateProduct"];
  editable: boolean;
}) {
  return (
    <section className="card-elevated rounded-2xl p-4">
      <h2 className="mb-3 font-bold">Resumo do Estoque</h2>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Produto</TableHead>
            <TableHead className="hidden sm:table-cell">Categoria</TableHead>
            <TableHead>Preço</TableHead>
            <TableHead className="hidden sm:table-cell">Mínimo</TableHead>
            <TableHead>Estoque</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.map((p) => (
            <TableRow key={p.id}>
              <TableCell className="font-medium">{p.name}</TableCell>
              <TableCell className="hidden sm:table-cell">{p.category}</TableCell>
              <TableCell>
                {editable ? (
                  <Input
                    className="h-9 w-24"
                    inputMode="decimal"
                    aria-label={"Preço de " + p.name}
                    defaultValue={String(p.price).replace(".", ",")}
                    key={p.price}
                    onBlur={(e) => {
                      const price = parseMoney(e.target.value);
                      if (price !== p.price) updateProduct(p.id, { price });
                    }}
                  />
                ) : (
                  brl(p.price)
                )}
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                {editable ? (
                  <Input
                    className="h-9 w-20"
                    inputMode="numeric"
                    aria-label={"Estoque mínimo de " + p.name}
                    defaultValue={p.minStock}
                    key={p.minStock}
                    onBlur={(e) => {
                      const minStock = Math.max(0, Math.floor(Number(e.target.value) || 0));
                      if (minStock !== p.minStock) updateProduct(p.id, { minStock });
                    }}
                  />
                ) : (
                  p.minStock
                )}
              </TableCell>
              <TableCell>{p.variations.reduce((s, v) => s + v.qty, 0)} un</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

function Metric({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  icon: typeof BarChart3;
  tone: "primary" | "success" | "warning" | "danger";
}) {
  const bg = {
    primary: "bg-primary/10 text-primary",
    success: "bg-success/12 text-success",
    warning: "bg-warning/15 text-warning",
    danger: "bg-danger/12 text-danger",
  }[tone];
  return (
    <div className="card-elevated grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-2xl p-3 sm:gap-3 sm:p-4">
      <div>
        <p className="truncate text-xs text-muted-foreground">{label}</p>
        <p className="truncate text-lg font-bold sm:text-xl">{value}</p>
      </div>
      <div className={`grid h-9 w-9 place-items-center rounded-xl sm:h-10 sm:w-10 ${bg}`}>
        <Icon className="h-5 w-5" />
      </div>
    </div>
  );
}

type SalesList = ReturnType<typeof useStore>["sales"];
type CustomerList = ReturnType<typeof useStore>["customers"];

function ChartCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card-elevated rounded-2xl p-4">
      <h2 className="mb-4 font-bold">{title}</h2>
      <div className="h-72 w-full">{children}</div>
    </section>
  );
}

function SalesRanking({ sales }: { sales: SalesList }) {
  const map = new Map<string, number>();
  sales.forEach((s) =>
    s.items.forEach((i) => map.set(i.productName, (map.get(i.productName) ?? 0) + i.quantity)),
  );
  const data = [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, quantity]) => ({ name, quantity }));

  return (
    <ChartCard title="Produtos mais vendidos">
      {data.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sem vendas ainda.</p>
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 12, right: 12 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis type="number" allowDecimals={false} />
            <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11 }} />
            <Tooltip {...TOOLTIP} formatter={(value) => [`${value} un`, "Vendidas"]} />
            <Bar dataKey="quantity" name="Vendidas" fill="var(--primary)" radius={[0, 6, 6, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

/** Balão dos gráficos com as cores do tema: o padrão é branco e sumia no tema escuro. */
const TOOLTIP = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 12,
  },
  labelStyle: { color: "var(--popover-foreground)" },
  itemStyle: { color: "var(--popover-foreground)" },
  cursor: { fill: "var(--muted)", opacity: 0.4 },
};

/** Valores curtos no eixo, para caber no celular. */
const shortMoney = (value: number) =>
  value >= 1000
    ? `${(value / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`
    : value.toLocaleString("pt-BR");

function CustomerRanking({ sales, customers }: { sales: SalesList; customers: CustomerList }) {
  const map = new Map<string, number>();
  sales.forEach((s) => {
    const name =
      s.customerName || customers.find((c) => c.id === s.customerId)?.name || "Consumidor";
    map.set(name, (map.get(name) ?? 0) + s.total);
  });
  const data = [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, total]) => ({ name, total }));

  return (
    <ChartCard title="Clientes que mais compram">
      {data.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sem vendas ainda.</p>
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ left: 12, right: 12 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis type="number" tickFormatter={shortMoney} tick={{ fontSize: 11 }} />
            <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11 }} />
            <Tooltip {...TOOLTIP} formatter={(value) => [brl(Number(value)), "Compras"]} />
            <Bar dataKey="total" name="Compras" fill="var(--primary)" radius={[0, 6, 6, 0]} />
          </BarChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

function PaymentChart({ sales }: { sales: SalesList }) {
  const map = new Map<string, number>();
  sales.forEach((s) => map.set(s.paymentMethod, (map.get(s.paymentMethod) ?? 0) + s.total));
  const data = [...map.entries()].map(([name, value]) => ({ name, value }));

  return (
    <ChartCard title="Vendas por forma de pagamento">
      {data.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sem vendas ainda.</p>
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              outerRadius="65%"
              label={({ percent }) => `${((percent ?? 0) * 100).toFixed(0)}%`}
            >
              {data.map((entry, index) => (
                <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip {...TOOLTIP} formatter={(value) => brl(Number(value))} />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

function SalesTrendChart({ sales }: { sales: SalesList }) {
  const map = new Map<string, number>();
  sales.forEach((s) => {
    const day = localDay(s.date);
    map.set(day, (map.get(day) ?? 0) + s.total);
  });
  const data = [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([date, total]) => ({
      date: date.split("-").reverse().slice(0, 2).join("/"),
      total,
    }));

  return (
    <ChartCard title="Evolução das vendas">
      {data.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sem vendas ainda.</p>
      ) : (
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ left: 8, right: 12 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} />
            <YAxis tickFormatter={shortMoney} width={48} tick={{ fontSize: 11 }} />
            <Tooltip {...TOOLTIP} formatter={(value) => [brl(Number(value)), "Vendas"]} />
            <Line
              type="monotone"
              dataKey="total"
              name="Vendas"
              stroke="var(--primary)"
              strokeWidth={3}
              dot={{ r: 3 }}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </ChartCard>
  );
}

function MiniCalendar({ customers }: { customers: CustomerList }) {
  const due = customers
    .filter((c) => c.av && c.av.balance > 0 && c.av.dueDate)
    .sort((a, b) => a.av!.dueDate.localeCompare(b.av!.dueDate));
  const open = (id: string) => {
    window.dispatchEvent(new CustomEvent("modah:open-customer", { detail: id }));
  };
  return (
    <section className="card-elevated rounded-2xl p-4">
      <h2 className="mb-3 font-bold">Próximos vencimentos</h2>
      {due.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhuma ficha em aberto.</p>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {due.map((c) => (
            <button
              key={c.id}
              onClick={() => open(c.id)}
              className="flex items-center justify-between rounded-xl bg-muted p-3 text-left text-sm transition hover:bg-accent"
            >
              <span className="truncate font-medium text-primary">{c.name}</span>
              <StatusBadge tone={customerStatus(c) === "atraso" ? "danger" : "warning"}>
                {dateOnly(c.av!.dueDate)}
              </StatusBadge>
            </button>
          ))}
        </div>
      )}
      <p className="mt-2 text-xs text-muted-foreground">
        Clique em um vencimento para abrir a ficha do cliente.
      </p>
    </section>
  );
}
