export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

/** "2030-01-31" é um dia, não um instante: sem o horário o navegador mostraria o dia anterior no Brasil. */
export const dateOnly = (iso: string) =>
  new Date(iso.length === 10 ? iso + "T12:00:00" : iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });

/** O dia (AAAA-MM-DD) no fuso da loja. `toISOString` daria o dia de Londres, errado depois das 21h. */
export const localDay = (value: string | Date = new Date()) => {
  const date = typeof value === "string" ? new Date(value) : value;
  const two = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
};

/** Aceita "10,50", "10.50", "1.234,56" e "R$ 80". */
export const parseMoney = (text: string) => {
  let value = text.replace(/[^0-9,.-]/g, "");
  if (value.includes(",")) value = value.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(value)) value = value.replace(/\./g, "");
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

export const isOverdue = (dueDate?: string | null) =>
  !!dueDate && new Date(dueDate + "T23:59:59").getTime() < new Date().getTime();
