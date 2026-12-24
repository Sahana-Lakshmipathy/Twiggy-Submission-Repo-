import { type Icon, LeafIcon, LightningIcon, PepperIcon, ShoppingBagIcon } from "@phosphor-icons/react";
import { useGenie } from "../../genie";

const IDEAS: { Icon: Icon; text: string }[] = [
  { Icon: PepperIcon, text: "Something spicy under ₹300" },
  { Icon: LeafIcon, text: "Something light" },
  { Icon: LightningIcon, text: "Quick lunch" },
  { Icon: ShoppingBagIcon, text: "What's in my cart?" },
];

/** Things to say with one tap. */
export function Suggestions() {
  const { waiting, say } = useGenie();
  return (
    <div className="flex gap-2 overflow-x-auto py-1 [scrollbar-width:none]" role="group" aria-label="Suggestions">
      {IDEAS.map(({ Icon, text }) => (
        <button
          key={text}
          type="button"
          className="flex h-10 shrink-0 items-center gap-2 rounded-full bg-brand-soft px-4 text-sm font-medium transition enabled:hover:bg-brand/20 enabled:active:scale-97 disabled:opacity-50"
          disabled={waiting}
          onClick={() => say(text)}
        >
          <Icon size={18} className="text-brand" aria-hidden /> {text}
        </button>
      ))}
    </div>
  );
}
