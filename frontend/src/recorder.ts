const CHECK_MS = 100;
const PAUSE_MS = 1500; // this much quiet after speaking ends the recording
const PATIENCE_MS = 8000; // how long to wait for the first word
const LONGEST_MS = 30_000;
const VOICE = 0.01; // loudness from 0 to 1. A quiet room stays below it

export const canRecord = () => "mediaDevices" in navigator && "MediaRecorder" in window;

/**
 * Records until the speaker pauses or `finished` is aborted. Returns nothing when no voice was heard, because Whisper
 * makes up words for silence.
 */
export async function record(finished: AbortSignal): Promise<Blob | undefined> {
  const microphone = await navigator.mediaDevices.getUserMedia({ audio: true });
  const context = new AudioContext();
  try {
    const recorder = new MediaRecorder(microphone);
    const parts: Blob[] = [];
    recorder.ondataavailable = ({ data }) => parts.push(data);
    const stopped = new Promise((resolve) => (recorder.onstop = resolve));
    recorder.start();
    const heard = await untilPause(loudness(context, microphone), finished);
    recorder.stop();
    await stopped;
    return heard ? new Blob(parts, { type: recorder.mimeType }) : undefined;
  } finally {
    microphone.getTracks().forEach((track) => track.stop()); // turns the browser's recording sign off
    void context.close();
  }
}

/** Returns a function that measures how loud the microphone is right now. */
function loudness(context: AudioContext, microphone: MediaStream): () => number {
  const analyser = context.createAnalyser();
  context.createMediaStreamSource(microphone).connect(analyser);
  const wave = new Float32Array(analyser.fftSize);
  return () => {
    analyser.getFloatTimeDomainData(wave);
    return Math.sqrt(wave.reduce((sum, value) => sum + value * value, 0) / wave.length);
  };
}

/** Resolves when the speaker is done, with whether there was a voice at all. */
function untilPause(measure: () => number, finished: AbortSignal): Promise<boolean> {
  const start = Date.now();
  let lastVoice: number | undefined;
  return new Promise((resolve) => {
    const timer = setInterval(() => {
      const now = Date.now();
      if (measure() > VOICE) lastVoice = now;
      const quiet = lastVoice ? now - lastVoice > PAUSE_MS : now - start > PATIENCE_MS;
      if (!quiet && !finished.aborted && now - start < LONGEST_MS) return;
      clearInterval(timer);
      resolve(lastVoice !== undefined);
    }, CHECK_MS);
  });
}
