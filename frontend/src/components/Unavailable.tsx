import { type Icon, MapPinLineIcon, MoonStarsIcon, ProhibitIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { useAuth } from "../auth";
import type { UnavailableCode } from "../types";
import { muted, panel } from "./ui";

const REASONS: Record<
  UnavailableCode,
  { Icon: Icon; title: (name: string) => string; text: (place: string) => string }
> = {
  out_of_range: {
    Icon: MapPinLineIcon,
    title: (name) => `${name} is too far away`,
    text: (place) => `It doesn't deliver to ${place}.`,
  },
  restaurant_closed: {
    Icon: MoonStarsIcon,
    title: (name) => `${name} is closed`,
    text: () => "It isn't taking orders right now.",
  },
  dish_blocked: {
    Icon: ProhibitIcon,
    title: (name) => `Not everything from ${name} suits you`,
    text: () => "These dishes don't fit the diet or allergies in your profile.",
  },
};

interface Props {
  code: UnavailableCode;
  restaurantName: string;
  children?: ReactNode;
}

/** Why a restaurant can't take this user's order. */
export function Unavailable({ code, restaurantName, children }: Props) {
  const { profile } = useAuth();
  const { Icon, title, text } = REASONS[code];
  return (
    <section className={`${panel} grid gap-5`}>
      <div className="flex items-center gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-danger-soft text-danger">
          <Icon size={24} aria-hidden />
        </span>
        <div className="grid gap-1">
          <h2>{title(restaurantName)}</h2>
          <p className={muted}>{text(profile.data?.address ?? "your address")}</p>
        </div>
      </div>
      {children}
    </section>
  );
}
