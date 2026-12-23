import { Component, type ReactNode } from "react";
import { button, muted } from "./ui";

/** Shown in place of a blank page when a screen crashes. */
export class ErrorScreen extends Component<{ children: ReactNode }> {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <main className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center" role="alert">
        <h1>Something went wrong</h1>
        <p className={muted}>Reload the page to try again. If you just updated Twiggy, restart the backend first.</p>
        <button type="button" className={button.primary} onClick={() => location.reload()}>
          Reload
        </button>
      </main>
    );
  }
}
