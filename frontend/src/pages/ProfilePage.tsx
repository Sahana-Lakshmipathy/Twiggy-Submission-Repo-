import { type FormEvent, useState } from "react";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import { LoadState } from "../components/LoadState";
import { AllergyFields, DeliveryFields, DietFields } from "../components/ProfileFields";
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
    <form className="panel" onSubmit={save}>
      <DietFields value={value} onChange={change} />
      <AllergyFields value={value} onChange={change} />
      <DeliveryFields value={value} onChange={change} />
      {error && (
        <p className="warning" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={state === "saving"}>
        {state === "saving" ? "Saving…" : "Save profile"}
      </button>
      <p role="status">{state === "saved" && "Saved. Search and your cart now use this."}</p>
    </form>
  );
}
