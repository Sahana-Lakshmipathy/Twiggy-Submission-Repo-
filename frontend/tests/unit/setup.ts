import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(cleanup);

// jsdom has no scrolling. Chrome returns a promise from it, so this does too.
Element.prototype.scrollIntoView = () => Promise.resolve() as unknown as void;
