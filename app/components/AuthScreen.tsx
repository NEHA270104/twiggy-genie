"use client";

import { useState, type FormEvent } from "react";
import { ApiError, apiFetch } from "./api";
import { triggerRipple } from "./Effects";
import { ALLERGENS, CITIES, DIETS, type City, type Diet } from "./types";

interface AuthScreenProps {
  onSuccess: (token: string) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

type AuthTab = "login" | "signup";

const FLOATING_FOODS = [
  { emoji: "🍕", left: "8%", delay: "0s", duration: "13s" },
  { emoji: "🍛", left: "22%", delay: "2.4s", duration: "15s" },
  { emoji: "🥟", left: "44%", delay: "1.1s", duration: "12s" },
  { emoji: "🍜", left: "68%", delay: "3.6s", duration: "16s" },
  { emoji: "🍩", left: "86%", delay: "0.7s", duration: "14s" },
  { emoji: "🍕", left: "58%", delay: "5.2s", duration: "17s" },
  { emoji: "🍛", left: "32%", delay: "6.8s", duration: "14.5s" },
];

export function AuthScreen({ onSuccess, theme, onToggleTheme }: AuthScreenProps) {
  const [tab, setTab] = useState<AuthTab>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Signup fields
  const [name, setName] = useState("");
  const [city, setCity] = useState<City>("Bengaluru");
  const [address, setAddress] = useState("");
  const [diet, setDiet] = useState<Diet>("veg");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budgetInput, setBudgetInput] = useState("500");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleAllergen(value: string) {
    setAllergens((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value],
    );
  }

  function switchTab(next: AuthTab) {
    setTab(next);
    setError(null);
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    if (tab === "signup") {
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
      const parsedBudget = Number(budgetInput);
      if (!Number.isInteger(parsedBudget) || parsedBudget <= 0) {
        setError("Budget must be a positive whole number in rupees.");
        return;
      }
    }

    setSubmitting(true);
    try {
      if (tab === "login") {
        const res = await apiFetch<{ token: string }>("/api/auth/login", {
          method: "POST",
          body: { email: email.trim(), password },
        });
        onSuccess(res.token);
      } else {
        const res = await apiFetch<{ token: string }>("/api/auth/signup", {
          method: "POST",
          body: {
            email: email.trim(),
            password,
            name: name.trim() || undefined,
            address: address.trim() || undefined,
            city,
            diet,
            allergens,
            budget: Number(budgetInput),
          },
        });
        onSuccess(res.token);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Unable to reach the server. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-bg-effects" aria-hidden="true">
        <span className="auth-blob blob-1" />
        <span className="auth-blob blob-2" />
        <span className="auth-blob blob-3" />
        {FLOATING_FOODS.map((item, idx) => (
          <span
            key={idx}
            className="floating-emoji"
            style={{
              left: item.left,
              animationDelay: item.delay,
              animationDuration: item.duration,
            }}
          >
            {item.emoji}
          </span>
        ))}
      </div>

      <button
        type="button"
        className="auth-theme-toggle icon-btn"
        onClick={(e) => {
          triggerRipple(e);
          onToggleTheme();
        }}
        aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
        aria-pressed={theme === "dark"}
        title={theme === "dark" ? "Light mode" : "Dark mode"}
      >
        <span className={`theme-icon-rotator ${theme === "dark" ? "is-dark" : ""}`}>
          {theme === "dark" ? "🌙" : "☀️"}
        </span>
      </button>

      <div className="auth-card card-glass">
        <div className="auth-brand">
          <div className="brand-mark" aria-hidden="true">
            🧞
          </div>
          <div>
            <h1 className="auth-title">Twiggy Genie</h1>
            <p className="auth-subtitle">Your AI food-ordering assistant</p>
          </div>
        </div>

        <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "login"}
            className={`auth-tab ${tab === "login" ? "active" : ""}`}
            onClick={() => switchTab("login")}
          >
            Login
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "signup"}
            className={`auth-tab ${tab === "signup" ? "active" : ""}`}
            onClick={() => switchTab("signup")}
          >
            Sign up
          </button>
        </div>

        {error && (
          <div className="error-banner" role="alert">
            {error}
          </div>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          {tab === "signup" && (
            <div className="form-field">
              <label htmlFor="signup-name">Name</label>
              <input
                id="signup-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                autoComplete="name"
                required
              />
            </div>
          )}

          <div className="form-field">
            <label htmlFor="auth-email">Email</label>
            <input
              id="auth-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </div>

          <div className="form-field">
            <label htmlFor="auth-password">
              Password {tab === "signup" && <span className="field-hint">(min 8 characters)</span>}
            </label>
            <input
              id="auth-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={tab === "signup" ? "At least 8 characters" : "Enter password"}
              autoComplete={tab === "login" ? "current-password" : "new-password"}
              minLength={tab === "signup" ? 8 : undefined}
              required
            />
          </div>

          {tab === "signup" && (
            <>
              <div className="form-row">
                <div className="form-field">
                  <label htmlFor="signup-city">City</label>
                  <select
                    id="signup-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value as City)}
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-field">
                  <label htmlFor="signup-budget">Default budget (₹)</label>
                  <input
                    id="signup-budget"
                    type="number"
                    min={50}
                    max={100000}
                    step={50}
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="form-field">
                <label htmlFor="signup-address">Delivery address</label>
                <input
                  id="signup-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="12th Main, Indiranagar"
                  autoComplete="street-address"
                  required
                />
              </div>

              <div className="form-field">
                <span className="field-label">Diet preference</span>
                <div className="pill-group" role="radiogroup" aria-label="Diet preference">
                  {DIETS.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={diet === option.value}
                      className={`pill-btn interactive ${diet === option.value ? "selected" : ""}`}
                      onClick={(e) => {
                        triggerRipple(e);
                        setDiet(option.value);
                      }}
                    >
                      {option.badge}
                    </button>
                  ))}
                </div>
              </div>

              <div className="form-field">
                <span className="field-label">Allergens (optional)</span>
                <div className="chip-group">
                  {ALLERGENS.map((item) => {
                    const selected = allergens.includes(item.value);
                    return (
                      <button
                        key={item.value}
                        type="button"
                        aria-pressed={selected}
                        className={`chip-btn interactive ${selected ? "selected" : ""}`}
                        onClick={(e) => {
                          triggerRipple(e);
                          toggleAllergen(item.value);
                        }}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          <button
            type="submit"
            className="btn-primary interactive auth-submit"
            disabled={submitting}
            onClick={triggerRipple}
          >
            {submitting
              ? tab === "login"
                ? "Logging in..."
                : "Creating account..."
              : tab === "login"
                ? "Login"
                : "Create account"}
          </button>
        </form>
      </div>
    </div>
  );
}
