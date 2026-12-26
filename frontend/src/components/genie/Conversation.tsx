import { useEffect, useRef } from "react";
import { useGenie } from "../../genie";
import { button } from "../ui";
import { GenieBubble, Message } from "./Message";
import { ToolCalls } from "./ToolCalls";

/** Everything said so far, scrolled so the latest question and its answer are in view. */
export function Conversation() {
  const { messages, waiting, status, toolCalls, draft, problem, retry } = useGenie();
  const question = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The braces matter: some browsers return a promise here, and React would call it as a cleanup.
    question.current?.scrollIntoView({ block: "start" });
  }, [messages, waiting, problem]);

  const latest = messages.findLastIndex((message) => message.role === "user");
  return (
    <div className="min-h-0 flex-1 overflow-y-auto" role="log" aria-label="Conversation">
      <div className="mx-auto flex max-w-5xl flex-col gap-5 px-4 py-6 sm:px-8">
        <GenieBubble>Hi, I'm Genie. What are you in the mood for?</GenieBubble>
        {messages.map((message, index) => (
          <div key={index} ref={index === latest ? question : undefined} className="flex scroll-mt-6 flex-col gap-5">
            <Message message={message} isLatest={index === messages.length - 1} />
          </div>
        ))}
        <ToolCalls calls={toolCalls} />
        {waiting && (draft ? <GenieBubble>{draft}</GenieBubble> : <Thinking status={status} />)}
        {problem && (
          <GenieBubble>
            <p>{problem}</p>
            <button type="button" className={`${button.secondary} mt-3 mb-1`} onClick={retry}>
              Try again
            </button>
          </GenieBubble>
        )}
      </div>
    </div>
  );
}

function Thinking({ status }: { status: string | undefined }) {
  return (
    <GenieBubble>
      <span className="flex h-6 items-center gap-1.5">
        <span className={status ? "me-1 text-muted" : "sr-only"}>{status ?? "Genie is thinking"}</span>
        {[0, 1, 2].map((dot) => (
          <span
            key={dot}
            aria-hidden
            className="size-2 animate-steam rounded-full bg-brand"
            style={{ animationDelay: `${dot * 200}ms` }}
          />
        ))}
      </span>
    </GenieBubble>
  );
}
