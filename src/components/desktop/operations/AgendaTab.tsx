import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { dateOnly, localDay } from "@/lib/format";
import { importLocal } from "@/lib/import-local";
import { useStore } from "@/lib/store";
import { useResource } from "@/lib/use-resource";

type StoreEvent = { id: string; date: string; title: string; type: string; notes: string };
type Entry = StoreEvent & { customerId?: string };

const TYPES = ["Importante", "Promoção", "Feriado", "Aniversário"];
const WEEK = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const chip = (type: string) =>
  type === "Aniversário" ? "bg-warning/15 text-warning" : "bg-primary/10 text-primary";

export function AgendaTab() {
  const { customers } = useStore();
  const { data: events, loading, load, run } = useResource<StoreEvent[]>("/api/events", []);
  const [cursor, setCursor] = useState(() => new Date());
  const [date, setDate] = useState("");
  const [title, setTitle] = useState("");
  const [type, setType] = useState(TYPES[0]!);
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (loading) return;
    void importLocal<StoreEvent>("modah:events", "/api/events", events.length, (e) => ({
      date: e.date,
      title: e.title,
      type: e.type,
      notes: e.notes,
    })).then((imported) => {
      if (imported) void load();
    });
  }, [loading, events.length, load]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const days = new Date(year, month + 1, 0).getDate();
  const offset = (new Date(year, month, 1).getDay() + 6) % 7;
  const monthKey = localDay(new Date(year, month, 1)).slice(0, 7);
  const monthName = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(
    cursor,
  );

  const birthdays: Entry[] = customers
    .filter((c) => c.birthDate && c.birthDate.slice(5, 7) === monthKey.slice(5, 7))
    .map((c) => ({
      id: "birthday-" + c.id,
      customerId: c.id,
      date: `${monthKey}-${c.birthDate.slice(8, 10)}`,
      title: "Aniversário de " + c.name,
      type: "Aniversário",
      notes: "",
    }));
  const entries: Entry[] = [
    ...events.filter((e) => e.date.slice(0, 7) === monthKey),
    ...birthdays,
  ].sort((a, b) => a.date.localeCompare(b.date));
  const ofDay = (day: number) => entries.filter((e) => Number(e.date.slice(8, 10)) === day);
  const openCustomer = (entry: Entry) => {
    if (entry.customerId)
      window.dispatchEvent(new CustomEvent("modah:open-customer", { detail: entry.customerId }));
  };

  const add = async () => {
    if (!date || !title.trim()) return;
    if (
      await run(() =>
        api.post("/api/events", { date, title: title.trim(), type, notes: notes.trim() }),
      )
    ) {
      setCursor(new Date(date + "T12:00:00"));
      setDate("");
      setTitle("");
      setNotes("");
    }
  };

  return (
    <section className="space-y-4">
      <div className="card-elevated rounded-2xl p-2 sm:p-4">
        <div className="mb-4 flex items-center justify-between">
          <Button
            variant="outline"
            size="icon"
            aria-label="Mês anterior"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <h2 className="text-lg font-bold">
            {monthName.charAt(0).toUpperCase() + monthName.slice(1)}
          </h2>
          <Button
            variant="outline"
            size="icon"
            aria-label="Próximo mês"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <div className="grid grid-cols-7 border-l border-t text-xs">
          {WEEK.map((d) => (
            <div key={d} className="border-b border-r bg-muted py-2 text-center font-semibold">
              {d}
            </div>
          ))}
          {Array.from({ length: offset }, (_, i) => (
            <div key={"empty" + i} className="border-b border-r bg-muted/30" />
          ))}
          {Array.from({ length: days }, (_, i) => i + 1).map((day) => (
            <div key={day} className="min-h-12 min-w-0 border-b border-r p-1 sm:min-h-24 sm:p-2">
              <div className="mb-1 text-right font-semibold">{day}</div>
              {/* No celular não cabe texto: um ponto por evento, e a lista abaixo mostra os detalhes. */}
              <div className="flex flex-wrap gap-0.5 sm:hidden">
                {ofDay(day).map((e) => (
                  <span
                    key={e.id}
                    className={
                      "h-2 w-2 rounded-full " +
                      (e.type === "Aniversário" ? "bg-warning" : "bg-primary")
                    }
                  />
                ))}
              </div>
              <div className="hidden space-y-1 sm:block">
                {ofDay(day).map((e) => (
                  <button
                    key={e.id}
                    onClick={() => openCustomer(e)}
                    className={
                      "w-full truncate rounded-md px-2 py-1 text-left text-[11px] " + chip(e.type)
                    }
                  >
                    {e.title}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card-elevated rounded-2xl p-4">
        <h3 className="mb-3 font-bold">Eventos do mês</h3>
        {entries.length === 0 && (
          <p className="text-sm text-muted-foreground">Nenhum evento neste mês.</p>
        )}
        <div className="space-y-2">
          {entries.map((e) => (
            <div
              key={e.id}
              className="flex items-center justify-between gap-3 rounded-xl bg-muted p-3 text-sm"
            >
              <button type="button" className="min-w-0 text-left" onClick={() => openCustomer(e)}>
                <span className={"mr-2 rounded-md px-2 py-0.5 text-[11px] " + chip(e.type)}>
                  {e.type}
                </span>
                <b>{dateOnly(e.date).slice(0, 5)}</b> · {e.title}
                {e.notes && <span className="block text-xs text-muted-foreground">{e.notes}</span>}
              </button>
              {!e.customerId && (
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Excluir ${e.title}`}
                  onClick={() => {
                    if (window.confirm(`Excluir o evento "${e.title}"?`))
                      void run(() => api.delete("/api/events/" + e.id));
                  }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
        </div>
      </div>

      <div className="card-elevated space-y-3 rounded-2xl p-4">
        <h3 className="font-bold">Adicionar evento</h3>
        <div className="grid gap-2 md:grid-cols-5">
          <Input
            type="date"
            aria-label="Data"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          <Input placeholder="Título" value={title} onChange={(e) => setTitle(e.target.value)} />
          <select
            aria-label="Tipo"
            className="h-10 rounded-md border bg-background px-3 text-sm"
            value={type}
            onChange={(e) => setType(e.target.value)}
          >
            {TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <Input
            placeholder="Observações"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <Button onClick={add} disabled={!date || !title.trim()}>
            Adicionar
          </Button>
        </div>
      </div>
    </section>
  );
}
