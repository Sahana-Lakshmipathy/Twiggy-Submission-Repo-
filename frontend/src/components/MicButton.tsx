import { CircleNotchIcon, MicrophoneIcon } from "@phosphor-icons/react";
import type { Speech } from "../useSpeech";
import { button } from "./ui";

/** Shows nothing in a browser that can't record. */
export function MicButton({ speech, label }: { speech: Speech; label: string }) {
  if (!speech.supported) return null;
  const listening = speech.state === "listening";
  const writing = speech.state === "writing";
  return (
    <button
      type="button"
      className={`${button.icon} aria-pressed:animate-listen aria-pressed:bg-brand-soft! aria-pressed:text-brand!`}
      aria-label={label}
      aria-pressed={listening}
      aria-busy={writing}
      disabled={writing}
      title={label}
      onClick={speech.toggle}
    >
      {writing ? (
        <CircleNotchIcon size={22} className="animate-spin" aria-hidden />
      ) : (
        <MicrophoneIcon size={22} weight={listening ? "fill" : "regular"} aria-hidden />
      )}
    </button>
  );
}

/** The hint inside the text box while speaking. */
export const speechHint = (speech: Speech) =>
  ({ idle: undefined, listening: "Listening", writing: "Writing it down" })[speech.state];
