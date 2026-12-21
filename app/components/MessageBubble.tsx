"use client";

import type { ReactNode } from "react";
import type { UIMessage } from "ai";
import { OrderPreviewCard } from "./OrderPreviewCard";
import { ToolChip } from "./ToolChip";
import type { OrderPreviewOutput } from "./types";

interface MessageBubbleProps {
  message: UIMessage;
  isStreaming: boolean;
  onQuickReply: (text: string) => void;
}

function isOrderPreviewOutput(output: unknown): output is OrderPreviewOutput {
  if (typeof output !== "object" || output === null) {
    return false;
  }
  const candidate = output as Partial<OrderPreviewOutput>;
  return typeof candidate.confirmation_id === "string" && candidate.confirmation_id.length > 0;
}

function renderFormattedLine(line: string, lineKey: number): ReactNode[] {
  const segments = line.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith("**") && seg.endsWith("**") && seg.length > 4) {
      return <strong key={`${lineKey}-${idx}`}>{seg.slice(2, -2)}</strong>;
    }
    return <span key={`${lineKey}-${idx}`}>{seg}</span>;
  });
}

function FormattedText({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="bubble-text">
      {lines.map((line, i) => (
        <span key={i}>
          {renderFormattedLine(line, i)}
          {i < lines.length - 1 && <br />}
        </span>
      ))}
    </div>
  );
}

export function MessageBubble({
  message,
  isStreaming,
  onQuickReply,
}: MessageBubbleProps) {
  const isUser = message.role === "user";

  return (
    <div className={`message-row ${isUser ? "user" : "assistant"}`}>
      {!isUser && (
        <div className="genie-avatar" aria-hidden="true">
          🧞
        </div>
      )}
      <div className={`message-bubble ${isUser ? "user" : "assistant"}`}>
        {message.parts.map((part, index) => {
          if (part.type === "text") {
            if (!part.text) return null;
            return <FormattedText key={index} text={part.text} />;
          }

          if (part.type === "dynamic-tool") {
            const showPreview =
              part.state === "output-available" && isOrderPreviewOutput(part.output);
            return (
              <div key={part.toolCallId || index} className="tool-part-block">
                <ToolChip part={part} />
                {showPreview && (
                  <OrderPreviewCard
                    preview={part.output as OrderPreviewOutput}
                    disabled={isStreaming}
                    onConfirm={() => onQuickReply("yes")}
                    onDecline={() => onQuickReply("no")}
                  />
                )}
              </div>
            );
          }

          return null;
        })}
      </div>
    </div>
  );
}
