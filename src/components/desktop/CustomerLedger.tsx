import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Minus,
  MessageCircle,
  CalendarDays,
  Pencil,
  Download,
  Send,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/StatusBadge";
import { customerStatus, useStore } from "@/lib/store";
import { brl, dateTime, parseMoney } from "@/lib/format";
import { whatsAppNumber } from "@/lib/settings";
import { LedgerPurchaseForm } from "@/components/LedgerPurchaseForm";
import { printCustomerPdf } from "@/lib/customer-pdf";
import type { Customer } from "@/lib/mock-data";

type Entry = { id: string; date: string; kind: "compra" | "abate"; amount: number; label: string };

export function CustomerLedger({
  customer,
  onBack,
  onEdit,
}: {
  customer: Customer;
  onBack: () => void;
  onEdit: () => void;
}) {
  const { addLedgerPayment, updateCustomer, setAvPlan } = useStore();
  const [planOpen, setPlanOpen] = useState(false);
  const [planInstallments, setPlanInstallments] = useState(customer.av?.plan?.installments ?? 1);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("Pix");

  const rows = useMemo(() => {
    const entries: Entry[] = [
      ...customer.purchases.map((p) => ({
        id: p.id,
        date: p.date,
        kind: "compra" as const,
        amount: p.price,
        label: p.items,
      })),
      ...customer.payments.map((p) => ({
        id: p.id,
        date: p.date,
        kind: "abate" as const,
        amount: p.amount,
        label: p.method,
      })),
    ].sort((a, b) => a.date.localeCompare(b.date));
    let bal = 0;
    return entries.map((e, i) => {
      bal = e.kind === "compra" ? bal + e.amount : Math.max(0, bal - e.amount);
      return { ...e, first: i === 0, result: bal };
    });
  }, [customer]);

  const balance = customer.av?.balance ?? 0;
  const quitada = balance <= 0;
  const late = customerStatus(customer) === "atraso";
  const value = parseMoney(amount);
  const plan = customer.av?.plan;
  const planAmount =
    plan && plan.installments > 1 ? balance / (plan.remainingInstallments ?? plan.installments) : 0;
  const suggestions = [2, 3, 4, 6, 12].filter((n) => balance > 0 && balance / n >= 20);

  const exportText = useMemo(() => {
    const situacao = quitada ? "Quitada" : late ? "Em atraso" : "Em dia";
    const lines: string[] = [
      `FICHA DO CLIENTE — ${customer.name}`,
      `Telefone: ${customer.whatsapp}`,
      `Situação: ${situacao}`,
      customer.notes ? `Obs: ${customer.notes}` : "",
      "",
      "LANÇAMENTOS",
      ...rows.flatMap((r) => {
        const mark = r.first ? "T=" : r.kind === "compra" ? "+" : "−";
        const base = `${mark} ${brl(r.amount)} (${dateTime(r.date)}) ${r.label}`;
        return r.first ? [base] : [base, `${r.kind === "compra" ? "T=" : "R="} ${brl(r.result)}`];
      }),
      "",
      `TOTAL DEVEDOR: ${brl(balance)}`,
    ].filter((l) => l !== "");
    return lines.join("\n");
  }, [customer, rows, balance, quitada, late]);

  const whatsappShare = `https://wa.me/${whatsAppNumber(customer.whatsapp)}?text=${encodeURIComponent(exportText)}`;

  return (
    <section className="card-elevated rounded-2xl p-4 md:p-6">
      <Button variant="ghost" size="sm" onClick={onBack} className="mb-2">
        <ArrowLeft className="h-4 w-4" /> Clientes
      </Button>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold uppercase tracking-wide">Ficha do Cliente</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => printCustomerPdf(customer)}>
            <Download className="h-4 w-4" /> Baixar PDF
          </Button>
          <Button asChild variant="outline" size="sm">
            <a href={whatsappShare} target="_blank" rel="noreferrer">
              <Send className="h-4 w-4" /> Enviar por WhatsApp
            </a>
          </Button>
          <Button variant="outline" size="sm" onClick={onEdit}>
            <Pencil className="h-4 w-4" /> Editar cliente
          </Button>
        </div>
      </div>

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl bg-muted p-3">
          <p className="text-xs text-muted-foreground">Nascimento</p>
          <b>
            {customer.birthDate
              ? new Date(customer.birthDate + "T12:00:00").toLocaleDateString("pt-BR")
              : "Não informado"}
          </b>
        </div>
        <div className="rounded-xl bg-muted p-3">
          <p className="text-xs text-muted-foreground">Tamanho</p>
          <b>{customer.preferredSize}</b>
        </div>
        <div className="rounded-xl bg-muted p-3">
          <p className="text-xs text-muted-foreground">Total comprado</p>
          <b>{brl(customer.purchases.reduce((n, p) => n + p.price, 0))}</b>
        </div>
        <div className="rounded-xl bg-muted p-3">
          <p className="text-xs text-muted-foreground">Compras</p>
          <b>{customer.purchases.length}</b>
        </div>
      </div>
      <div className="mb-4 grid gap-2 md:grid-cols-2">
        <div className="rounded-xl border p-3 text-sm">
          <p className="flex items-center gap-2 font-semibold">
            <CalendarDays className="h-4 w-4 text-primary" /> Endereço
          </p>
          <p className="mt-1 text-muted-foreground">{customer.address || "Não informado"}</p>
        </div>
        <Button asChild variant="outline" className="justify-start">
          <a
            href={`https://wa.me/${whatsAppNumber(customer.whatsapp)}`}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle className="h-4 w-4" />
            Abrir WhatsApp
          </a>
        </Button>
      </div>
      <div className="grid gap-3 border-b border-border pb-4 sm:grid-cols-2">
        <div className="space-y-1 text-sm">
          <p>
            <span className="text-muted-foreground">Nome:</span> <b>{customer.name}</b>
          </p>
          <p>
            <span className="text-muted-foreground">Tel:</span> {customer.whatsapp}
          </p>
          <p>
            <span className="text-muted-foreground">Nascimento:</span>{" "}
            {customer.birthDate
              ? new Date(customer.birthDate + "T12:00:00").toLocaleDateString("pt-BR")
              : "Não informado"}
          </p>
        </div>
        <div className="space-y-1 text-sm">
          <p className="flex items-center gap-2">
            <span className="text-muted-foreground">Situação:</span>
            {quitada ? (
              <StatusBadge tone="success">Quitada</StatusBadge>
            ) : late ? (
              <StatusBadge tone="danger">Em atraso</StatusBadge>
            ) : (
              <StatusBadge tone="success">Em dia</StatusBadge>
            )}
          </p>
          <Textarea
            placeholder="Obs:"
            className="min-h-[60px]"
            value={customer.notes ?? ""}
            onChange={(e) => updateCustomer(customer.id, { notes: e.target.value })}
          />
        </div>
      </div>

      <div className="max-h-[60vh] overflow-y-auto py-4 font-mono text-sm">
        {quitada && rows.length > 0 ? (
          <p className="rounded-xl bg-success/12 p-3 text-success">Conta quitada — ficha zerada.</p>
        ) : rows.length === 0 ? (
          <p className="text-muted-foreground">Nenhum lançamento.</p>
        ) : (
          rows.map((r) => (
            <div key={r.id} className="mb-2">
              <div className="flex items-baseline gap-3">
                <span className="w-6 text-muted-foreground">
                  {r.first ? "T=" : r.kind === "compra" ? "+" : "−"}
                </span>
                <span
                  className={`w-28 text-right font-semibold ${r.kind === "abate" ? "text-success" : ""}`}
                >
                  {brl(r.amount)}
                </span>
                <span className="text-xs text-muted-foreground">({dateTime(r.date)})</span>
                <span className="truncate text-xs text-muted-foreground">{r.label}</span>
              </div>
              {!r.first && (
                <div
                  className="flex items-baseline gap-3 border-t border-foreground/40 pt-1"
                  style={{ width: "10.5rem" }}
                >
                  <span className="w-6 text-muted-foreground">
                    {r.kind === "compra" ? "T=" : "R="}
                  </span>
                  <span className="w-28 text-right font-bold">{brl(r.result)}</span>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      <div className="mb-3 rounded-xl border border-primary/20 bg-primary/5 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs text-muted-foreground">Divisão da conta</p>
            <p className="font-semibold">
              {plan?.installments && plan.installments > 1
                ? `${plan.remainingInstallments ?? plan.installments}x de ${brl(planAmount)}`
                : "1x — pagamento livre"}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => setPlanOpen(true)}>
            Dividir / alterar
          </Button>
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          Novas compras entram no mesmo saldo e recalculam o valor sugerido das parcelas.
        </p>
      </div>

      <div className="flex items-center justify-between border-t border-border pt-3">
        <span className="font-bold uppercase">Total devedor</span>
        <span className="text-xl font-bold">{brl(balance)}</span>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
        <Input
          placeholder="Valor pago (R$)"
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
        <select
          className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
        >
          {["Pix", "Dinheiro", "Cartão Débito", "Cartão Crédito"].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
        <Button
          variant="outline"
          disabled={value <= 0 || quitada}
          onClick={() => {
            addLedgerPayment(customer.id, value, method);
            setAmount("");
          }}
        >
          <Minus className="h-4 w-4" /> Abater
        </Button>
      </div>
      <div className="mt-4 border-t border-border pt-4">
        <LedgerPurchaseForm customerId={customer.id} />
      </div>
    </section>
  );
}
