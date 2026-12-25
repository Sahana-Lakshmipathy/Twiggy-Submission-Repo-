import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { type FormEvent, useState } from "react";
import { useSpeech } from "../../useSpeech";
import { MicButton, speechHint } from "../MicButton";
import { button, muted } from "../ui";

const MAX_LENGTH = 100;

/** Searches on submit, or when a spoken search ends, not on every letter. */
export function SearchBox({ initial, onSearch }: { initial: string; onSearch: (query: string) => void }) {
  const [text, setText] = useState(initial);
  const speech = useSpeech((words) => {
    const query = words.replace(/[.,!?]+$/, "").slice(0, MAX_LENGTH); // it is written as a sentence
    setText(query);
    onSearch(query);
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    speech.cancel();
    onSearch(text.trim());
  };
  return (
    <form role="search" className="grid max-w-2xl grid-cols-1 gap-2" onSubmit={submit}>
      <div className="flex h-14 items-center gap-3 rounded-xl border border-field bg-surface ps-4 pe-1.5 focus-within:border-brand focus-within:ring-1 focus-within:ring-brand">
        <MagnifyingGlassIcon className="shrink-0 text-muted" aria-hidden />
        <input
          type="search"
          className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
          aria-label="Search dishes, restaurants and cuisines"
          placeholder={speechHint(speech) ?? "Dish, restaurant or cuisine"}
          value={text}
          maxLength={MAX_LENGTH}
          onChange={(e) => {
            speech.cancel();
            setText(e.target.value);
          }}
        />
        <MicButton speech={speech} label="Search by voice" />
        <button type="submit" className={button.primary}>
          Search
        </button>
      </div>
      {speech.problem && (
        <p role="alert" className={muted}>
          {speech.problem}
        </p>
      )}
    </form>
  );
}
