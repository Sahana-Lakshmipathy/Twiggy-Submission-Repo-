import { MicrophoneIcon } from "@phosphor-icons/react";
import type { Speech } from "../useSpeech";
import { button } from "./ui";

/** Shows nothing in a browser that can't turn speech into text. */
export function MicButton({ speech, label }: { speech: Speech; label: string }) {
  if (!speech.supported) return null;
  return (
    <button
      type="button"
      className={`${button.icon} aria-pressed:animate-listen aria-pressed:bg-brand-soft! aria-pressed:text-brand!`}
      aria-label={label}
      aria-pressed={speech.listening}
      title={label}
      onClick={speech.toggle}
    >
      <MicrophoneIcon size={22} weight={speech.listening ? "fill" : "regular"} aria-hidden />
    </button>
  );
}
