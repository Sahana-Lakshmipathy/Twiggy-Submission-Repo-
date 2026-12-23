import { type FormEvent, useState } from "react";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import { LoadState } from "../components/LoadState";
import { AllergyFields, DeliveryFields, DietFields } from "../components/ProfileFields";
import { alert, button, panel } from "../components/ui";
import type { Profile, ProfileInput } from "../types";

export function ProfilePage() {
  const { profile } = useAuth();
  return (
    <>
      <h1>Your profile</h1>
      <LoadState of={profile} label="Loading your profile">
        {(data) => <ProfileForm initial={data} />}
      </LoadState>
    </>
  );
}

function ProfileForm({ initial }: { initial: Profile }) {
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

  function change(next: ProfileInput) {
    setValue(next);
    setState("idle");
  }

  return (
    <form className={`${panel} grid max-w-2xl gap-8`} onSubmit={save}>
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
