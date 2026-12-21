"use client";

import { triggerRipple } from "./Effects";
import { DIETS, type UserProfile } from "./types";

interface HeaderProps {
  profile: UserProfile | null;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onLogout: () => void;
}

const DIET_BADGE_MAP: Record<string, string> = Object.fromEntries(
  DIETS.map((d) => [d.value, d.badge]),
);

export function Header({
  profile,
  voiceEnabled,
  onToggleVoice,
  theme,
  onToggleTheme,
  onLogout,
}: HeaderProps) {
  const displayName = profile?.name?.trim() || profile?.email || "Guest";

  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="header-brand">
          <div className="brand-mark small" aria-hidden="true">
            🧞
          </div>
          <span className="brand-text">Twiggy Genie</span>
        </div>

        <div className="header-right">
          {profile && (
            <div className="profile-badges">
              <span className="user-name">{displayName}</span>
              <span className="header-badge city-badge">{profile.city}</span>
              <span className="header-badge diet-badge">
                {DIET_BADGE_MAP[profile.diet] ?? profile.diet}
              </span>
              {profile.allergens.map((allergen) => (
                <span key={allergen} className="header-badge allergen-chip">
                  ⚠ {allergen.replace("_", " ")}
                </span>
              ))}
            </div>
          )}

          <div className="header-actions">
            <button
              type="button"
              className={`header-icon-btn interactive ${voiceEnabled ? "active" : ""}`}
              onClick={(e) => {
                triggerRipple(e);
                onToggleVoice();
              }}
              aria-label={voiceEnabled ? "Disable voice replies" : "Enable voice replies"}
              aria-pressed={voiceEnabled}
              title={voiceEnabled ? "Voice reply on" : "Voice reply off"}
            >
              <span aria-hidden="true">{voiceEnabled ? "🔊" : "🔇"}</span>
            </button>

            <button
              type="button"
              className="header-icon-btn interactive"
              onClick={(e) => {
                triggerRipple(e);
                onToggleTheme();
              }}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              aria-pressed={theme === "dark"}
              title={theme === "dark" ? "Light mode" : "Dark mode"}
            >
              <span
                className={`theme-icon-rotator ${theme === "dark" ? "is-dark" : ""}`}
                aria-hidden="true"
              >
                {theme === "dark" ? "🌙" : "☀️"}
              </span>
            </button>

            <button
              type="button"
              className="header-logout-btn interactive"
              onClick={(e) => {
                triggerRipple(e);
                onLogout();
              }}
            >
              Logout
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
