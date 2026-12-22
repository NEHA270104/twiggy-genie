"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import type { ChatStatus, UIMessage } from "ai";
import { triggerRipple } from "./Effects";
import { MessageBubble } from "./MessageBubble";
import type {
  Diet,
  OrderData,
  SpeechRecognitionConstructor,
  SpeechRecognitionInstance,
} from "./types";

interface ChatPanelProps {
  messages: UIMessage[];
  status: ChatStatus;
  error: Error | undefined;
  diet: Diet | null;
  orders: OrderData[];
  onSendMessage: (text: string) => void;
  onStop: () => void;
  onRetry: () => void;
  chatPanelRef: React.RefObject<HTMLElement | null>;
}

type TimeSlot = "morning" | "lunch" | "snack" | "dinner";

const TIME_GREETINGS: Record<TimeSlot, string> = {
  morning: "Good morning ☀️",
  lunch: "Lunch time 🍛",
  snack: "Snack time ☕",
  dinner: "Dinner time 🌙",
};

const DIET_CHIPS: Record<Diet, Record<TimeSlot, string[]>> = {
  veg: {
    morning: [
      "Crispy masala dosa breakfast",
      "Light poha breakfast under ₹150",
      "Fresh idli sambar in 25 mins",
      "Kuch spicy veg chahiye 300 ke andar",
    ],
    lunch: [
      "Homestyle veg thali for lunch",
      "Veg biryani & raita for two",
      "Paneer tikka bowl under ₹250",
      "Kuch spicy veg chahiye 300 ke andar",
    ],
    snack: [
      "Tangy veg chaat under ₹200",
      "Crispy veg evening snacks",
      "Chai-time veg bites in 25 mins",
      "Kuch spicy veg chahiye 300 ke andar",
    ],
    dinner: [
      "Comforting veg dinner under ₹300",
      "A sweet dessert under ₹150",
      "Veg biryani for two",
      "Kuch spicy veg chahiye 300 ke andar",
    ],
  },
  jain: {
    morning: [
      "Jain-friendly idli sambar breakfast",
      "Light Jain upma under ₹150",
      "Jain-friendly dosa in 25 mins",
      "Kuch spicy Jain-friendly 300 ke andar",
    ],
    lunch: [
      "A light Jain lunch",
      "Jain thali under ₹300",
      "Jain dal khichdi & sabzi",
      "Kuch spicy Jain-friendly 300 ke andar",
    ],
    snack: [
      "Jain-friendly snacks",
      "Jain khakhra & dhokla bites",
      "Light Jain evening bites under ₹200",
      "Kuch spicy Jain-friendly 300 ke andar",
    ],
    dinner: [
      "A light Jain dinner under ₹300",
      "Jain thali for dinner",
      "Jain-friendly dessert under ₹150",
      "Kuch spicy Jain-friendly 300 ke andar",
    ],
  },
  eggetarian: {
    morning: [
      "Egg bhurji & toast breakfast",
      "Crispy masala dosa breakfast",
      "Masala omelette & chai in 25 mins",
      "Kuch spicy chahiye 300 ke andar",
    ],
    lunch: [
      "Egg biryani for two",
      "Homestyle veg thali for lunch",
      "Spicy egg curry & rice under ₹250",
      "Kuch spicy chahiye 300 ke andar",
    ],
    snack: [
      "Egg roll & evening bites",
      "Tangy chaat under ₹200",
      "Masala boiled egg & toast",
      "Kuch spicy chahiye 300 ke andar",
    ],
    dinner: [
      "Comforting egg biryani for two",
      "Veg dinner under ₹300",
      "A sweet dessert under ₹150",
      "Kuch spicy chahiye 300 ke andar",
    ],
  },
  nonveg: {
    morning: [
      "Chicken keema & bun breakfast",
      "Egg bhurji & toast under ₹200",
      "Crispy masala dosa breakfast",
      "Kuch spicy chahiye 300 ke andar",
    ],
    lunch: [
      "Chicken biryani for two",
      "Butter chicken & naan lunch",
      "Fish curry rice under ₹300",
      "Kuch spicy chahiye 300 ke andar",
    ],
    snack: [
      "Crispy chicken tikka bites",
      "Chicken roll under ₹200",
      "Spicy prawn starters",
      "Kuch spicy chahiye 300 ke andar",
    ],
    dinner: [
      "Late-night chicken biryani for two",
      "Mutton curry & rotis for dinner",
      "A sweet dessert under ₹150",
      "Kuch spicy chahiye 300 ke andar",
    ],
  },
};

