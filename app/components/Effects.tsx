"use client";

import { useEffect, useState } from "react";

interface ConfettiPiece {
  id: number;
  left: number;
  color: string;
  delay: number;
  duration: number;
  drift: number;
  rotation: number;
  size: number;
}

const CONFETTI_COLORS = ["#fc8019", "#ff5e3a", "#16a34a", "#facc15", "#ec4899", "#38bdf8"];

function buildConfetti(count: number): ConfettiPiece[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: idx,
    left: 10 + ((idx * 17) % 80),
    color: CONFETTI_COLORS[idx % CONFETTI_COLORS.length],
    delay: (idx % 6) * 45,
    duration: 1100 + (idx % 5) * 180,
    drift: ((idx % 2 === 0 ? 1 : -1) * (24 + (idx % 7) * 14)),
    rotation: (idx % 2 === 0 ? 1 : -1) * (180 + (idx % 4) * 90),
    size: 7 + (idx % 4) * 2,
  }));
}

export function ConfettiBurst({ active, count = 28 }: { active: boolean; count?: number }) {
  const [pieces, setPieces] = useState<ConfettiPiece[]>([]);

  useEffect(() => {
    if (!active) {
      setPieces([]);
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    setPieces(buildConfetti(count));
    const timer = window.setTimeout(() => setPieces([]), 2200);
    return () => window.clearTimeout(timer);
  }, [active, count]);

  if (pieces.length === 0) return null;

  return (
    <div className="confetti-layer" aria-hidden="true">
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece"
          style={
            {
              left: `${p.left}%`,
              width: `${p.size}px`,
              height: `${Math.round(p.size * 0.6)}px`,
              backgroundColor: p.color,
              animationDelay: `${p.delay}ms`,
              animationDuration: `${p.duration}ms`,
              "--confetti-drift": `${p.drift}px`,
              "--confetti-rot": `${p.rotation}deg`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

interface OrderSuccessOverlayProps {
  visible: boolean;
}

export function OrderSuccessOverlay({ visible }: OrderSuccessOverlayProps) {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!visible) {
      setFading(false);
      return;
    }
    const fadeTimer = window.setTimeout(() => setFading(true), 1650);
    return () => window.clearTimeout(fadeTimer);
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      className={`order-success-overlay ${fading ? "fading" : ""}`}
      role="status"
      aria-live="polite"
    >
      <ConfettiBurst active={visible} count={42} />
      <div className="order-success-modal">
        <svg className="success-check-svg" viewBox="0 0 64 64" aria-hidden="true">
          <circle className="success-check-circle" cx="32" cy="32" r="28" />
          <path className="success-check-tick" d="M20 33 L28 41 L44 24" />
        </svg>
        <h2 className="order-success-title">Order placed!</h2>
        <p className="order-success-sub">Genie has sent your order to the kitchen.</p>
      </div>
    </div>
  );
}

export function triggerRipple(event: React.MouseEvent<HTMLElement>) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const button = event.currentTarget;
  const rect = button.getBoundingClientRect();
  const size = Math.max(rect.width, rect.height) * 1.4;
  const ripple = document.createElement("span");
  ripple.className = "btn-ripple";
  ripple.style.width = `${size}px`;
  ripple.style.height = `${size}px`;
  ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
  ripple.style.top = `${event.clientY - rect.top - size / 2}px`;
  button.appendChild(ripple);
  window.setTimeout(() => ripple.remove(), 450);
}
