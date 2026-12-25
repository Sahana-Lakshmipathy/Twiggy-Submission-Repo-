import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { fakeBackend, openApp, reply } from "./helpers";

/** Stands in for the browser's recognition. Tests speak through it. */
class FakeRecognition {
  static last: FakeRecognition;
  onresult: ((event: object) => void) | null = null;
  onerror: ((event: object) => void) | null = null;
  onend: (() => void) | null = null;
  start = vi.fn();
  abort = vi.fn();
  stop = vi.fn(() => this.end());
  constructor() {
    FakeRecognition.last = this;
  }
  hear(...parts: string[]) {
    act(() => this.onresult?.({ results: parts.map((transcript) => [{ transcript }]) }));
  }
  fail(error: string) {
    act(() => this.onerror?.({ error }));
    this.end();
  }
  end() {
    act(() => this.onend?.());
  }
}

beforeEach(() => vi.stubGlobal("webkitSpeechRecognition", FakeRecognition));
afterEach(() => vi.unstubAllGlobals());

const mic = (name: string) => screen.findByRole("button", { name });
const speech = () => FakeRecognition.last;

test("a spoken search fills the box and runs once the speaker pauses", async () => {
  const user = userEvent.setup();
  const { calls } = fakeBackend({});
  const searches = () => calls.filter((call) => call.query.get("q")).map((call) => call.query.get("q"));
  openApp();
  const button = await mic("Search by voice");
  await user.click(button);
  expect(button.getAttribute("aria-pressed")).toBe("true");
  speech().hear("Paneer");
  expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("Paneer");
  speech().hear("Paneer", " biryani.");
  expect(searches()).toEqual([]);
  speech().end();
  await waitFor(() => expect(searches()).toEqual(["Paneer biryani"]));
  expect((await mic("Search by voice")).getAttribute("aria-pressed")).toBe("false");
});

test("speech is added to Genie's message box but not sent", async () => {
  const user = userEvent.setup();
  const { calls } = fakeBackend({ "POST /api/chat": () => reply("Here you go") });
  openApp("/genie");
  const button = await mic("Speak your message");
  const box = screen.getByLabelText<HTMLInputElement>("Message Genie");
  await user.type(box, "Find me");
  await user.click(button);
  speech().hear("two dosas");
  await user.click(button); // pressing again finishes
  expect(speech().stop).toHaveBeenCalled();
  await user.click(button);
  speech().hear("under 300");
  expect(box.value).toBe("Find me two dosas under 300");
  expect(calls.some((call) => call.route === "POST /api/chat")).toBe(false);

  await user.click(screen.getByRole("button", { name: "Send" })); // still listening
  await within(screen.getByRole("log")).findByText("Here you go");
  expect(speech().abort).toHaveBeenCalled();
  speech().hear("under 300 please");
  expect(box.value).toBe("");
});

test("typing takes over from speaking", async () => {
  const user = userEvent.setup();
  fakeBackend({});
  openApp();
  await user.click(await mic("Search by voice"));
  speech().hear("dosa");
  await user.type(screen.getByRole("searchbox"), "s");
  speech().hear("something else");
  expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("dosas");
});

test.each([
  ["not-allowed", /Allow the microphone/],
  ["no-speech", /didn't hear anything/],
  ["network", /Type instead/],
])("a %s problem is explained, and cleared by trying again", async (error, message) => {
  const user = userEvent.setup();
  fakeBackend({});
  openApp();
  await user.click(await mic("Search by voice"));
  speech().fail(error);
  expect(screen.getByRole("alert").textContent).toMatch(message);
  await user.click(await mic("Search by voice"));
  expect(screen.queryByRole("alert")).toBeNull();
});

test("leaving the page stops listening", async () => {
  const user = userEvent.setup();
  fakeBackend({});
  openApp();
  await user.click(await mic("Search by voice"));
  await user.click(screen.getByRole("link", { name: "Ask Genie" }));
  await waitFor(() => expect(speech().abort).toHaveBeenCalled());
});

test("no mic is shown where the browser can't recognise speech", async () => {
  vi.stubGlobal("webkitSpeechRecognition", undefined);
  fakeBackend({});
  openApp();
  await screen.findByRole("searchbox");
  expect(screen.queryByRole("button", { name: "Search by voice" })).toBeNull();
});