const NEUTRAL_LOADING_CHIPS = [
  "Something light and fresh",
  "Popular dishes under ₹300",
  "Quick delivery in 25 mins",
  "Kuch spicy chahiye 300 ke andar",
];

const MEAT_OR_FISH_RE =
  /\b(chicken|mutton|lamb|goat|beef|pork|meat|fish|prawn|prawns|shrimp|crab|lobster|keema|seekh|pepperoni|bacon|ham)\b/i;
const EGG_RE = /\b(egg|eggs|omelette|omlette|bhurji|anda|frittata)\b/i;
const NON_JAIN_RE =
  /\b(onion|pyaz|garlic|lehsun|potato|aloo|alu|ginger|adrak|carrot|gajar|beetroot|radish|mooli|mushroom)\b/i;

function isOrderCompatibleWithDiet(order: OrderData, diet: Diet | null): boolean {
  if (!diet) return false;
  if (diet === "nonveg") return true;

  return order.items.every((item) => {
    const name = item.name;
    if (MEAT_OR_FISH_RE.test(name)) return false;
    if (diet === "eggetarian") return true;
    if (EGG_RE.test(name)) return false;
    if (diet === "veg") return true;
    // diet === "jain"
    if (/\bjain\b/i.test(name)) return true;
    return !NON_JAIN_RE.test(name);
  });
}

function getTimeSlot(hour: number): TimeSlot {
  if (hour >= 6 && hour < 11) return "morning";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 16 && hour < 19) return "snack";
  return "dinner";
}

