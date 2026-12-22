"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { AuthScreen } from "./components/AuthScreen";
import { CartPanel } from "./components/CartPanel";
import { ChatPanel } from "./components/ChatPanel";
import { OrderSuccessOverlay } from "./components/Effects";
import { Header } from "./components/Header";
import { OrderPanel } from "./components/OrderPanel";
import { ApiError, TOKEN_STORAGE_KEY, apiFetch } from "./components/api";
import type { OrderData, UserProfile } from "./components/types";

const THEME_STORAGE_KEY = "twiggy_theme";

interface FlyingEmojiItem {
  id: number;
  emoji: string;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
}

const FOOD_EMOJIS = ["🍛", "🍕", "🥟", "🍜", "🍲", "🥗"];

function hasOutputError(output: unknown): boolean {
  return (
    typeof output === "object" &&
    output !== null &&
    "error" in output &&
    Boolean((output as { error?: unknown }).error)
  );
}

function getAssistantText(message: UIMessage): string {
  return message.parts
    .filter((part): part is Extract<UIMessage["parts"][number], { type: "text" }> => part.type === "text")
    .map((part) => part.text)
    .join(" ")
    .replace(/\*\*/g, "")
    .trim();
}

function speakReply(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  if (!text) return;
  const synth = window.speechSynthesis;
  synth.cancel();

  const utterance = new SpeechSynthesisUtterance(text);
  const voices = synth.getVoices();
  const indianVoice =
    voices.find((v) => v.lang.toLowerCase() === "en-in") ??
    voices.find((v) => v.lang.toLowerCase().startsWith("en-in")) ??
    voices.find((v) => v.lang.toLowerCase().startsWith("en"));
  if (indianVoice) {
    utterance.voice = indianVoice;
  }
  utterance.lang = indianVoice?.lang ?? "en-IN";
  utterance.rate = 1.02;
  synth.speak(utterance);
}

interface GenieWorkspaceProps {
  token: string;
  profile: UserProfile | null;
  profileError: string | null;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onLogout: () => void;
}

