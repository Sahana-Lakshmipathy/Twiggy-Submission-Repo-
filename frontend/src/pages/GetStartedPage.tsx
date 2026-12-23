import { type FormEvent, useState } from "react";
import { useAuth } from "../auth";
import { AllergyFields, DeliveryFields, DietFields, EMPTY_PROFILE } from "../components/ProfileFields";
import { WelcomeLayout } from "../components/WelcomeLayout";

const STEPS = [DietFields, AllergyFields, DeliveryFields];

/** Shown once after signing up, because nothing can be searched or ordered before diet and allergies are known. */
export function GetStartedPage() {
  const { saveProfile, logout } = useAuth();
  const [value, setValue] = useState(EMPTY_PROFILE);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const Fields = STEPS[step]!;
  const isLast = step === STEPS.length - 1;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!isLast) return setStep(step + 1);
    setBusy(true);
    setError(undefined);
    try {
      await saveProfile(value);
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  }

  return (
    <WelcomeLayout>
      <h1>Let's get you started</h1>
      <p className="lede">Three quick questions, so we only show food you can eat.</p>
      <div className="steps">
        <progress value={step + 1} max={STEPS.length} aria-hidden />
        <p className="muted" role="status">
          Step {step + 1} of {STEPS.length}
        </p>
      </div>
      <form onSubmit={submit}>
        <Fields value={value} onChange={setValue} />
        {error && (
          <p className="warning" role="alert">
            {error}
          </p>
        )}
        <div className="buttons">
          {step > 0 && (
            <button type="button" className="quiet" onClick={() => setStep(step - 1)}>
              Back
            </button>
          )}
          <button type="submit" disabled={busy}>
            {isLast ? (busy ? "Saving…" : "Start ordering") : "Next"}
          </button>
        </div>
      </form>
      <button type="button" className="link" onClick={logout}>
        Log out and finish later
      </button>
    </WelcomeLayout>
  );
}
