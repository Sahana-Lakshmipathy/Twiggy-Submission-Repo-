import { createContext, type ReactNode, useContext, useState } from "react";
import { ApiError, chat } from "./api";
import { useCart } from "./cart";
import type { ChatMessage, ToolCall } from "./types";

interface Genie {
  messages: ChatMessage[];
  waiting: boolean;
  /** What Genie is doing right now, such as "Searching dishes". */
  status: string | undefined;
  /** What it has looked up so far for the reply being written. */
  toolCalls: ToolCall[];
  /** The reply so far, while it is being written. */
  draft: string;
  /** Why the last message got no reply. */
  problem: string | undefined;
  /** The model that has to answer. Empty lets the backend choose. */
  model: string;
  setModel: (model: string) => void;
  say: (text: string) => void;
  /** Sends the last message again. */
  retry: () => void;
  startOver: () => void;
}

const CART_CHANGES = ["add_to_cart", "update_cart_item", "clear_cart", "place_order"];

const GenieContext = createContext<Genie | null>(null);

/** The conversation. It lives above the pages, so looking at a menu and coming back keeps it. */
export function GenieProvider({ children }: { children: ReactNode }) {
  const { refresh: refreshCart } = useCart();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [waiting, setWaiting] = useState(false);
  const [status, setStatus] = useState<string>();
  const [toolCalls, setToolCalls] = useState<ToolCall[]>([]);
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState<string>();
  const [model, setModel] = useState("");

  async function ask(conversation: ChatMessage[]) {
    setMessages(conversation);
    setProblem(undefined);
    setWaiting(true);
    try {
      const { reply, ...rest } = await listen(conversation);
      setMessages([...conversation, { role: "assistant", content: reply, ...rest }]);
      if (rest.tool_calls?.some((call) => CART_CHANGES.includes(call.name))) void refreshCart();
    } catch (error) {
      setProblem((error as Error).message);
    }
    setStatus(undefined);
    setToolCalls([]);
    setDraft("");
    setWaiting(false);
  }

  /** Shows the reply as it comes in and returns it once it is whole. */
  async function listen(conversation: ChatMessage[]) {
    for await (const { name, data } of chat(conversation, model || undefined)) {
      if (name === "done") return data;
      if (name === "error") throw new ApiError(503, data.code, data.message);
      if (name === "tool") setToolCalls((calls) => [...calls, data]);
      if (name === "text") setDraft((text) => text + data.text);
      if (name === "status") {
        setStatus(data.text);
        setDraft(""); // what was written before a new step isn't the answer
      }
    }
    throw new ApiError(0, "cut_off", "Genie was cut off. Try again.");
  }

  const genie: Genie = {
    messages,
    waiting,
    status,
    toolCalls,
    draft,
    problem,
    model,
    setModel,
    say: (text) => {
      const content = text.trim();
      if (content && !waiting) void ask([...messages, { role: "user", content }]);
    },
    retry: () => void ask(messages),
    startOver: () => {
      setMessages([]);
      setProblem(undefined);
    },
  };
  return <GenieContext value={genie}>{children}</GenieContext>;
}

export function useGenie(): Genie {
  const genie = useContext(GenieContext);
  if (!genie) throw new Error("useGenie needs a GenieProvider");
  return genie;
}
