"use client";

import { triggerRipple } from "./Effects";
import type { OrderPreviewOutput } from "./types";

interface OrderPreviewCardProps {
  preview: OrderPreviewOutput;
  disabled: boolean;
  onConfirm: () => void;
  onDecline: () => void;
}

export function OrderPreviewCard({
  preview,
  disabled,
  onConfirm,
  onDecline,
}: OrderPreviewCardProps) {
  const restaurantName = preview.restaurant?.name ?? "Restaurant";
  const items = Array.isArray(preview.items) ? preview.items : [];

  return (
    <div className="order-preview-card receipt-print">
      <div className="receipt-edge receipt-edge-top" aria-hidden="true" />
      <div className="receipt-body">
        <div className="preview-header">
          <div>
            <span className="preview-eyebrow">Order receipt</span>
            <h4 className="preview-restaurant">{restaurantName}</h4>
          </div>
          <span className="preview-eta">⏱ ~{preview.eta_min} min</span>
        </div>

        <ul className="preview-items">
          {items.map((item, idx) => {
            const amount =
              item.line_total ??
              (typeof item.price === "number" ? item.price * item.quantity : undefined);
            return (
              <li key={`${item.dish_id ?? item.name}-${idx}`} className="preview-item">
                <span>
                  {item.name} × {item.quantity}
                </span>
                {amount !== undefined && <span className="tabular">₹{amount}</span>}
              </li>
            );
          })}
        </ul>

        <div className="preview-total-row">
          <span>Total bill</span>
          <strong className="preview-big-total tabular">₹{preview.total}</strong>
        </div>

        {preview.requires_high_value_ack && (
          <div className="preview-warning" role="alert">
            Above ₹2,000 — please confirm
          </div>
        )}

        <div className="preview-actions">
          <button
            type="button"
            className="btn-confirm-green interactive"
            disabled={disabled}
            onClick={(e) => {
              triggerRipple(e);
              onConfirm();
            }}
          >
            Yes, place order
          </button>
          <button
            type="button"
            className="btn-secondary interactive"
            disabled={disabled}
            onClick={(e) => {
              triggerRipple(e);
              onDecline();
            }}
          >
            No
          </button>
        </div>
      </div>
      <div className="receipt-edge receipt-edge-bottom" aria-hidden="true" />
    </div>
  );
}
