import type { ReactNode } from "react";
import { Brand } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";
import { Waves } from "./Waves";
import { WelcomeAside } from "./WelcomeAside";

/** The frame around logging in, signing up and getting started: the form, with what Twiggy does beside it. */
export function WelcomeLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[43fr_57fr]">
      <main className="relative isolate flex flex-col overflow-hidden px-5 py-5 sm:px-10">
        <Waves className="text-brand/8" />
        <header className="flex animate-fade items-center justify-between">
          <Brand />
          <ThemeToggle />
        </header>
        <div className="stagger m-auto grid w-full max-w-sm gap-6 py-10 [&_h1]:font-bold [&_h1]:text-brand">
          {children}
        </div>
      </main>
      <WelcomeAside />
    </div>
  );
}
