import { ClockIcon, ShieldCheckIcon, StorefrontIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { dishPhoto } from "../food";
import { Brand } from "./Brand";
import { FoodPhoto } from "./FoodPhoto";
import { ThemeToggle } from "./ThemeToggle";

const DISHES = ["Masala Dosa", "Butter Chicken", "Pani Puri"];
const PROMISES = [
  { Icon: ShieldCheckIcon, text: "Dishes with your allergens never reach your cart" },
  { Icon: ClockIcon, text: "See when food arrives before you order it" },
  { Icon: StorefrontIcon, text: "Order from several restaurants at once" },
];

/** The frame around logging in, signing up and getting started: the form, with what Twiggy does beside it. */
export function WelcomeLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <main className="flex flex-col px-5 py-5 sm:px-10">
        <header className="flex items-center justify-between">
          <Brand />
          <ThemeToggle />
        </header>
        <div className="m-auto grid w-full max-w-sm gap-6 py-10">{children}</div>
      </main>
      <aside className="grid content-center gap-10 bg-forest p-12 text-white max-lg:hidden xl:p-20">
        <p className="max-w-lg text-4xl leading-tight font-semibold tracking-tight text-balance">
          Food you can eat, from 120 restaurants in six cities.
        </p>
        <ul className="grid gap-4">
          {PROMISES.map(({ Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-white/90">
              <Icon size={24} className="shrink-0" aria-hidden /> {text}
            </li>
          ))}
        </ul>
        <div className="grid max-w-xl grid-cols-3 gap-4">
          {DISHES.map((dish) => (
            <FoodPhoto key={dish} src={dishPhoto(dish)} className="aspect-square rounded-xl" eager />
          ))}
        </div>
      </aside>
    </div>
  );
}
