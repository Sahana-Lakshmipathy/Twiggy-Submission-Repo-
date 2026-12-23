import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(cleanup);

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
