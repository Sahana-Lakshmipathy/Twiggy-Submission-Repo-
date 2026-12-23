import { MessageCircle, SendHorizontal, X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { ApiError, api } from "../api";
import { useCart } from "../cart";
import type { ChatMessage } from "../types";

const IDEAS = ["Paneer biryani under ₹300", "Something mild that arrives fast", "What's in my cart?"];

/** A chat that floats over every signed-in page. It lives in the shell, so moving between pages keeps the talk. */
export function GenieChat() {
  const { refresh } = useCart();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [problem, setProblem] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    // The braces matter: some browsers return a promise here, and React would call it as a cleanup.
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages, waiting, problem]);

  function close() {
    setOpen(false);
    opener.current?.focus();
  }

  async function ask(conversation: ChatMessage[]) {
    setMessages(conversation);
    setProblem(undefined);
    setWaiting(true);
    try {
      const { reply } = await api.chat(conversation);
      setMessages([...conversation, { role: "assistant", content: reply }]);
      void refresh(); // Genie may have changed the cart
    } catch (error) {
      const isMissing = error instanceof ApiError && error.status === 404;
      setProblem(
        isMissing
          ? "Genie isn't connected to an AI model yet, so it can't answer. Search and filters work as usual."
          : (error as Error).message,
      );
    }
    setWaiting(false);
  }

  function say(content: string) {
    if (!content || waiting) return;
    setDraft("");
    void ask([...messages, { role: "user", content }]);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    say(draft.trim());
  }

  return (
    <>
      <button
        ref={opener}
        type="button"
        className="genie-button"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <MessageCircle aria-hidden /> <span>Ask Genie</span>
      </button>
      {open && (
        <section
          className="genie"
          role="dialog"
          aria-label="Genie chat"
          onKeyDown={(event) => event.key === "Escape" && close()}
        >
          <div className="genie-title">
            <h2>Genie</h2>
            <button type="button" className="icon-button" aria-label="Close chat" onClick={close}>
              <X aria-hidden />
            </button>
          </div>
          <div className="genie-log" role="log">
            <p className="from-genie">Hi, I'm Genie. Tell me what you feel like eating.</p>
            {messages.map((message, index) => (
              <p key={index} className={message.role === "user" ? "from-user" : "from-genie"}>
                {message.content}
              </p>
            ))}
            {waiting && <p className="muted">Genie is thinking…</p>}
            {problem && (
              <div className="genie-problem">
                <p>{problem}</p>
                <button type="button" className="quiet" onClick={() => void ask(messages)}>
                  Try again
                </button>
              </div>
            )}
            {messages.length === 0 && (
              <div className="genie-ideas">
                {IDEAS.map((idea) => (
                  <button key={idea} type="button" className="quiet" onClick={() => say(idea)}>
                    {idea}
                  </button>
                ))}
              </div>
            )}
            <div ref={end} />
          </div>
          <form onSubmit={submit}>
            <input
              ref={input}
              aria-label="Message Genie"
              placeholder="Type a message"
              value={draft}
              maxLength={1000}
              autoComplete="off"
              onChange={(event) => setDraft(event.target.value)}
            />
            <button type="submit" className="icon-button" aria-label="Send" disabled={waiting || !draft.trim()}>
              <SendHorizontal aria-hidden />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
