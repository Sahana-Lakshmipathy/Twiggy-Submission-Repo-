import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import type { Pages } from "../../usePages";
import { EmptyState } from "../EmptyState";
import { LoadState } from "../LoadState";
import { MoreOnScroll } from "../MoreOnScroll";
import { button, cardGrid } from "../ui";

/** A grid of cards that loads more as you scroll. */
export function Results<T>({ of, noun, children }: { of: Pages<T>; noun: string; children: (item: T) => ReactNode }) {
  return (
    <LoadState of={of} label={`Finding ${noun}`}>
      {(found) =>
        found.length === 0 ? (
          <NothingFound />
        ) : (
          <>
            <ul className={`${cardGrid} stagger`} aria-label={noun}>
              {found.map(children)}
            </ul>
            <MoreOnScroll of={of} noun={noun} />
          </>
        )
      }
    </LoadState>
  );
}

function NothingFound() {
  return (
    <EmptyState
      Icon={MagnifyingGlassIcon}
      title="Nothing fits all of that"
      text="Try fewer filters or a shorter search."
    >
      <Link to="/" className={button.secondary}>
        Start over
      </Link>
    </EmptyState>
  );
}
