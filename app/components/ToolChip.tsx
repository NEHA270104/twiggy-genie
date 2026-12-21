"use client";

import { useState } from "react";
import type { DynamicToolUIPart } from "ai";
import { triggerRipple } from "./Effects";

interface ToolChipProps {
  part: DynamicToolUIPart;
}

interface ErrorOutputShape {
  error: unknown;
  message?: unknown;
}

const TOOL_META: Record<
  string,
  { icon: string; runningLabel: string; doneLabel: string }
> = {
  search_restaurants: {
    icon: "🔍",
    runningLabel: "Searching restaurants…",
    doneLabel: "Searched restaurants",
  },
  get_menu: {
    icon: "📋",
    runningLabel: "Reading the menu…",
    doneLabel: "Read the menu",
  },
  add_to_cart: {
    icon: "🛒",
    runningLabel: "Adding to cart…",
    doneLabel: "Updated cart",
  },
  view_cart: {
    icon: "👀",
    runningLabel: "Viewing cart…",
    doneLabel: "Viewed cart",
  },
  preview_order: {
    icon: "🧾",
    runningLabel: "Preparing your bill…",
    doneLabel: "Prepared your bill",
  },
  place_order: {
    icon: "✅",
    runningLabel: "Placing order…",
    doneLabel: "Placed order",
  },
  track_order: {
    icon: "📍",
    runningLabel: "Tracking order…",
    doneLabel: "Tracked order",
  },
  cancel_order: {
    icon: "✖",
    runningLabel: "Cancelling order…",
    doneLabel: "Cancelled order",
  },
};

function getOutputErrorMessage(output: unknown): string | null {
  if (typeof output !== "object" || output === null || !("error" in output)) {
    return null;
  }
  const obj = output as ErrorOutputShape;
  if (!obj.error) {
    return null;
  }
  if (typeof obj.message === "string" && obj.message.trim().length > 0) {
    return obj.message;
  }
  return String(obj.error);
}

function formatJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function ToolChip({ part }: ToolChipProps) {
  const [expanded, setExpanded] = useState(false);

  const isRunning = part.state === "input-streaming" || part.state === "input-available";
  const outputErrorMsg =
    part.state === "output-available" ? getOutputErrorMessage(part.output) : null;
  const isError =
    part.state === "output-error" ||
    part.state === "output-denied" ||
    outputErrorMsg !== null;

  const errorMessage =
    part.state === "output-error" ? part.errorText : outputErrorMsg;

  const meta = TOOL_META[part.toolName] ?? {
    icon: "🔧",
    runningLabel: `${part.toolName}…`,
    doneLabel: part.toolName,
  };

  const label = isRunning ? meta.runningLabel : isError ? part.toolName : meta.doneLabel;

  return (
    <div className={`tool-chip-wrap ${isError ? "is-error" : ""}`}>
      <button
        type="button"
        className={`tool-chip interactive ${isError ? "error" : isRunning ? "running shimmer-pill" : "done"}`}
        onClick={(e) => {
          triggerRipple(e);
          setExpanded((prev) => !prev);
        }}
        aria-expanded={expanded}
        aria-label={`${label} (${part.toolName}) — toggle details`}
        title={part.toolName}
      >
        <span className="tool-chip-icon" aria-hidden="true">
          {meta.icon}
        </span>
        <span className="tool-chip-label">{label}</span>

        {isRunning && (
          <span className="tool-chip-status running" aria-label="running">
            <span className="spinner" aria-hidden="true" />
          </span>
        )}

        {part.state === "output-available" && !isError && (
          <span className="tool-chip-status success" aria-label="completed">
            <svg className="tool-check-svg" viewBox="0 0 16 16" aria-hidden="true">
              <path className="tool-check-path" d="M3.5 8.5 L6.5 11.5 L12.5 4.5" />
            </svg>
          </span>
        )}

        {isError && (
          <span className="tool-chip-status error" aria-label="failed">
            ✗
          </span>
        )}

        {isError && errorMessage && (
          <span className="tool-chip-err-msg">{errorMessage}</span>
        )}

        <span className="tool-chip-chevron" aria-hidden="true">
          {expanded ? "▲" : "▼"}
        </span>
      </button>

      {expanded && (
        <div className="tool-chip-details">
          <div className="tool-json-block">
            <div className="tool-json-label">Input ({part.toolName})</div>
            <pre className="tool-json-pre">{formatJson(part.input ?? {})}</pre>
          </div>
          {part.state === "output-available" && (
            <div className="tool-json-block">
              <div className="tool-json-label">Output</div>
              <pre className="tool-json-pre">{formatJson(part.output)}</pre>
            </div>
          )}
          {part.state === "output-error" && (
            <div className="tool-json-block">
              <div className="tool-json-label">Error</div>
              <pre className="tool-json-pre">{part.errorText}</pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
