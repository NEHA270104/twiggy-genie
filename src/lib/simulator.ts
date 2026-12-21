import type { Order } from "@/db/schema";

export const STATUSES = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"] as const;
export type OrderStatus = (typeof STATUSES)[number] | "CANCELLED";

// SIM_SPEED=10 makes a 30-min order finish in 3 min (good for demos and evals).
const SPEED = Number(process.env.SIM_SPEED || 1);

/**
 * The status is derived from time since placement, so no background worker is needed
 * (works on serverless). Timeline in "order minutes":
 *   0-1 PLACED, 1-2 ACCEPTED, 2-(2+prep) PREPARING, then OUT_FOR_DELIVERY until eta, then DELIVERED.
 */
export function orderStatus(o: Pick<Order, "placedAt" | "cancelledAt" | "prepTimeMin" | "etaMin">, now = new Date()) {
  if (o.cancelledAt) return { status: "CANCELLED" as OrderStatus, minutesRemaining: 0 };
  const elapsed = ((now.getTime() - new Date(o.placedAt).getTime()) / 60_000) * SPEED;
  const eta = Math.max(o.etaMin, o.prepTimeMin + 3);
  let status: OrderStatus;
  if (elapsed < 1) status = "PLACED";
  else if (elapsed < 2) status = "ACCEPTED";
  else if (elapsed < 2 + o.prepTimeMin) status = "PREPARING";
  else if (elapsed < eta) status = "OUT_FOR_DELIVERY";
  else status = "DELIVERED";
  return { status, minutesRemaining: Math.max(0, Math.ceil((eta - elapsed) / SPEED)) };
}

export const CANCELLABLE: OrderStatus[] = ["PLACED", "ACCEPTED"];
