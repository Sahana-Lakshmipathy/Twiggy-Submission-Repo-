import { act, cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(cleanup);

// Nothing scrolls into view in jsdom until a test calls scrollToEnd().
const watching = new Set<() => void>();
globalThis.IntersectionObserver = class {
  private notify: () => void;
  constructor(callback: IntersectionObserverCallback) {
    this.notify = () => callback([{ isIntersecting: true } as IntersectionObserverEntry], this as never);
  }
  observe() {
    watching.add(this.notify);
  }
  disconnect() {
    watching.delete(this.notify);
  }
} as never;
export const scrollToEnd = () => act(() => watching.forEach((notify) => notify()));

globalThis.scrollTo = () => {};

// jsdom has no scrolling. Chrome returns a promise from it, so this does too.
Element.prototype.scrollIntoView = () => Promise.resolve() as unknown as void;

// jsdom has no modal dialogs either, only the open attribute.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  this.open = false;
  this.dispatchEvent(new Event("close"));
};
