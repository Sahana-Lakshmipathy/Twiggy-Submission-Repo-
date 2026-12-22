import { NavLink, Outlet } from "react-router";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import { CartPanel } from "./CartPanel";

/** Header, the current page, and the cart beside it. The Genie chat will be one more page in the outlet. */
export function Shell() {
  const { logout } = useAuth();
  return (
    <>
      <header className="topbar">
        <NavLink to="/" className="brand">
          <img src="/twig.svg" alt="" width="28" height="28" />
          <span>Twiggy</span>
        </NavLink>
        <nav aria-label="Main">
          <NavLink to="/" end>
            Browse
          </NavLink>
          <NavLink to="/orders">Orders</NavLink>
          <NavLink to="/profile">Profile</NavLink>
        </nav>
        <button type="button" className="quiet" onClick={logout}>
          Log out
        </button>
      </header>
      <div className="layout">
        <main>
          <Outlet />
        </main>
        <CartPanel />
      </div>
      <CartNotice />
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
