import {
  BowlFoodIcon,
  BowlSteamIcon,
  CarrotIcon,
  CoffeeIcon,
  CookieIcon,
  CookingPotIcon,
  FishIcon,
  ForkKnifeIcon,
  GrainsIcon,
  type Icon,
  IceCreamIcon,
  LeafIcon,
  OrangeSliceIcon,
  PepperIcon,
} from "@phosphor-icons/react";

/** Left and top in percent, size in pixels, tilt in degrees. */
const SPOTS: [Icon, left: number, top: number, size: number, tilt: number][] = [
  [BowlSteamIcon, 4, 16, 72, -12],
  [LeafIcon, 24, 6, 40, 20],
  [PepperIcon, 47, 12, 48, -18],
  [CookingPotIcon, 68, 5, 60, 10],
  [CarrotIcon, 88, 17, 56, 14],
  [CoffeeIcon, 3, 42, 44, 12],
  [OrangeSliceIcon, 90, 40, 64, -10],
  [ForkKnifeIcon, 5, 66, 56, -16],
  [GrainsIcon, 91, 63, 48, 18],
  [IceCreamIcon, 7, 87, 52, 14],
  [FishIcon, 30, 91, 56, -10],
  [CookieIcon, 55, 88, 40, 8],
  [BowlFoodIcon, 80, 85, 72, -8],
];

/** Faint food drawings that drift behind a page. The parent must be `relative isolate`. */
export function Doodles({ className }: { className: string }) {
  return (
    <div className={`pointer-events-none absolute inset-0 -z-10 overflow-hidden ${className}`} aria-hidden>
      {SPOTS.map(([Drawing, left, top, size, tilt], index) => (
        <span
          key={left + top}
          className={`absolute animate-drift ${top > 30 && top < 80 ? "max-sm:hidden" : ""}`} // clear of a phone's form
          style={{ left: `${left}%`, top: `${top}%`, animationDelay: `${index * -1.7}s` }}
        >
          <Drawing size={size} weight="light" style={{ rotate: `${tilt}deg` }} />
        </span>
      ))}
    </div>
  );
}
