import { type FormEvent, useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { useCart } from "../cart";
import { LoadState } from "../components/LoadState";
import { ProfileFields } from "../components/ProfileFields";
import type { Profile, ProfileInput } from "../types";

export function ProfilePage() {
  const { profile } = useAuth();
  return (
    <>
      <h1>Your profile</h1>
      <LoadState of={profile} label="Loading your profile">
        {(data) => <ProfileForm initial={data} onSaved={profile.reload} />}
      </LoadState>
    </>
  );
}

function ProfileForm({ initial, onSaved }: { initial: Profile; onSaved: () => void }) {
  const { refresh } = useCart();
  const [value, setValue] = useState<ProfileInput>(initial);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string>();

  async function save(event: FormEvent) {
    event.preventDefault();
    setState("saving");
    setError(undefined);
    try {
      setValue(await api.saveProfile(value));
      setState("saved");
      onSaved();
      void refresh(); // the budget warning depends on the profile
    } catch (problem) {
      setError((problem as Error).message);
      setState("idle");
    }
  }

  return (
    <form onSubmit={save}>
      <ProfileFields
        value={value}
        onChange={(next) => {
          setValue(next);
          setState("idle");
        }}
      />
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
