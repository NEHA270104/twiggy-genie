import { streamText, convertToModelMessages, stepCountIs, type UIMessage } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { requireUser } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { genieTools, systemPrompt } from "@/agent/genie";

export const runtime = "nodejs";
export const maxDuration = 60;

const google = createGoogleGenerativeAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = process.env.GENIE_MODEL || "gemini-3.5-flash-lite";

export async function POST(req: Request) {
  let user;
  try { user = await requireUser(req); } catch (e) {
    // Only a real auth failure is a 401 (the UI logs out on 401). Anything else, e.g. a DB hiccup, is a 500.
    if (e instanceof AppError) return Response.json({ error: e.code, message: e.message }, { status: e.status });
    console.error(e);
    return Response.json({ error: "internal", message: "Temporary problem, please try again" }, { status: 500 });
  }
  const { messages } = (await req.json()) as { messages: UIMessage[] };
  const lastUser = [...messages].reverse().find((m) => m.role === "user");
  const lastUserText = lastUser?.parts.map((p) => (p.type === "text" ? p.text : "")).join(" ") ?? "";

  const { tools, close } = await genieTools(user, lastUserText);
  const result = streamText({
    model: google(MODEL),
    system: await systemPrompt(user),
    messages: await convertToModelMessages(messages.slice(-20)),
    tools,
    stopWhen: stepCountIs(10),
    // Run tool calls one by one: the model sometimes calls add_to_cart and preview_order in the
    // same step, and the preview must see the updated cart.
    toolCallConcurrency: 1,
    maxRetries: 4,
    onFinish: async () => { await close(); },
  });
  // Token usage goes to the client on the finish chunk (used by the eval script for cost).
  return result.toUIMessageStreamResponse({
    messageMetadata: ({ part }) =>
      part.type === "finish" ? { model: MODEL, inputTokens: part.totalUsage.inputTokens, outputTokens: part.totalUsage.outputTokens } : undefined,
  });
}
