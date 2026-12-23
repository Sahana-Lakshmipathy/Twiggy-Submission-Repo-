import type { ReactNode } from "react";
import { Brand } from "./Brand";
import { FoodPhoto } from "./FoodPhoto";
import { ThemeToggle } from "./ThemeToggle";
import { dishPhoto } from "../food";

const DISHES = ["Masala Dosa", "Pani Puri", "Veg Dum Biryani", "Gulab Jamun", "Chole Bhature", "Quinoa Salad"];

/** The frame around logging in, signing up and getting started: the form, with food beside it. */
export function WelcomeLayout({ children }: { children: ReactNode }) {
  return (
    <div className="welcome">
      <main>
        <header>
          <p className="brand">
            <Brand />
          </p>
          <ThemeToggle />
        </header>
        {children}
      </main>
      <div className="mosaic" aria-hidden>
        {DISHES.map((dish) => (
          <FoodPhoto key={dish} src={dishPhoto(dish)} eager />
        ))}
      </div>
    </div>
  );
}
