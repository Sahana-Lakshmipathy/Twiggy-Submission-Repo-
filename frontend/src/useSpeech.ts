import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "./api";
import { canRecord, record } from "./recorder";

const PROBLEMS: Record<string, string> = {
  NotAllowedError: "Allow the microphone for this site in your browser, then try again.",
  NotFoundError: "No microphone was found.",
};
const UNHEARD = "I didn't hear anything. Try again, a little closer to the microphone.";

export interface Speech {
  supported: boolean;
  /** Writing is the short wait while the backend turns the recording into text. */
  state: "idle" | "listening" | "writing";
  problem: string | undefined;
  /** Starts listening, or finishes without waiting for a pause. */
  toggle: () => void;
  /** Stops and forgets what was said. */
  cancel: () => void;
}

interface Run {
  finished: AbortController;
  cancelled: AbortController;
}

/** Speech to text. `onWords` gets the words once the speaker pauses. */
export function useSpeech(onWords: (words: string) => void): Speech {
  const [state, setState] = useState<Speech["state"]>("idle");
  const [problem, setProblem] = useState<string>();
  const active = useRef<Run>(null);
  const latest = useRef(onWords);
  useEffect(() => {
    latest.current = onWords;
  });
  useEffect(() => () => stop(active.current), []);

  async function start() {
    const run = { finished: new AbortController(), cancelled: new AbortController() };
    const { signal } = run.cancelled;
    active.current = run;
    setProblem(undefined);
    setState("listening");
    let words = "";
    let failure: string | undefined;
    try {
      const audio = await record(run.finished.signal);
      if (signal.aborted) return;
      setState("writing");
      if (audio) words = (await api.transcribe(audio, signal)).text;
      if (!words) failure = UNHEARD;
    } catch (error) {
      failure = explain(error as Error);
    }
    if (signal.aborted) return;
    active.current = null;
    setState("idle");
    setProblem(failure);
    if (words) latest.current(words);
  }

  function cancel() {
    stop(active.current);
    active.current = null;
    setState("idle");
    setProblem(undefined);
  }

  const toggle = () => (active.current ? active.current.finished.abort() : void start());
  return { supported: canRecord(), state, problem, toggle, cancel };
}

function stop(run: Run | null) {
  run?.cancelled.abort();
  run?.finished.abort(); // lets go of the microphone
}

const explain = (error: Error) =>
  error instanceof ApiError ? error.message : (PROBLEMS[error.name] ?? "The microphone isn't working. Type instead.");
