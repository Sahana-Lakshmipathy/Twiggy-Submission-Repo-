import { type FormEvent, useState } from "react";
import { useAuth } from "../../auth";
import { useCart } from "../../cart";
import type { Profile, ProfileInput } from "../../types";
import { AllergyFields, DeliveryFields, DietFields } from "../ProfileFields";
import { alert, button, panel } from "../ui";
import { Username } from "./Username";

export function ProfileForm({ initial }: { initial: Profile }) {
  const { saveProfile } = useAuth();
  const { refresh } = useCart();
  const [value, setValue] = useState<ProfileInput>(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string>();

  async function save(event: FormEvent) {
    event.preventDefault();
    setState("saving");
    setError(undefined);
    try {
      setValue(await saveProfile(value));
      setState("saved");
      void refresh(); // the budget warning depends on the profile
    } catch (problem) {
      setError((problem as Error).message);
      setState("idle");
    }
  }

  function change(changes: Partial<ProfileInput>) {
    setValue((now) => ({ ...now, ...changes }));
    setState("idle");
  }

  return (
    <form className={`${panel} grid max-w-2xl gap-8`} onSubmit={save}>
      <Username name={initial.username} />
      <DietFields value={value} onChange={change} />
      <AllergyFields value={value} onChange={change} />
      <div className="grid gap-5">
        <DeliveryFields value={value} onChange={change} />
      </div>
      {error && (
        <p className={alert} role="alert">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className={button.primary} disabled={state === "saving"}>
          {state === "saving" ? "Saving…" : "Save profile"}
        </button>
        <p className="text-sm" role="status">
          {state === "saved" && "Saved. Search and your cart now use this."}
        </p>
      </div>
    </form>
  );
}