function GenieWorkspace({
  token,
  profile,
  profileError,
  theme,
  onToggleTheme,
  onLogout,
}: GenieWorkspaceProps) {
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [cartTrigger, setCartTrigger] = useState(0);
  const [cartBumpTrigger, setCartBumpTrigger] = useState(0);
  const [orderTrigger, setOrderTrigger] = useState(0);
  const [orders, setOrders] = useState<OrderData[]>([]);
  const [showOrderSuccess, setShowOrderSuccess] = useState(false);
  const [flyingEmojis, setFlyingEmojis] = useState<FlyingEmojiItem[]>([]);

  const chatPanelRef = useRef<HTMLElement | null>(null);
  const cartPanelRef = useRef<HTMLElement | null>(null);
  const seenToolOutputsRef = useRef<Set<string>>(new Set());
  const prevStatusRef = useRef<string>("ready");
  const lastSpokenMsgIdRef = useRef<string | null>(null);
  const flyIdRef = useRef(0);

  const onLogoutRef = useRef(onLogout);
  onLogoutRef.current = onLogout;

  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        headers: () => ({ Authorization: `Bearer ${token}` }),
        fetch: async (url, init) => {
          const response = await globalThis.fetch(url, init);
          if (response.status === 401) {
            onLogoutRef.current();
          }
          return response;
        },
      }),
    [token],
  );

  const {
    messages,
    sendMessage,
    status,
    stop,
    error,
    regenerate,
    clearError,
  } = useChat({ transport });

  const launchFlyingEmoji = useCallback(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const chatEl = chatPanelRef.current;
    const cartEl = cartPanelRef.current;
    if (!chatEl || !cartEl) return;

    const chatRect = chatEl.getBoundingClientRect();
    const cartRect = cartEl.getBoundingClientRect();
    const startX = chatRect.left + chatRect.width * 0.55;
    const startY = chatRect.top + chatRect.height * 0.65;
    const endX = cartRect.left + cartRect.width * 0.5;
    const endY = cartRect.top + 28;

    flyIdRef.current += 1;
    const id = flyIdRef.current;
    const emoji = FOOD_EMOJIS[id % FOOD_EMOJIS.length];

    setFlyingEmojis((prev) => [
      ...prev,
      { id, emoji, startX, startY, dx: endX - startX, dy: endY - startY },
    ]);

    window.setTimeout(() => {
      setFlyingEmojis((prev) => prev.filter((item) => item.id !== id));
    }, 680);
  }, []);

  useEffect(() => {
    let shouldRefreshCart = false;
    let shouldBumpCart = false;
    let shouldRefreshOrder = false;
    let shouldShowSuccess = false;

    for (const msg of messages) {
      for (const part of msg.parts) {
        if (
          part.type === "dynamic-tool" &&
          part.state === "output-available" &&
          part.toolCallId &&
          !seenToolOutputsRef.current.has(part.toolCallId)
        ) {
          seenToolOutputsRef.current.add(part.toolCallId);
          const failed = hasOutputError(part.output);

          if (
            part.toolName === "add_to_cart" ||
            part.toolName === "preview_order" ||
            part.toolName === "place_order"
          ) {
            shouldRefreshCart = true;
          }
          if (part.toolName === "add_to_cart" && !failed) {
            shouldBumpCart = true;
          }
          if (part.toolName === "place_order" && !failed) {
            shouldRefreshOrder = true;
            shouldShowSuccess = true;
          }
        }
      }
    }

    const wasStreaming =
      prevStatusRef.current === "submitted" || prevStatusRef.current === "streaming";
    if (wasStreaming && status === "ready") {
      shouldRefreshCart = true;
      if (voiceEnabled && messages.length > 0) {
        const last = messages[messages.length - 1];
        if (last.role === "assistant" && lastSpokenMsgIdRef.current !== last.id) {
          lastSpokenMsgIdRef.current = last.id;
          speakReply(getAssistantText(last));
        }
      }
    }
    prevStatusRef.current = status;

    if (shouldRefreshCart) {
      setCartTrigger((n) => n + 1);
    }
    if (shouldBumpCart) {
      setCartBumpTrigger((n) => n + 1);
      launchFlyingEmoji();
    }
    if (shouldRefreshOrder) {
      setOrderTrigger((n) => n + 1);
    }
    if (shouldShowSuccess) {
      setShowOrderSuccess(true);
    }
  }, [messages, status, voiceEnabled, launchFlyingEmoji]);

  useEffect(() => {
    if (!showOrderSuccess) return;
    const timer = window.setTimeout(() => setShowOrderSuccess(false), 2000);
    return () => window.clearTimeout(timer);
  }, [showOrderSuccess]);

  const handleToggleVoice = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      return next;
    });
  }, []);

  const handleSendMessage = useCallback(
    (text: string) => {
      if (error) clearError();
      void sendMessage({ text });
    },
    [error, clearError, sendMessage],
  );

  const handleRetry = useCallback(() => {
    clearError();
    void regenerate();
  }, [clearError, regenerate]);

  const handleOrdersLoaded = useCallback((loadedOrders: OrderData[]) => {
    setOrders(loadedOrders);
  }, []);

  const isStreaming = status === "submitted" || status === "streaming";

  return (
    <div className="app-shell">
      <Header
        profile={profile}
        voiceEnabled={voiceEnabled}
        onToggleVoice={handleToggleVoice}
        theme={theme}
        onToggleTheme={onToggleTheme}
        onLogout={() => {
          if (typeof window !== "undefined" && "speechSynthesis" in window) {
            window.speechSynthesis.cancel();
          }
          onLogout();
        }}
      />

      {profileError && (
        <div className="top-error-wrap">
          <div className="error-banner" role="alert">
            {profileError}
          </div>
        </div>
      )}

      <main className="main-grid">
        <ChatPanel
          messages={messages}
          status={status}
          error={error}
          diet={profile?.diet ?? null}
          orders={orders}
          onSendMessage={handleSendMessage}
          onStop={() => void stop()}
          onRetry={handleRetry}
          chatPanelRef={chatPanelRef}
        />

        <aside className="side-panels" aria-label="Cart and order status">
          <CartPanel
            token={token}
            refreshTrigger={cartTrigger}
            bumpTrigger={cartBumpTrigger}
            isStreaming={isStreaming}
            onSendMessage={handleSendMessage}
            onUnauthorized={onLogout}
            cartRef={cartPanelRef}
          />
          <OrderPanel
            token={token}
            refreshTrigger={orderTrigger}
            onUnauthorized={onLogout}
            onOrdersLoaded={handleOrdersLoaded}
          />
        </aside>
      </main>

      {flyingEmojis.length > 0 && (
        <div className="flying-emoji-layer" aria-hidden="true">
          {flyingEmojis.map((item) => (
            <span
              key={item.id}
              className="flying-cart-emoji"
              style={
                {
                  left: `${item.startX}px`,
                  top: `${item.startY}px`,
                  "--fly-dx": `${item.dx}px`,
                  "--fly-dy": `${item.dy}px`,
                } as React.CSSProperties
              }
            >
              {item.emoji}
            </span>
          ))}
        </div>
      )}

      <OrderSuccessOverlay visible={showOrderSuccess} />
    </div>
  );
}

export default function HomePage() {
  const [hydrated, setHydrated] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  useEffect(() => {
    const savedToken = window.localStorage.getItem(TOKEN_STORAGE_KEY);
    if (savedToken) {
      setToken(savedToken);
    }

    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    const initialTheme: "light" | "dark" =
      savedTheme === "dark" || savedTheme === "light"
        ? savedTheme
        : window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";
    setTheme(initialTheme);
    document.documentElement.setAttribute("data-theme", initialTheme);

    setHydrated(true);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark";
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
      document.documentElement.setAttribute("data-theme", next);
      return next;
    });
  }, []);

  const handleLogout = useCallback(() => {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setProfile(null);
    setProfileError(null);
  }, []);

  const handleAuthSuccess = useCallback((newToken: string) => {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, newToken);
    setProfileError(null);
    setToken(newToken);
  }, []);

  useEffect(() => {
    if (!token) {
      setProfile(null);
      return;
    }

    let cancelled = false;
    apiFetch<UserProfile>("/api/profile", {
      token,
      onUnauthorized: handleLogout,
    })
      .then((data) => {
        if (!cancelled) {
          setProfile(data);
          setProfileError(null);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) return;
        setProfileError(err instanceof Error ? err.message : "Failed to load profile");
      });

    return () => {
      cancelled = true;
    };
  }, [token, handleLogout]);

  if (!hydrated) {
    return (
      <div className="boot-screen">
        <div className="brand-mark" aria-hidden="true">
          🧞
        </div>
      </div>
    );
  }

  if (!token) {
    return (
      <AuthScreen
        onSuccess={handleAuthSuccess}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  return (
    <GenieWorkspace
      key={token}
      token={token}
      profile={profile}
      profileError={profileError}
      theme={theme}
      onToggleTheme={toggleTheme}
      onLogout={handleLogout}
    />
  );
}
