import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useStore } from "@/lib/store";
import { parseMoney } from "@/lib/format";

/** Lança um valor direto na ficha: serve para trazer o que já estava anotado no caderno. */
export function LedgerPurchaseForm({ customerId }: { customerId: string }) {
  const { addLedgerPurchase } = useStore();
  const [items, setItems] = useState("");
  const [price, setPrice] = useState("");
  const value = parseMoney(price);

  return (
    <form
      className="space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (!items.trim() || value <= 0) return;
        addLedgerPurchase(customerId, items.trim(), value);
        setItems("");
        setPrice("");
      }}
    >
      <p className="text-sm font-semibold">Lançar valor na ficha (sem baixar estoque)</p>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_auto]">
        <Input
          placeholder="O que é? Ex.: saldo do caderno"
          value={items}
          onChange={(e) => setItems(e.target.value)}
        />
        <Input
          placeholder="Valor (R$)"
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
        />
        <Button type="submit" variant="outline" disabled={!items.trim() || value <= 0}>
          <Plus className="h-4 w-4" /> Lançar
        </Button>
      </div>
    </form>
  );
}
