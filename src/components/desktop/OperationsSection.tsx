import { useState } from "react";
import {
  ArrowDownToLine,
  BarChart3,
  CalendarDays,
  Package,
  ShoppingBasket,
  ShoppingCart,
  Truck,
  Wallet,
} from "lucide-react";
import { ReservationsScreen } from "@/components/mobile/ReservationsScreen";
import { CashTab } from "./operations/CashTab";
import { StockTab, StockMovementsTab } from "./operations/StockTabs";
import { PurchasesTab, SuppliersTab } from "./operations/SupplyTabs";
import { ReportsTab } from "./operations/ReportsTab";
import { AgendaTab } from "./operations/AgendaTab";

const tabs = [
  ["caixa", "Caixa", Wallet],
  ["reservas", "Reservas", ShoppingBasket],
  ["estoque", "Estoque", Package],
  ["movimentacoes", "Movimentações", ArrowDownToLine],
  ["compras", "Compras", ShoppingCart],
  ["fornecedores", "Fornecedores", Truck],
  ["relatorios", "Relatórios", BarChart3],
  ["eventos", "Agenda", CalendarDays],
] as const;

export function OperationsSection() {
  const [tab, setTab] = useState<(typeof tabs)[number][0]>("caixa");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 rounded-2xl border bg-card p-2">
        {tabs.map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={
              "flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium " +
              (tab === id ? "bg-primary text-primary-foreground" : "hover:bg-muted")
            }
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>
      {tab === "caixa" && <CashTab />}
      {tab === "reservas" && <ReservationsScreen embedded />}
      {tab === "estoque" && <StockTab />}
      {tab === "movimentacoes" && <StockMovementsTab />}
      {tab === "compras" && <PurchasesTab />}
      {tab === "fornecedores" && <SuppliersTab />}
      {tab === "relatorios" && <ReportsTab />}
      {tab === "eventos" && <AgendaTab />}
    </div>
  );
}
