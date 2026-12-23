import { PaperPlaneRightIcon, SparkleIcon, XIcon } from "@phosphor-icons/react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { ApiError, api } from "../api";
import { useCart } from "../cart";
import type { ChatMessage } from "../types";
import { button, field, muted } from "./ui";

const bubble = "animate-rise max-w-[85%] rounded-2xl px-4 py-2.5 text-sm wrap-anywhere whitespace-pre-wrap";
const fromGenie = `${bubble} self-start rounded-es-sm bg-sunken`;
const fromUser = `${bubble} self-end rounded-ee-sm bg-brand text-on-brand`;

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
        className={`${button.primary} fixed end-4 bottom-20 z-10 rounded-full! shadow-lg max-sm:size-12 max-sm:px-0! sm:end-6 sm:bottom-6`}
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      >
        <SparkleIcon weight="fill" aria-hidden /> <span className="max-sm:sr-only">Ask Genie</span>
      </button>
      {open && (
        <section
          className="fixed inset-0 z-30 flex animate-rise flex-col overflow-hidden bg-surface sm:inset-auto sm:end-6 sm:bottom-20 sm:h-136 sm:max-h-[calc(100dvh-10rem)] sm:w-96 sm:rounded-2xl sm:border sm:border-line sm:shadow-2xl"
          role="dialog"
          aria-label="Genie chat"
          onKeyDown={(event) => event.key === "Escape" && close()}
        >
          <div className="flex items-center justify-between border-b border-line py-2 ps-5 pe-2">
            <h2 className="flex items-center gap-2 text-base">
              <SparkleIcon weight="fill" className="text-brand" aria-hidden /> Genie
            </h2>
            <button type="button" className={button.icon} aria-label="Close chat" onClick={close}>
              <XIcon aria-hidden />
            </button>
          </div>
          <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4" role="log">
            <p className={fromGenie}>Hi, I'm Genie. Tell me what you feel like eating.</p>
            {messages.map((message, index) => (
              <p key={index} className={message.role === "user" ? fromUser : fromGenie}>
                {message.content}
              </p>
            ))}
            {waiting && (
              <p className={muted}>
                Genie is thinking
                {[0, 1, 2].map((dot) => (
                  <span key={dot} className="inline-block animate-steam" style={{ animationDelay: `${dot * 200}ms` }}>
                    .
                  </span>
                ))}
              </p>
            )}
            {problem && (
              <div className="grid justify-items-start gap-3 text-sm">
                <p>{problem}</p>
                <button type="button" className={button.secondary} onClick={() => void ask(messages)}>
                  Try again
                </button>
              </div>
            )}
            {messages.length === 0 && (
              <div className="grid justify-items-start gap-2">
                {IDEAS.map((idea) => (
                  <button key={idea} type="button" className={button.secondary} onClick={() => say(idea)}>
                    {idea}
                  </button>
                ))}
              </div>
            )}
            <div ref={end} />
          </div>
          <form className="flex gap-2 border-t border-line p-3" onSubmit={submit}>
            <input
              ref={input}
              className={field}
              aria-label="Message Genie"
              placeholder="Type a message"
              value={draft}
              maxLength={1000}
              autoComplete="off"
              onChange={(event) => setDraft(event.target.value)}
            />
            <button
              type="submit"
              className={`${button.primary} px-3.5!`}
              aria-label="Send"
              disabled={waiting || !draft.trim()}
            >
              <PaperPlaneRightIcon weight="fill" aria-hidden />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
