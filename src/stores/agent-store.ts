import { create } from "zustand";
import type { AgentMessage } from "@/types";
import { runAgentTurn, type AgentContext } from "@/lib/agent";
import { resolveAllowedModel } from "@/lib/aiModels";
import { scrubDebugText } from "@/lib/presentation";
import { uid } from "@/lib/utils";

interface AgentStore {
  messages: AgentMessage[];
  busy: boolean;
  open: boolean;
  /** Last user prompt (for retry after error). */
  lastUserPrompt: string | null;
  setOpen: (v: boolean) => void;
  clear: () => void;
  send: (text: string, ctx: AgentContext) => Promise<void>;
  retryLast: (ctx: AgentContext) => Promise<void>;
}

function toActionableError(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  const scrubbed = scrubDebugText(raw || "Agent error");
  // Drop redundant "Error: " prefix when scrub already named the failure
  const cleaned = scrubbed.replace(/^Error:\s*/i, "").trim();
  if (!cleaned) {
    return "Something went wrong. Check API key / network and try again.";
  }
  // Make bare engine tokens actionable
  if (/^command failed$/i.test(cleaned) || /^agent error$/i.test(cleaned)) {
    return `${cleaned}. Check API key, model, and network — then retry.`;
  }
  return cleaned;
}

export const useAgentStore = create<AgentStore>((set, get) => ({
  messages: [
    {
      id: "welcome",
      role: "assistant",
      content:
        "Hi — I'm Lumina Agent. I can analyze your ledger, notes, edges, phases, and risk state. Connect a tracker folder (or load demo data), add an API key in Settings, and ask away.",
      ts: Date.now(),
    },
  ],
  busy: false,
  open: false,
  lastUserPrompt: null,
  setOpen: (open) => set({ open }),
  clear: () =>
    set({
      lastUserPrompt: null,
      messages: [
        {
          id: uid("msg"),
          role: "assistant",
          content: "Chat cleared. What would you like to analyze?",
          ts: Date.now(),
        },
      ],
    }),
  send: async (text, ctx) => {
    const trimmed = text.trim();
    if (!trimmed || get().busy) return;

    // D20: coerce free-form / unknown model IDs to the closed allowlist
    const safeCtx: AgentContext = {
      ...ctx,
      model: resolveAllowedModel(ctx.provider || "xai", ctx.model),
    };

    const userMsg: AgentMessage = {
      id: uid("msg"),
      role: "user",
      content: trimmed,
      ts: Date.now(),
    };
    set((s) => ({
      messages: [...s.messages, userMsg],
      busy: true,
      lastUserPrompt: trimmed,
    }));

    try {
      const { reply, toolCalls } = await runAgentTurn(
        get().messages,
        trimmed,
        safeCtx
      );
      const assistant: AgentMessage = {
        id: uid("msg"),
        role: "assistant",
        content: reply || "",
        ts: Date.now(),
        toolCalls,
      };
      set((s) => ({ messages: [...s.messages, assistant], busy: false }));
    } catch (e) {
      const assistant: AgentMessage = {
        id: uid("msg"),
        role: "assistant",
        content: toActionableError(e),
        ts: Date.now(),
        // Mark as error for UI retry affordance
        toolCalls: [{ name: "__error__", args: {}, result: "1" }],
      };
      set((s) => ({ messages: [...s.messages, assistant], busy: false }));
    }
  },
  retryLast: async (ctx) => {
    const prompt = get().lastUserPrompt;
    if (!prompt || get().busy) return;
    // Drop trailing error assistant message if present so retry is clean
    set((s) => {
      const msgs = [...s.messages];
      const last = msgs[msgs.length - 1];
      if (
        last?.role === "assistant" &&
        last.toolCalls?.some((t) => t.name === "__error__")
      ) {
        msgs.pop();
      }
      // Also drop the prior user turn for this prompt (send will re-append)
      const lastUser = [...msgs].reverse().find((m) => m.role === "user");
      if (lastUser && lastUser.content === prompt) {
        const idx = msgs.lastIndexOf(lastUser);
        if (idx >= 0) msgs.splice(idx, 1);
      }
      return { messages: msgs };
    });
    await get().send(prompt, ctx);
  },
}));
