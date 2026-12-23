import { useCallback, useEffect, useRef, useState } from "react";

export interface Loaded<T> {
  data: T | undefined;
  error: Error | undefined;
  loading: boolean;
  reload: () => void;
  /** Shows data that a save returned, without loading it again. */
  replace: (data: T) => void;
}

/**
 * Loads data whenever `key` changes; a null key loads nothing.
 * The previous data stays available while the next is on its way, and late answers are dropped.
 */
export function useLoad<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>): Loaded<T> {
  const [state, setState] = useState<{ data?: T; error?: Error; settled?: string }>({});
  const [attempt, setAttempt] = useState(0);
  const latestLoad = useRef(load);
  latestLoad.current = load;
  const request = key === null ? null : `${key}#${attempt}`;

  useEffect(() => {
    if (request === null) return setState({});
    const controller = new AbortController();
    latestLoad.current(controller.signal).then(
      (data) => !controller.signal.aborted && setState({ data, settled: request }),
      (error) => !controller.signal.aborted && setState({ error, settled: request }),
    );
    return () => controller.abort();
  }, [request]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return {
    data: state.data,
    error: state.error,
    loading: request !== null && state.settled !== request,
    reload,
    replace: (data) => setState({ data, settled: request ?? undefined }),
  };
}
