import { ChatCircleDotsIcon, PaperPlaneRightIcon } from "@phosphor-icons/react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useGenie } from "../../genie";
import { useSpeech } from "../../useSpeech";
import { MicButton } from "../MicButton";
import { button, muted } from "../ui";
import { ModelPicker } from "./ModelPicker";

const MAX_LENGTH = 1000;

export function MessageBox() {
  const { say, waiting } = useGenie();
  const [draft, setDraft] = useState("");
  const typed = useRef("");
  const input = useRef<HTMLInputElement>(null);
  // Spoken words are added after the typed ones and not sent, so a misheard one can be fixed first.
  const speech = useSpeech({
    onStart: () => (typed.current = draft),
    onWords: (words) => setDraft(`${typed.current} ${words}`.trim().slice(0, MAX_LENGTH)),
    onDone: () => focusUnlessPhone(input.current), // so Enter sends it
  });
  useEffect(() => focusUnlessPhone(input.current), []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (waiting) return;
    speech.cancel();
    say(draft);
    setDraft("");
  }

  return (
    <form className="grid grid-cols-1 gap-2" onSubmit={submit}>
      <div className="flex min-h-14 flex-wrap items-center gap-x-3 rounded-2xl border border-field bg-surface py-1.5 ps-4 pe-1.5 shadow-sm focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
        <ChatCircleDotsIcon size={24} className="shrink-0 text-muted" aria-hidden />
        <input
          ref={input}
          className="h-11 min-w-0 flex-1 basis-40 bg-transparent outline-none placeholder:text-muted"
          aria-label="Message Genie"
          placeholder={speech.listening ? "Listening" : "Tell Genie what you want"}
          value={draft}
          maxLength={MAX_LENGTH}
          autoComplete="off"
          onChange={(event) => {
            speech.cancel();
            setDraft(event.target.value);
          }}
        />
        <div className="ms-auto flex items-center gap-1.5">
          <MicButton speech={speech} label="Speak your message" />
          <ModelPicker />
          <button type="submit" className={button.primary} aria-label="Send" disabled={waiting || !draft.trim()}>
            <PaperPlaneRightIcon weight="fill" aria-hidden />
          </button>
        </div>
      </div>
      {speech.problem && (
        <p role="alert" className={muted}>
          {speech.problem}
        </p>
      )}
    </form>
  );
}

/** On a phone, focus would open the keyboard. */
function focusUnlessPhone(input: HTMLInputElement | null) {
  if (innerWidth >= 640) input?.focus();
}