function getTimeGreetingAndChips(
  hour: number,
  diet: Diet | null,
): {
  greeting: string;
  chips: string[];
} {
  const slot = getTimeSlot(hour);
  return {
    greeting: TIME_GREETINGS[slot],
    chips: diet ? DIET_CHIPS[diet][slot] : NEUTRAL_LOADING_CHIPS,
  };
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function ChatPanel({
  messages,
  status,
  error,
  diet,
  orders,
  onSendMessage,
  onStop,
  onRetry,
  chatPanelRef,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const latestTranscriptRef = useRef("");
  const manualCancelRef = useRef(false);

  const isStreaming = status === "submitted" || status === "streaming";

  const { greeting, chips } = useMemo(
    () => getTimeGreetingAndChips(new Date().getHours(), diet),
    [diet],
  );

  const usualOrder = useMemo(
    () => orders.find((order) => isOrderCompatibleWithDiet(order, diet)) ?? null,
    [orders, diet],
  );

  useEffect(() => {
    setSpeechSupported(getSpeechRecognitionCtor() !== null);
    return () => {
      recognitionRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, status]);

  const sendIfReady = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isStreaming) return;
      onSendMessage(trimmed);
    },
    [isStreaming, onSendMessage],
  );

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!input.trim() || isStreaming) return;
    const text = input;
    setInput("");
    sendIfReady(text);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!input.trim() || isStreaming) return;
      const text = input;
      setInput("");
      sendIfReady(text);
    }
  }

  function toggleListening() {
    if (listening) {
      manualCancelRef.current = false;
      recognitionRef.current?.stop();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor || isStreaming) return;

    try {
      const rec = new Ctor();
      rec.lang = "en-IN";
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      latestTranscriptRef.current = "";
      manualCancelRef.current = false;

      rec.onstart = () => {
        setListening(true);
      };

      rec.onresult = (event) => {
        let combined = "";
        for (let i = 0; i < event.results.length; i += 1) {
          combined += event.results[i][0]?.transcript ?? "";
        }
        const cleaned = combined.trim();
        latestTranscriptRef.current = cleaned;
        setInput(cleaned);
      };

      rec.onerror = () => {
        setListening(false);
      };

      rec.onend = () => {
        setListening(false);
        const spoken = latestTranscriptRef.current.trim();
        latestTranscriptRef.current = "";
        if (spoken && !manualCancelRef.current) {
          setInput("");
          onSendMessage(spoken);
        }
      };

      recognitionRef.current = rec;
      rec.start();
    } catch {
      setListening(false);
    }
  }

  const usualItemsSummary = usualOrder
    ? usualOrder.items
        .map((item) => `${item.quantity} × ${item.name}`)
        .join(", ")
    : "";

  return (
    <section
      ref={chatPanelRef}
      className="card card-glass chat-panel enter-chat"
      aria-label="Genie chat"
    >
      <div className="chat-messages">
        {messages.length === 0 ? (
          <div className="chat-empty">
            <div className="empty-genie" aria-hidden="true">
              🧞
            </div>
            <h2 className="empty-title">{greeting}</h2>
            <p className="empty-subtitle">
              What are you craving today? Genie filters every dish for your diet,
              allergens, and budget.
            </p>

            <div className="suggestion-grid">
              {chips.map((suggestion, idx) => (
                <button
                  key={suggestion}
                  type="button"
                  className="suggestion-chip interactive"
                  style={{ animationDelay: `${idx * 65}ms` }}
                  onClick={(e) => {
                    triggerRipple(e);
                    sendIfReady(suggestion);
                  }}
                >
                  {suggestion}
                </button>
              ))}
            </div>

            {usualOrder && (
              <div className="usual-card">
                <div className="usual-text">
                  <span className="usual-eyebrow">
                    {diet === "jain"
                      ? `Your Jain usual from ${usualOrder.restaurant.name}?`
                      : `Your usual from ${usualOrder.restaurant.name}?`}
                  </span>
                  <p className="usual-items">{usualItemsSummary}</p>
                </div>
                <button
                  type="button"
                  className="btn-primary interactive usual-btn"
                  disabled={isStreaming}
                  onClick={(e) => {
                    triggerRipple(e);
                    sendIfReady(
                      `Order my usual again: ${usualItemsSummary} from ${usualOrder.restaurant.name}`,
                    );
                  }}
                >
                  Order again
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="message-list">
            {messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                isStreaming={isStreaming}
                onQuickReply={sendIfReady}
              />
            ))}

            {isStreaming && (
              <div className="typing-row" aria-live="polite">
                <span className="typing-genie" aria-hidden="true">
                  🧞
                </span>
                <div className="typing-indicator">
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {error && (
        <div className="chat-error-banner" role="alert">
          <span className="chat-error-text">
            {error.message || "Something went wrong sending your message."}
          </span>
          <button
            type="button"
            className="btn-retry interactive"
            onClick={(e) => {
              triggerRipple(e);
              onRetry();
            }}
          >
            Retry
          </button>
        </div>
      )}

      <form className="chat-input-bar" onSubmit={handleSubmit}>
        <textarea
          className="chat-textarea"
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            listening
              ? "Listening in English (India)…"
              : "Ask Genie for dishes, cravings, or place an order..."
          }
          disabled={isStreaming}
          aria-label="Message Genie"
        />

        {speechSupported && !isStreaming && (
          <button
            type="button"
            className={`mic-btn interactive ${listening ? "listening" : ""}`}
            onClick={(e) => {
              triggerRipple(e);
              toggleListening();
            }}
            aria-label={listening ? "Stop voice input" : "Start voice input"}
            aria-pressed={listening}
            title={listening ? "Stop listening" : "Speak your order"}
          >
            {listening ? (
              <span className="sound-wave" aria-hidden="true">
                <span className="wave-bar" />
                <span className="wave-bar" />
                <span className="wave-bar" />
                <span className="wave-bar" />
              </span>
            ) : (
              <span aria-hidden="true">🎙️</span>
            )}
          </button>
        )}

        {isStreaming ? (
          <button
            type="button"
            className="btn-stop interactive"
            onClick={(e) => {
              triggerRipple(e);
              onStop();
            }}
          >
            Stop
          </button>
        ) : (
          <button
            type="submit"
            className="btn-primary interactive send-btn"
            disabled={!input.trim()}
            onClick={triggerRipple}
          >
            Send
          </button>
        )}
      </form>
    </section>
  );
}
