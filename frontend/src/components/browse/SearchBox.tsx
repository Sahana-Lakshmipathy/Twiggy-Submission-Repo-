import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { type FormEvent, useState } from "react";
import { button } from "../ui";

/** Searches on submit, not on every letter. */
export function SearchBox({ initial, onSearch }: { initial: string; onSearch: (query: string) => void }) {
  const [text, setText] = useState(initial);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSearch(text.trim());
  };
  return (
    <form
      role="search"
      className="flex h-14 max-w-2xl items-center gap-3 rounded-xl border border-field bg-surface ps-4 pe-1.5 focus-within:border-brand focus-within:ring-1 focus-within:ring-brand"
      onSubmit={submit}
    >
      <MagnifyingGlassIcon className="shrink-0 text-muted" aria-hidden />
      <input
        type="search"
        className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted"
        aria-label="Search by name"
        placeholder="Dosa, paneer biryani, chaat"
        value={text}
        maxLength={100}
        onChange={(e) => setText(e.target.value)}
      />
      <button type="submit" className={button.primary}>
        Search
      </button>
    </form>
  );
}
