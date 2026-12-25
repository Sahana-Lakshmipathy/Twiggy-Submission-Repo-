import { ChatCircleDotsIcon, PaperPlaneRightIcon } from "@phosphor-icons/react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useGenie } from "../../genie";
import { button } from "../ui";
import { ModelPicker } from "./ModelPicker";

export function MessageBox() {
  const { say, waiting } = useGenie();
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (innerWidth >= 640) input.current?.focus(); // on a phone this would open the keyboard
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (waiting) return;
    say(draft);
    setDraft("");
  }

  return (
    <form
      className="flex min-h-14 flex-wrap items-center gap-x-3 rounded-2xl border border-field bg-surface py-1.5 ps-4 pe-1.5 shadow-sm focus-within:border-brand focus-within:ring-1 focus-within:ring-brand"
      onSubmit={submit}
    >
      <ChatCircleDotsIcon size={24} className="shrink-0 text-muted" aria-hidden />
      <input
        ref={input}
        className="h-11 min-w-0 flex-1 basis-40 bg-transparent outline-none placeholder:text-muted"
        aria-label="Message Genie"
        placeholder="Tell Genie what you want"
        value={draft}
        maxLength={1000}
        autoComplete="off"
        onChange={(event) => setDraft(event.target.value)}
      />
      <div className="ms-auto flex items-center gap-1.5">
        <ModelPicker />
        <button type="submit" className={button.primary} aria-label="Send" disabled={waiting || !draft.trim()}>
          <PaperPlaneRightIcon weight="fill" aria-hidden />
        </button>
      </div>
    </form>
  );
}
