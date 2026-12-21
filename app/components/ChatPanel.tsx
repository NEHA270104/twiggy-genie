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
  OrderData,
  SpeechRecognitionConstructor,
  SpeechRecognitionInstance,
} from "./types";

interface ChatPanelProps {
  messages: UIMessage[];
  status: ChatStatus;
  error: Error | undefined;
  latestOrder: OrderData | null;
  onSendMessage: (text: string) => void;
  onStop: () => void;
  onRetry: () => void;
  chatPanelRef: React.RefObject<HTMLElement | null>;
}

const HINGLISH_CHIP = "Kuch spicy chahiye 300 ke andar";

function getTimeGreetingAndChips(hour: number): {
  greeting: string;
  chips: string[];
} {
  if (hour >= 6 && hour < 11) {
    return {
      greeting: "Good morning ☀️",
      chips: [
        "Crispy masala dosa breakfast",
        "Light poha breakfast under ₹150",
        "Fresh idli sambar in 25 mins",
        HINGLISH_CHIP,
      ],
    };
  }
  if (hour >= 11 && hour < 16) {
    return {
      greeting: "Lunch time 🍛",
      chips: [
        "Homestyle veg thali for lunch",
        "Chicken biryani for two",
        "A light Jain lunch",
        HINGLISH_CHIP,
      ],
    };
  }
  if (hour >= 16 && hour < 19) {
    return {
      greeting: "Snack time ☕",
      chips: [
        "Tangy chaat under ₹200",
        "Crispy evening snacks",
        "Chai-time bites in 25 mins",
        HINGLISH_CHIP,
      ],
    };
  }
  return {
    greeting: "Dinner time 🌙",
    chips: [
      "Comforting dinner under ₹300",
      "A dessert under ₹150",
      "Late-night biryani for two",
      HINGLISH_CHIP,
    ],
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
  latestOrder,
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
    () => getTimeGreetingAndChips(new Date().getHours()),
    [],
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

  const usualItemsSummary = latestOrder
    ? latestOrder.items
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

            {latestOrder && (
              <div className="usual-card">
                <div className="usual-text">
                  <span className="usual-eyebrow">Your usual from {latestOrder.restaurant.name}?</span>
                  <p className="usual-items">{usualItemsSummary}</p>
                </div>
                <button
                  type="button"
                  className="btn-primary interactive usual-btn"
                  disabled={isStreaming}
                  onClick={(e) => {
                    triggerRipple(e);
                    sendIfReady(
                      `Order my usual again: ${usualItemsSummary} from ${latestOrder.restaurant.name}`,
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
