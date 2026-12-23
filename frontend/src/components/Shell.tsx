import { LogOut, ReceiptText, UserRound, UtensilsCrossed } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import { Brand } from "./Brand";
import { CartPanel } from "./CartPanel";
import { GenieChat } from "./GenieChat";
import { ThemeToggle } from "./ThemeToggle";

/** Header, the current page with the cart beside it, and the chat above everything. */
export function Shell() {
  const { logout } = useAuth();
  return (
    <>
      <a href="#content" className="skip-link">
        Skip to content
      </a>
      <header className="topbar">
        <NavLink to="/" className="brand">
          <Brand />
        </NavLink>
        <nav aria-label="Main">
          <NavLink to="/" end>
            <UtensilsCrossed aria-hidden /> Browse
          </NavLink>
          <NavLink to="/orders">
            <ReceiptText aria-hidden /> Orders
          </NavLink>
          <NavLink to="/profile">
            <UserRound aria-hidden /> Profile
          </NavLink>
        </nav>
        <ThemeToggle />
        <button type="button" className="icon-button" aria-label="Log out" title="Log out" onClick={logout}>
          <LogOut aria-hidden />
        </button>
      </header>
      <div className="layout">
        <main id="content" tabIndex={-1}>
          <Outlet />
        </main>
        <CartPanel />
      </div>
      <footer className="footer">
        <p>Twiggy is a demo. No real food is cooked or delivered.</p>
        <Link to="/credits">Photo credits</Link>
      </footer>
      <CartNotice />
      <GenieChat />
    </>
  );
}

function CartNotice() {
  const { notice, dismissNotice } = useCart();
  return (
    <div role="status" className="notice-area">
      {notice && (
        <div className="notice">
          <span>{notice.message}</span>
          {notice.action && (
            <button type="button" onClick={notice.action.run}>
              {notice.action.label}
            </button>
          )}
          <button type="button" className="quiet" onClick={dismissNotice}>
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
