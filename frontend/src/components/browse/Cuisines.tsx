import { cuisinePhoto } from "../../food";
import { CUISINES } from "../../types";
import { FoodPhoto } from "../FoodPhoto";

/** Choosing the chosen cuisine again clears it. */
export function Cuisines({ chosen, onChoose }: { chosen: string | null; onChoose: (cuisine: string) => void }) {
  return (
    <div
      className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
      role="group"
      aria-label="Cuisine"
    >
      {CUISINES.map((cuisine) => {
        const isChosen = cuisine === chosen;
        return (
          <button
            key={cuisine}
            type="button"
            aria-pressed={isChosen}
            className="flex h-12 shrink-0 items-center gap-2.5 rounded-full border border-line ps-1.5 pe-5 text-sm font-medium transition-colors hover:bg-sunken aria-pressed:border-brand aria-pressed:bg-brand-soft aria-pressed:text-brand"
            onClick={() => onChoose(isChosen ? "" : cuisine)}
          >
            <FoodPhoto src={cuisinePhoto(cuisine)} className="size-9 rounded-full" eager />
            {cuisine}
          </button>
        );
      })}
    </div>
  );
}
