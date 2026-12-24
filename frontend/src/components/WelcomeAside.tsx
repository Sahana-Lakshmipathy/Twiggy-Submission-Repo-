import { ClockIcon, ShieldCheckIcon, StorefrontIcon } from "@phosphor-icons/react";
import curry from "../assets/welcome/curry.webp";
import rice from "../assets/welcome/rice.webp";
import { Waves } from "./Waves";

const FEATURES = [
  { Icon: ShieldCheckIcon, title: "Allergen-aware ordering", text: "Your allergens never reach your cart" },
  { Icon: ClockIcon, title: "Real-time ETA", text: "See when your food arrives" },
  { Icon: StorefrontIcon, title: "Multiple restaurants", text: "Build one meal from several kitchens" },
];

/** What Twiggy does, beside two bowls that roll in from the edge. Phones skip it, photos included. */
export function WelcomeAside() {
  return (
    <aside className="relative isolate grid content-center overflow-hidden bg-forest bg-radial-[at_70%_40%] from-[#1b5a38] to-[#0a2918] p-12 text-white max-lg:hidden xl:p-16">
      <Waves className="text-white/5" />
      <Bowl src={rice} className="-top-[6%] -right-[12%] w-[42%] [animation-delay:150ms]" />
      <Bowl src={curry} className="top-[30%] -right-[24%] w-[68%]" steaming />
      <div className="stagger grid w-1/2 gap-6">
        <p className="text-4xl leading-tight font-bold tracking-tight xl:text-[2.75rem]">
          Food you love, <br />
          <Faster />
        </p>
        <p className="text-lg text-balance text-white/85">Order from 120 restaurants across six cities.</p>
        <ul className="stagger mt-2 grid gap-5">
          {FEATURES.map(({ Icon, title, text }) => (
            <li key={title} className="flex items-center gap-4">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white/10 text-lime">
                <Icon size={24} aria-hidden />
              </span>
              <span className="grid text-sm">
                <span className="font-semibold">{title}</span>
                <span className="text-white/75">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}

/** The word with a brush stroke that draws itself underneath. */
function Faster() {
  return (
    <span className="relative inline-block pb-3 text-lime italic">
      faster.
      <svg viewBox="0 0 120 10" className="absolute inset-x-0 bottom-0 w-full" fill="none" aria-hidden>
        <path
          d="M2 7C32 2 78 1 118 4"
          pathLength="1"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="1"
          className="animate-draw"
        />
      </svg>
    </span>
  );
}

/** Rolls in once, then sways. The bowls are decoration, so screen readers skip them. */
function Bowl({ src, className, steaming = false }: { src: string; className: string; steaming?: boolean }) {
  return (
    <div className={`absolute -z-10 animate-roll-in ${className}`} aria-hidden>
      <img src={src} alt="" loading="lazy" className="w-full animate-sway rounded-full shadow-2xl shadow-black/60" />
      {steaming && (
        <svg viewBox="0 0 90 60" className="absolute top-[8%] left-[18%] w-2/5 text-white blur-sm" fill="none">
          {[15, 45, 75].map((x, index) => (
            <path
              key={x}
              d={`M${x} 55c-12-14 12-24 0-46`}
              stroke="currentColor"
              strokeWidth="5"
              strokeLinecap="round"
              className="animate-steam"
              style={{ animationDuration: "4s", animationDelay: `${index * -1.3}s` }}
            />
          ))}
        </svg>
      )}
    </div>
  );
}
