import { ForkKnifeIcon, type Icon, MapPinIcon, ReceiptIcon, SparkleIcon, UserIcon } from "@phosphor-icons/react";
import { useEffect } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigationType } from "react-router";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import { Brand } from "./Brand";
import { CartPanel } from "./CartPanel";
import { Doodles } from "./Doodles";
import { ProfileMenu } from "./ProfileMenu";
import { button } from "./ui";

const PAGES: { to: string; label: string; Icon: Icon }[] = [
  { to: "/", label: "Browse", Icon: ForkKnifeIcon },
  { to: "/genie", label: "Genie", Icon: SparkleIcon },
  { to: "/orders", label: "Orders", Icon: ReceiptIcon },
  { to: "/profile", label: "Profile", Icon: UserIcon },
];

const pageMain =
  "mx-auto grid min-h-[80dvh] max-w-7xl animate-rise grid-cols-1 content-start gap-6 px-4 py-6 outline-none sm:px-6 sm:py-10";
/** The screen without the header, and on phones without the tab bar. */
const chatMain = "h-[calc(100dvh-4rem-1px)] animate-fade outline-none max-sm:h-[calc(100dvh-8rem-2px)]";

/** Header with the cart, and the current page. The chat page fills the rest of the screen. */
export function Shell() {
  const { profile } = useAuth();
  const { pathname } = useLocation();
  const isChat = pathname === "/genie";
  const isGoingBack = useNavigationType() === "POP";
  useEffect(() => {
    if (!isGoingBack) scrollTo(0, 0);
  }, [pathname, isGoingBack]);

  return (
    <>
      <a href="#content" className="absolute z-30 bg-surface px-4 py-3 not-focus:sr-only">
        Skip to content
      </a>
      <header className="sticky top-0 z-20 border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-1 px-4 sm:px-6">
          <Link to="/">
            <Brand />
          </Link>
          <MainNav />
          <span className="ms-auto" />
          {profile.data && (
            <Link
              to="/profile"
              className="flex min-w-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm text-muted hover:bg-sunken max-lg:hidden"
            >
              <MapPinIcon size={18} className="shrink-0" aria-hidden />
              <span className="max-w-56 truncate">{profile.data.address}</span>
            </Link>
          )}
          <CartPanel />
          <ProfileMenu />
        </div>
      </header>
      <div className="relative isolate">
        {!isChat && <Doodles className="left-1/2! h-96 mask-b-from-20% text-brand/12 max-sm:hidden" />}
        <main key={pathname} id="content" tabIndex={-1} className={isChat ? chatMain : pageMain}>
          <Outlet />
        </main>
      </div>
      {!isChat && (
        <footer className="border-t border-line text-sm text-muted">
          <div className="mx-auto flex max-w-7xl flex-wrap gap-x-8 gap-y-2 px-4 pt-6 pb-36 sm:px-6 sm:pb-10">
            <p>Twiggy is a demo. No real food is cooked or delivered.</p>
            <Link to="/credits" className="underline underline-offset-4 hover:text-ink">
              Photo credits
            </Link>
          </div>
        </footer>
      )}
      {!isChat && (
        <Link
          to="/genie"
          className={`${button.primary} fixed end-6 bottom-6 z-10 rounded-full! shadow-lg max-sm:hidden`}
        >
          <SparkleIcon weight="fill" aria-hidden /> Ask Genie
        </Link>
      )}
      <CartNotice raised={isChat} />
    </>
  );
}

/** A tab bar at the bottom of phones. On wide screens Profile is only in the profile menu. */
function MainNav() {
  return (
    <nav
      aria-label="Main"
      className="z-10 flex gap-1 max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:border-t max-sm:border-line max-sm:bg-surface sm:ms-6"
    >
      {PAGES.map(({ to, label, Icon }) => (
        <NavLink
          key={to}
          to={to}
          end={to === "/"}
          className="flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium text-muted last:sm:hidden hover:text-ink aria-[current=page]:bg-sunken aria-[current=page]:text-ink max-sm:h-16 max-sm:flex-1 max-sm:flex-col max-sm:justify-center max-sm:gap-1 max-sm:bg-transparent! max-sm:text-xs max-sm:aria-[current=page]:text-brand"
        >
          <Icon aria-hidden /> {label}
        </NavLink>
      ))}
    </nav>
  );
}

/** `raised` keeps it clear of the chat's message box. */
function CartNotice({ raised }: { raised: boolean }) {
  const { notice, dismissNotice } = useCart();
  return (
    <div
      role="status"
      className={`pointer-events-none fixed inset-x-4 bottom-36 z-20 grid justify-items-center ${raised ? "" : "sm:bottom-6"}`}
    >
      {notice && (
        <div className="pointer-events-auto flex animate-rise items-center gap-4 rounded-xl bg-ink py-2 ps-5 pe-2 text-sm text-ground shadow-lg">
          <span>{notice}</span>
          <button type="button" className="h-10 rounded-lg px-3 font-semibold underline" onClick={dismissNotice}>
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
