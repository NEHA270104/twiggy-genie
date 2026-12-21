"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, apiFetch } from "./api";
import { triggerRipple } from "./Effects";
import type { CartData } from "./types";

interface CartPanelProps {
  token: string;
  refreshTrigger: number;
  bumpTrigger: number;
  isStreaming: boolean;
  onSendMessage: (text: string) => void;
  onUnauthorized: () => void;
  cartRef: React.RefObject<HTMLElement | null>;
}

function useAnimatedNumber(target: number, durationMs = 340): number {
  const [display, setDisplay] = useState(target);
  const displayRef = useRef(target);

  useEffect(() => {
    const start = displayRef.current;
    if (start === target) return;

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      displayRef.current = target;
      setDisplay(target);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(start + (target - start) * eased);
      displayRef.current = current;
      setDisplay(current);
      if (progress < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, durationMs]);

  return display;
}

export function CartPanel({
  token,
  refreshTrigger,
  bumpTrigger,
  isStreaming,
  onSendMessage,
  onUnauthorized,
  cartRef,
}: CartPanelProps) {
  const [cart, setCart] = useState<CartData | null>(null);
  const [loading, setLoading] = useState(true);
  const [clearing, setClearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [badgeBumping, setBadgeBumping] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const loadCart = useCallback(async () => {
    try {
      const data = await apiFetch<CartData>("/api/cart", {
        token,
        onUnauthorized,
      });
      setCart(data);
      setError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setError(err instanceof Error ? err.message : "Failed to load cart");
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    void loadCart();
  }, [loadCart, refreshTrigger]);

  useEffect(() => {
    if (bumpTrigger === 0) return;
    setBadgeBumping(true);
    const timer = window.setTimeout(() => setBadgeBumping(false), 380);
    return () => window.clearTimeout(timer);
  }, [bumpTrigger]);

  async function handleClearCart() {
    setClearing(true);
    setError(null);
    try {
      const cleared = await apiFetch<CartData>("/api/cart", {
        method: "DELETE",
        token,
        onUnauthorized,
      });
      setCart(cleared);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setError(err instanceof Error ? err.message : "Failed to clear cart");
    } finally {
      setClearing(false);
    }
  }

  const isEmpty = !cart || cart.items.length === 0;
  const itemCount = cart ? cart.items.reduce((sum, i) => sum + i.quantity, 0) : 0;
  const animatedTotal = useAnimatedNumber(cart?.total ?? 0);
  const budgetRatio = cart && cart.budget > 0 ? Math.min(100, (cart.total / cart.budget) * 100) : 0;

  return (
    <section
      ref={cartRef}
      className={`card card-glass side-card cart-panel enter-side-1 ${mobileOpen ? "mobile-open" : ""}`}
      aria-label="Your cart"
    >
      <button
        type="button"
        className="mobile-sheet-toggle"
        onClick={() => setMobileOpen((prev) => !prev)}
        aria-expanded={mobileOpen}
        aria-label={mobileOpen ? "Collapse cart sheet" : "Expand cart sheet"}
      >
        <span className="mobile-sheet-handle" aria-hidden="true" />
        <span className="mobile-sheet-summary">
          <span>
            🛒 Your cart{" "}
            <span className={`cart-count-badge ${badgeBumping ? "bump" : ""}`}>
              {itemCount}
            </span>
          </span>
          <span className="mobile-sheet-right">
            {!isEmpty && <strong className="tabular">₹{animatedTotal}</strong>}
            <span aria-hidden="true">{mobileOpen ? "▼" : "▲"}</span>
          </span>
        </span>
      </button>

      <div className="cart-panel-body">
        <div className="side-card-header desktop-only-header">
          <div className="cart-title-row">
            <h3 className="side-card-title">Your cart</h3>
            {itemCount > 0 && (
              <span className={`cart-count-badge ${badgeBumping ? "bump" : ""}`}>
                {itemCount}
              </span>
            )}
          </div>
          {!isEmpty && (
            <button
              type="button"
              className="btn-link-danger interactive"
              disabled={clearing}
              onClick={(e) => {
                triggerRipple(e);
                void handleClearCart();
              }}
            >
              {clearing ? "Clearing..." : "Clear cart"}
            </button>
          )}
        </div>

        {error && (
          <div className="inline-error" role="alert">
            {error}
          </div>
        )}

        {loading ? (
          <div className="skeleton-stack" aria-label="Loading cart">
            <div className="skeleton-line wide" />
            <div className="skeleton-line" />
            <div className="skeleton-line short" />
          </div>
        ) : isEmpty ? (
          <div className="empty-cart-box">
            <span className="bobbing-cart" aria-hidden="true">
              🛒
            </span>
            <p className="empty-side-text">Hungry? Ask Genie!</p>
          </div>
        ) : (
          <div className="cart-content">
            {cart.restaurant && (
              <div className="side-restaurant-row">
                <span className="side-restaurant-name">{cart.restaurant.name}</span>
                <div className="side-restaurant-actions">
                  {!cart.restaurant.is_open && (
                    <span className="closed-pill">Closed</span>
                  )}
                  <button
                    type="button"
                    className="btn-link-danger mobile-clear-btn"
                    disabled={clearing}
                    onClick={() => void handleClearCart()}
                  >
                    {clearing ? "Clearing..." : "Clear"}
                  </button>
                </div>
              </div>
            )}

            <ul className="side-items-list">
              {cart.items.map((item) => (
                <li key={item.dish_id} className="side-item-row cart-item-row">
                  <div className="cart-item-info">
                    <span className="side-item-name">{item.name}</span>
                    <span className="cart-item-unit tabular">
                      ₹{item.price} × {item.quantity}
                    </span>
                  </div>

                  <div className="cart-item-controls">
                    <div className="qty-stepper">
                      <button
                        type="button"
                        className="qty-btn interactive"
                        disabled={isStreaming}
                        aria-label={`Remove one ${item.name}`}
                        onClick={(e) => {
                          triggerRipple(e);
                          onSendMessage(`remove one ${item.name}`);
                        }}
                      >
                        −
                      </button>
                      <span className="qty-value tabular">{item.quantity}</span>
                      <button
                        type="button"
                        className="qty-btn interactive"
                        disabled={isStreaming}
                        aria-label={`Add one more ${item.name}`}
                        onClick={(e) => {
                          triggerRipple(e);
                          onSendMessage(`add one more ${item.name}`);
                        }}
                      >
                        +
                      </button>
                    </div>
                    <span className="side-item-price tabular">₹{item.line_total}</span>
                  </div>
                </li>
              ))}
            </ul>

            <div className="side-total-row">
              <span>Total</span>
              <strong className="cart-total-num tabular">₹{animatedTotal}</strong>
            </div>

            <div className="budget-meter">
              <div className="budget-meter-labels">
                <span>Budget</span>
                <span className="tabular">
                  ₹{animatedTotal} / ₹{cart.budget}
                </span>
              </div>
              <div
                className="budget-track"
                role="progressbar"
                aria-valuenow={cart.total}
                aria-valuemin={0}
                aria-valuemax={cart.budget}
                aria-label="Cart budget progress"
              >
                <div
                  className={`budget-fill ${cart.over_budget ? "over" : ""}`}
                  style={{ width: `${budgetRatio}%` }}
                />
              </div>
            </div>

            {cart.over_budget && (
              <div className="budget-warning" role="status">
                Over your ₹{cart.budget} budget
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
