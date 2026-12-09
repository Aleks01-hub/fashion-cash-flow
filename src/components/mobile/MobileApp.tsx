import type { Permission } from "@/lib/auth";
import { useState } from "react";
import { ShoppingCart, Users, Shirt, ShoppingBasket } from "lucide-react";
import { QuickSaleScreen } from "./QuickSaleScreen";
import { CustomersScreen } from "./CustomersScreen";
import { StockScreen } from "./StockScreen";
import { ReservationsScreen } from "./ReservationsScreen";
import { useAuth } from "@/lib/auth";

const TABS = [
  { id: "vender", label: "Vender", icon: ShoppingCart },
  { id: "fichas", label: "Clientes", icon: Users },
  { id: "estoque", label: "Estoque", icon: Shirt },
  { id: "reservas", label: "Reservas", icon: ShoppingBasket },
] as const;

export function MobileApp() {
  const { can, user } = useAuth();
  const allowedTabs = TABS.filter(
    (t) => t.id === "vender" || can((t.id === "fichas" ? "clientes" : t.id) as Permission),
  );
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("vender");

  return (
    <div className="mx-auto min-h-screen w-full max-w-lg">
      {tab === "vender" && <QuickSaleScreen />}
      {tab === "fichas" && <CustomersScreen />}
      {tab === "estoque" && <StockScreen />}
      {tab === "reservas" && <ReservationsScreen />}

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg border-t border-border bg-card/95 backdrop-blur">
        <ul className="grid grid-cols-4">
          {allowedTabs.map((t) => {
            const active = tab === t.id;
            return (
              <li key={t.id}>
                <button
                  onClick={() => setTab(t.id)}
                  aria-current={active ? "page" : undefined}
                  className={`flex h-16 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                    active ? "text-primary" : "text-muted-foreground"
                  }`}
                >
                  <span
                    className={`grid h-7 w-12 place-items-center rounded-full transition-colors ${active ? "bg-primary/12" : ""}`}
                  >
                    <t.icon className="h-5 w-5" />
                  </span>
                  {t.label}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
