import { ChatCircleDotsIcon, PaperPlaneRightIcon } from "@phosphor-icons/react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { useGenie } from "../../genie";
import { useSpeech } from "../../useSpeech";
import { MicButton, speechHint } from "../MicButton";
import { button, muted } from "../ui";
import { ModelPicker } from "./ModelPicker";

const MAX_LENGTH = 1000;

export function MessageBox() {
  const { say, waiting } = useGenie();
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);
  // A spoken message is sent by itself. While Genie is still answering it waits in the box.
  const speech = useSpeech((words) => {
    const message = `${draft} ${words}`.trim().slice(0, MAX_LENGTH);
    if (waiting) setDraft(message);
    else send(message);
  });
  useEffect(() => focusUnlessPhone(input.current), []);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (waiting) return;
    speech.cancel();
    send(draft);
  }

  function send(message: string) {
    say(message);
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
          placeholder={speechHint(speech) ?? "Tell Genie what you want"}
          value={draft}
          maxLength={MAX_LENGTH}
          autoComplete="off"
          onChange={(event) => setDraft(event.target.value)}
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
