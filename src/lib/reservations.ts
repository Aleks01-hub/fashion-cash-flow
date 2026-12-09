import type { Reservation } from "./mock-data";
import type { ReservationItem } from "./store";

export const reservationItems = (reservation: Reservation): ReservationItem[] => {
  try {
    return JSON.parse(reservation.itemsJson) as ReservationItem[];
  } catch {
    return [];
  }
};

export const variationId = (productId: string, color: string, size: string) =>
  `${productId}|${color}|${size}`;

/** Peças fora da prateleira agora, por variação. O estoque disponível já desconta estas. */
export const heldByVariation = (reservations: Reservation[]) => {
  const held = new Map<string, { reserved: number; inBag: number }>();
  for (const reservation of reservations) {
    if (reservation.status !== "aberta") continue;
    for (const item of reservationItems(reservation)) {
      const key = variationId(item.productId, item.color, item.size);
      const entry = held.get(key) ?? { reserved: 0, inBag: 0 };
      if (reservation.kind === "bag") entry.inBag += item.quantity;
      else entry.reserved += item.quantity;
      held.set(key, entry);
    }
  }
  return held;
};
