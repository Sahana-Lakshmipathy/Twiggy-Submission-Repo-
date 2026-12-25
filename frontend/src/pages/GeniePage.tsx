import { ArrowCounterClockwiseIcon } from "@phosphor-icons/react";
import { CartContents } from "../components/cart/CartContents";
import { Conversation } from "../components/genie/Conversation";
import { MessageBox } from "../components/genie/MessageBox";
import { ModelPicker } from "../components/genie/ModelPicker";
import { Suggestions } from "../components/genie/Suggestions";
import { button } from "../components/ui";
import { Waves } from "../components/Waves";
import { useGenie } from "../genie";

/** The chat fills the screen, with the live cart beside it where there is room. */
export function GeniePage() {
  const { messages, waiting, startOver } = useGenie();
  return (
    <div className="grid h-full grid-cols-1 lg:grid-cols-[1fr_22rem]">
      <div className="flex min-h-0 flex-col">
        <header className="relative isolate overflow-hidden border-b border-line bg-linear-to-r from-transparent to-brand-soft">
          <Waves className="h-full! text-brand/8" />
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-2 gap-y-3 px-4 py-4 sm:px-8 sm:py-6">
            <div className="me-auto">
              <h1>Ask Genie</h1>
              <p className="text-muted">Tell me what you feel like eating</p>
            </div>
            <ModelPicker />
            {messages.length > 0 && (
              <button type="button" className={button.secondary} disabled={waiting} onClick={startOver}>
                <ArrowCounterClockwiseIcon aria-hidden /> <span className="max-sm:sr-only">New chat</span>
              </button>
            )}
          </div>
        </header>
        <Conversation />
        <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-3 px-4 pt-2 pb-4 sm:px-8 sm:pb-6">
          <Suggestions />
          <MessageBox />
        </div>
      </div>
      <aside className="flex min-h-0 flex-col border-s border-line bg-surface max-lg:hidden" aria-label="Your cart">
        <h2 className="border-b border-line px-5 py-4">Your cart</h2>
        <CartContents />
      </aside>
    </div>
  );
}
