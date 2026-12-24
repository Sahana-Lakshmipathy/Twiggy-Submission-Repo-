import { UserCircleIcon } from "@phosphor-icons/react";
import { muted } from "../ui";

/** Plain text, because a username can't change. */
export function Username({ name }: { name: string }) {
  return (
    <div className="flex items-center gap-3 border-b border-line pb-6">
      <UserCircleIcon size={48} weight="light" className="shrink-0 text-brand" aria-hidden />
      <p className="grid">
        <span className={muted}>Username</span>
        <span className="text-lg font-semibold wrap-anywhere">{name}</span>
      </p>
    </div>
  );
}
