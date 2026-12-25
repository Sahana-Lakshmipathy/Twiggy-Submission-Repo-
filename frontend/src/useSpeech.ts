import { useEffect, useRef, useState } from "react";

/** The part of the browser's SpeechRecognition used here. TypeScript only knows its results. */
interface Recogniser {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: SpeechRecognitionResultList }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecogniserClass = new () => Recogniser;

const PROBLEMS: Record<string, string> = {
  "not-allowed": "Allow the microphone for this site in your browser, then try again.",
  "audio-capture": "No microphone was found.",
  "no-speech": "I didn't hear anything. Try again.",
};

export interface Speech {
  /** False in browsers without speech recognition, such as Firefox. */
  supported: boolean;
  listening: boolean;
  problem: string | null;
  /** Starts listening, or finishes early and keeps what was heard. */
  toggle: () => void;
  /** Stops listening and drops whatever has not arrived yet. */
  cancel: () => void;
}

interface Handlers {
  onStart?: () => void;
  /** All the words so far, each time more are recognised. */
  onWords: (words: string) => void;
  /** The final words, once the speaker pauses. Not called when nothing was heard. */
  onDone?: (words: string) => void;
}

/** Speech to text by the browser itself. */
export function useSpeech(handlers: Handlers): Speech {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const active = useRef<Recogniser>(null);
  const latest = useRef(handlers);
  useEffect(() => {
    latest.current = handlers;
  });
  useEffect(() => () => drop(active.current), []);

  const Recognition = recogniserClass();

  function start() {
    if (!Recognition) return;
    const recogniser = new Recognition();
    let words = "";
    recogniser.lang = "en-IN";
    recogniser.interimResults = true;
    recogniser.onresult = ({ results }) => {
      words = toWords(results);
      latest.current.onWords(words);
    };
    recogniser.onerror = ({ error }) =>
      setProblem(PROBLEMS[error] ?? "Voice input isn't working right now. Type instead.");
    recogniser.onend = () => {
      active.current = null;
      setListening(false);
      if (words) latest.current.onDone?.(words);
    };
    active.current = recogniser;
    latest.current.onStart?.();
    setProblem(null);
    setListening(true);
    recogniser.start();
  }

  function cancel() {
    drop(active.current);
    active.current = null;
    setListening(false);
    setProblem(null);
  }

  const toggle = () => (active.current ? active.current.stop() : start());
  return { supported: Boolean(Recognition), listening, problem, toggle, cancel };
}

function recogniserClass(): RecogniserClass | undefined {
  const browser = window as { SpeechRecognition?: RecogniserClass; webkitSpeechRecognition?: RecogniserClass };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

function drop(recogniser: Recogniser | null) {
  if (!recogniser) return;
  recogniser.onresult = recogniser.onerror = recogniser.onend = null;
  recogniser.abort();
}

/** Some browsers end the words with a full stop, which would spoil a search. */
function toWords(results: SpeechRecognitionResultList): string {
  const heard = Array.from(results, (result) => result[0]?.transcript ?? "").join("");
  return heard.replace(/\s+/g, " ").trim().replace(/\.$/, "");
}
