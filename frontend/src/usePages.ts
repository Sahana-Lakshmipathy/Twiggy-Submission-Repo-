import { useState } from "react";
import { type Loaded, useLoad } from "./useLoad";

export const PAGE_SIZE = 12;

/** A list that grows a page at a time; `data` holds every page so far. */
export interface Pages<T> extends Loaded<T[]> {
  hasMore: boolean;
  moreError: Error | undefined;
  loadMore: () => Promise<void>;
}

/** The pages after the first. They belong to one first page, so a new search drops them. */
interface Rest<T> {
  after: T[];
  items: T[];
  hasMore: boolean;
  loading?: boolean;
  error?: Error;
}

export function usePages<T>(key: string, load: (offset: number, signal?: AbortSignal) => Promise<T[]>): Pages<T> {
  const first = useLoad(key, (signal) => load(0, signal));
  const [latest, setLatest] = useState<Rest<T>>();
  const after = first.data;
  const rest = latest?.after === after ? latest : undefined;
  const items = rest?.items ?? [];
  const hasMore = rest?.hasMore ?? after?.length === PAGE_SIZE;

  async function loadMore() {
    if (!after || !hasMore || first.loading || rest?.loading) return;
    const settle = (next: Partial<Rest<T>>) =>
      setLatest((current) => (current?.after === after ? { after, items, hasMore, ...next } : current));
    setLatest({ after, items, hasMore, loading: true });
    try {
      const page = await load(after.length + items.length);
      settle({ items: [...items, ...page], hasMore: page.length === PAGE_SIZE });
    } catch (error) {
      settle({ error: error as Error });
    }
  }

  return { ...first, data: after && [...after, ...items], hasMore, moreError: rest?.error, loadMore };
}
