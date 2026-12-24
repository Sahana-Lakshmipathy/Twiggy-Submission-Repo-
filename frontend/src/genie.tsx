import { createContext, type ReactNode, useContext, useState } from "react";
import { ApiError, api } from "./api";
import { useCart } from "./cart";
import type { ChatMessage } from "./types";

interface Genie {
  messages: ChatMessage[];
  waiting: boolean;
  /** Why the last message got no reply. */
  problem: string | undefined;
  say: (text: string) => void;
  /** Sends the last message again. */
  retry: () => void;
  startOver: () => void;
}

const GenieContext = createContext<Genie | null>(null);

/** The conversation. It lives above the pages, so looking at a menu and coming back keeps it. */
export function GenieProvider({ children }: { children: ReactNode }) {
  const { refresh } = useCart();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [waiting, setWaiting] = useState(false);
  const [problem, setProblem] = useState<string>();

  async function ask(conversation: ChatMessage[]) {
    setMessages(conversation);
    setProblem(undefined);
    setWaiting(true);
    try {
      const { reply, dishes, suggestions } = await api.chat(conversation);
      setMessages([...conversation, { role: "assistant", content: reply, dishes, suggestions }]);
      void refresh(); // Genie may have changed the cart
    } catch (error) {
      setProblem(explain(error as Error));
    }
    setWaiting(false);
  }

  const genie: Genie = {
    messages,
    waiting,
    problem,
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

function explain(error: Error) {
  const isMissing = error instanceof ApiError && error.status === 404;
  return isMissing
    ? "Genie isn't connected to an AI model yet, so it can't answer. Search and filters work as usual."
    : error.message;
}

export function useGenie(): Genie {
  const genie = useContext(GenieContext);
  if (!genie) throw new Error("useGenie needs a GenieProvider");
  return genie;
}
