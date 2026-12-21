"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, apiFetch } from "./api";
import { ConfettiBurst, triggerRipple } from "./Effects";
import { ORDER_STEPS, type OrderData, type OrderStatus } from "./types";

interface OrderPanelProps {
  token: string;
  refreshTrigger: number;
  onUnauthorized: () => void;
  onOrdersLoaded: (orders: OrderData[]) => void;
}

const STEP_META: Record<
  (typeof ORDER_STEPS)[number],
  { icon: string; label: string }
> = {
  PLACED: { icon: "🧾", label: "Placed" },
  ACCEPTED: { icon: "👍", label: "Accepted" },
  PREPARING: { icon: "👨‍🍳", label: "Preparing" },
  OUT_FOR_DELIVERY: { icon: "🛵", label: "Out for delivery" },
  DELIVERED: { icon: "🎉", label: "Delivered" },
};

export function OrderPanel({
  token,
  refreshTrigger,
  onUnauthorized,
  onOrdersLoaded,
}: OrderPanelProps) {
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deliveredConfetti, setDeliveredConfetti] = useState(false);

  const prevStatusRef = useRef<{ id: string; status: OrderStatus } | null>(null);
  const onOrdersLoadedRef = useRef(onOrdersLoaded);
  onOrdersLoadedRef.current = onOrdersLoaded;

  const loadOrders = useCallback(async () => {
    try {
      const data = await apiFetch<OrderData[]>("/api/orders", {
        token,
        onUnauthorized,
      });
      const list = Array.isArray(data) ? data : [];
      setOrders(list);
      onOrdersLoadedRef.current(list);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setError(err instanceof Error ? err.message : "Failed to load orders");
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders, refreshTrigger]);

  const newest = orders[0] ?? null;

  useEffect(() => {
    if (!newest) return;
    const prev = prevStatusRef.current;
    if (
      prev &&
      prev.id === newest.order_id &&
      prev.status !== "DELIVERED" &&
      newest.status === "DELIVERED"
    ) {
      setDeliveredConfetti(true);
      const t = window.setTimeout(() => setDeliveredConfetti(false), 2300);
      prevStatusRef.current = { id: newest.order_id, status: newest.status };
      return () => window.clearTimeout(t);
    }
    prevStatusRef.current = { id: newest.order_id, status: newest.status };
  }, [newest]);

  const shouldPoll =
    newest !== null &&
    newest.status !== "DELIVERED" &&
    newest.status !== "CANCELLED";

  useEffect(() => {
    if (!shouldPoll) return;
    const timer = window.setInterval(() => {
      void loadOrders();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [shouldPoll, loadOrders]);

  async function handleCancel(orderId: string) {
    setCancelling(true);
    setError(null);
    try {
      const updated = await apiFetch<OrderData>(`/api/orders/${orderId}/cancel`, {
        method: "POST",
        token,
        onUnauthorized,
      });
      setOrders((prev) => {
        const next = prev.map((o) =>
          o.order_id === updated.order_id ? updated : o,
        );
        onOrdersLoadedRef.current(next);
        return next;
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setError(err instanceof Error ? err.message : "Could not cancel order");
    } finally {
      setCancelling(false);
    }
  }

  const activeStepIndex =
    newest && newest.status !== "CANCELLED"
      ? ORDER_STEPS.indexOf(newest.status)
      : -1;
  const fillPercent =
    activeStepIndex > 0 ? (activeStepIndex / (ORDER_STEPS.length - 1)) * 100 : 0;

  return (
    <section
      className="card card-glass side-card order-panel enter-side-2"
      aria-label="Your order"
    >
      <ConfettiBurst active={deliveredConfetti} count={24} />

      <div className="side-card-header">
        <h3 className="side-card-title">Your order</h3>
        {newest && newest.status !== "CANCELLED" && newest.status !== "DELIVERED" && (
          <span className="eta-pill">⏱ ~{newest.minutes_remaining} min</span>
        )}
        {newest && newest.status === "DELIVERED" && (
          <span className="delivered-pill">🎉 Delivered</span>
        )}
        {newest && newest.status === "CANCELLED" && (
          <span className="cancelled-pill">CANCELLED</span>
        )}
      </div>

      {error && (
        <div className="inline-error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="skeleton-stack" aria-label="Loading orders">
          <div className="skeleton-line wide" />
          <div className="skeleton-line" />
          <div className="skeleton-line short" />
        </div>
      ) : !newest ? (
        <p className="empty-side-text">No active orders yet</p>
      ) : (
        <div className="order-content">
          <div className="side-restaurant-row">
            <span className="side-restaurant-name">{newest.restaurant.name}</span>
          </div>

          {newest.status === "CANCELLED" ? (
            <div className="cancelled-banner">Order cancelled</div>
          ) : (
            <div className="tracker-wrap">
              <div className="tracker-progress-track" aria-hidden="true">
                <div
                  className="tracker-progress-fill"
                  style={{ width: `${fillPercent}%` }}
                />
                {newest.status === "OUT_FOR_DELIVERY" && (
                  <span
                    className="riding-scooter"
                    style={{ left: `${Math.min(88, Math.max(62, fillPercent))}%` }}
                  >
                    <span className="exhaust-puff" />
                    🛵
                  </span>
                )}
              </div>

              <ol className="order-tracker" aria-label="Order progress">
                {ORDER_STEPS.map((step, index) => {
                  const isDone = index <= activeStepIndex;
                  const isCurrent = index === activeStepIndex;
                  const meta = STEP_META[step];
                  return (
                    <li
                      key={step}
                      className={`tracker-step ${isDone ? "done" : ""} ${isCurrent ? "current" : ""}`}
                    >
                      <span
                        className={`tracker-emoji-badge ${
                          isCurrent && step === "PREPARING" ? "steaming" : ""
                        }`}
                        aria-hidden="true"
                      >
                        {isCurrent && step === "PREPARING" && (
                          <span className="steam-wisps">
                            <span className="steam-wisp" />
                            <span className="steam-wisp" />
                          </span>
                        )}
                        {meta.icon}
                      </span>
                      <span className="tracker-label">{meta.label}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          <ul className="side-items-list">
            {newest.items.map((item, idx) => (
              <li key={`${item.dishId ?? item.name}-${idx}`} className="side-item-row">
                <span className="side-item-name">
                  {item.quantity} × {item.name}
                </span>
                <span className="side-item-price tabular">
                  ₹{item.price * item.quantity}
                </span>
              </li>
            ))}
          </ul>

          <div className="side-total-row">
            <span>Total</span>
            <strong className="tabular">₹{newest.total}</strong>
          </div>

          {newest.can_cancel && (
            <button
              type="button"
              className="btn-cancel-order interactive"
              disabled={cancelling}
              onClick={(e) => {
                triggerRipple(e);
                void handleCancel(newest.order_id);
              }}
            >
              {cancelling ? "Cancelling..." : "Cancel order"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
