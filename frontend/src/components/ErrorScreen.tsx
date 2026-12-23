import { Component, type ReactNode } from "react";

/** Shown in place of a blank page when a screen crashes. */
export class ErrorScreen extends Component<{ children: ReactNode }> {
  state = { crashed: false };

  static getDerivedStateFromError() {
    return { crashed: true };
  }

  render() {
    if (!this.state.crashed) return this.props.children;
    return (
      <main className="crash" role="alert">
        <h1>Something went wrong</h1>
        <p>Reload the page to try again. If you just updated Twiggy, restart the backend first.</p>
        <button type="button" onClick={() => location.reload()}>
          Reload
        </button>
      </main>
    );
  }
}
