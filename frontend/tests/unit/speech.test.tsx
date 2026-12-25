import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakeBackend, json, openApp, refusal, reply } from "./helpers";

const TRANSCRIBE = "POST /api/transcribe";
let volume = 0;
const stopTrack = vi.fn();
const getUserMedia = vi.fn();

/** Stands in for the browser's recorder: one piece of sound, handed over when it stops. */
class FakeRecorder {
  mimeType = "audio/webm";
  ondataavailable?: (event: { data: Blob }) => void;
  onstop?: () => void;
  start() {}
  stop() {
    this.ondataavailable?.({ data: new Blob(["sound"]) });
    this.onstop?.();
  }
}
class FakeAudioContext {
  createAnalyser = () => ({ fftSize: 4, getFloatTimeDomainData: (wave: Float32Array) => wave.fill(volume) });
  createMediaStreamSource = () => ({ connect() {} });
  close = async () => {};
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  volume = 0;
  stopTrack.mockClear();
  getUserMedia.mockReset().mockResolvedValue({ getTracks: () => [{ stop: stopTrack }] });
  vi.stubGlobal("MediaRecorder", FakeRecorder);
  vi.stubGlobal("AudioContext", FakeAudioContext);
  Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "mediaDevices");
});

const setup = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
const mic = (name = "Search by voice") => screen.findByRole("button", { name });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
async function speak() {
  volume = 0.2;
  await wait(500);
  volume = 0;
}

test("a spoken search runs once the speaker pauses", async () => {
  const user = setup();
  const { calls, count } = fakeBackend({ [TRANSCRIBE]: () => json({ text: "Paneer biryani." }) });
  openApp();
  await user.click(await mic());
  expect((await mic()).getAttribute("aria-pressed")).toBe("true");
  await speak();
  await wait(1000);
  expect(count(TRANSCRIBE)).toBe(0); // still listening
  await wait(1000);
  await waitFor(() => expect(calls.some((call) => call.query.get("q") === "Paneer biryani")).toBe(true));
  expect(calls.find((call) => call.route === TRANSCRIBE)?.body).toBeInstanceOf(Blob);
  expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("Paneer biryani");
  expect((await mic()).getAttribute("aria-pressed")).toBe("false");
  expect(stopTrack).toHaveBeenCalled();
});

test("speech is sent to Genie by itself, after anything typed", async () => {
  const user = setup();
  const { calls } = fakeBackend({
    [TRANSCRIBE]: () => json({ text: "two dosas under 300." }),
    "POST /api/chat": () => reply("Here you go"),
  });
  openApp("/genie");
  const box = await screen.findByLabelText<HTMLInputElement>("Message Genie");
  await user.type(box, "Find me");
  await user.click(await mic("Speak your message"));
  await speak();
  await user.click(await mic("Speak your message")); // pressing again finishes without a pause
  await within(screen.getByRole("log")).findByText("Here you go");
  expect(calls.filter((call) => call.route === "POST /api/chat").map((call) => call.body)).toEqual([
    { messages: [{ role: "user", content: "Find me two dosas under 300." }] },
  ]);
  expect(box.value).toBe("");
});

test("speech waits in the box while Genie is still answering", async () => {
  const user = setup();
  const { count } = fakeBackend({
    [TRANSCRIBE]: () => json({ text: "And a vada." }),
    "POST /api/chat": () => new Promise<Response>(() => {}),
  });
  openApp("/genie");
  const box = await screen.findByLabelText<HTMLInputElement>("Message Genie");
  await user.type(box, "One dosa{Enter}");
  await user.click(await mic("Speak your message"));
  await speak();
  await wait(2000);
  await waitFor(() => expect(box.value).toBe("And a vada."));
  expect(count("POST /api/chat")).toBe(1);
});

test("typing a search takes over from speaking", async () => {
  const user = setup();
  const { count } = fakeBackend({});
  openApp();
  await user.click(await mic());
  await speak();
  await user.type(screen.getByRole("searchbox"), "dosa");
  await wait(3000);
  expect(count(TRANSCRIBE)).toBe(0);
  expect(stopTrack).toHaveBeenCalled();
  expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("dosa");
});

test("silence is not sent", async () => {
  const user = setup();
  const { count } = fakeBackend({});
  openApp();
  await user.click(await mic());
  await wait(9000);
  expect((await screen.findByRole("alert")).textContent).toMatch(/didn't hear anything/);
  expect(count(TRANSCRIBE)).toBe(0);
});

test("a blocked microphone is explained, and trying again clears it", async () => {
  const user = setup();
  fakeBackend({});
  getUserMedia.mockRejectedValueOnce(new DOMException("", "NotAllowedError"));
  openApp();
  await user.click(await mic());
  expect((await screen.findByRole("alert")).textContent).toMatch(/Allow the microphone/);
  await user.click(await mic());
  expect(screen.queryByRole("alert")).toBeNull();
});

test("the backend's reason is shown when no model can listen", async () => {
  const user = setup();
  fakeBackend({
    [TRANSCRIBE]: () => refusal(503, "speech_busy", "Voice input isn't working right now. Type instead."),
  });
  openApp();
  await user.click(await mic());
  await speak();
  await wait(2000);
  expect((await screen.findByRole("alert")).textContent).toMatch(/Type instead/);
});

test("leaving the page lets go of the microphone", async () => {
  const user = setup();
  const { count } = fakeBackend({});
  openApp();
  await user.click(await mic());
  await speak();
  await user.click(screen.getByRole("link", { name: "Ask Genie" }));
  await wait(3000);
  expect(stopTrack).toHaveBeenCalled();
  expect(count(TRANSCRIBE)).toBe(0);
});

test("no mic is shown where the browser can't record", async () => {
  vi.stubGlobal("MediaRecorder", undefined);
  Reflect.deleteProperty(globalThis, "MediaRecorder");
  fakeBackend({});
  openApp();
  await screen.findByRole("searchbox");
  expect(screen.queryByRole("button", { name: "Search by voice" })).toBeNull();
});
