import { useEffect, useRef } from "react";
import { PAGE_SIZE, type Pages } from "../usePages";
import { Loader } from "./Loader";
import { alert, button, muted } from "./ui";

/** Sits under a list and loads the next page shortly before it scrolls into view. */
export function MoreOnScroll<T>({ of, noun }: { of: Pages<T>; noun: string }) {
  const marker = useRef<HTMLDivElement>(null);
  const loadMore = useRef(of.loadMore);
  loadMore.current = of.loadMore;
  const count = of.data?.length ?? 0;
  const isWaiting = of.hasMore && !of.moreError && !of.loading;

  // Watching again after each page also covers a page too short to push the marker out of view.
  useEffect(() => {
    if (!isWaiting) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) void loadMore.current();
      },
      { rootMargin: "300px" },
    );
    observer.observe(marker.current!);
    return () => observer.disconnect();
  }, [isWaiting, count]);

  if (of.moreError) {
    return (
      <div className="grid justify-items-center gap-4" role="alert">
        <p className={alert}>{of.moreError.message}</p>
        <button type="button" className={button.secondary} onClick={() => void of.loadMore()}>
          Try again
        </button>
      </div>
    );
  }
  if (of.hasMore) {
    return (
      <div ref={marker} className="py-6">
        <Loader label={`Loading more ${noun}`} />
      </div>
    );
  }
  return (
    count > PAGE_SIZE && (
      <p className={`${muted} py-6 text-center`}>
        That's all {count} {noun}.
      </p>
    )
  );
}
