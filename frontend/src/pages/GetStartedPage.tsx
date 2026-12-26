import { type FormEvent, useState } from "react";
import { useAuth } from "../auth";
import { AllergyFields, DeliveryFields, DietFields, EMPTY_PROFILE } from "../components/ProfileFields";
import { alert, button, link, muted } from "../components/ui";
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
      <div className="grid gap-2">
        <h1>Let's get you started</h1>
        <p className="text-muted">Three quick questions, so we only show food you can eat.</p>
      </div>
      <div className="grid gap-2">
        <div className="grid grid-cols-3 gap-2" aria-hidden>
          {STEPS.map((_, index) => (
            <span
              key={index}
              className={`h-1 rounded-full transition-colors duration-500 ${index <= step ? "bg-brand" : "bg-line"}`}
            />
          ))}
        </div>
        <p className={muted} role="status">
          Step {step + 1} of {STEPS.length}
        </p>
      </div>
      <form className="grid gap-5" onSubmit={submit}>
        <div key={step} className="grid animate-rise gap-5">
          <Fields value={value} onChange={(changes) => setValue((now) => ({ ...now, ...changes }))} />
        </div>
        {error && (
          <p className={alert} role="alert">
            {error}
          </p>
        )}
        <div className="flex gap-3">
          {step > 0 && (
            <button type="button" className={button.secondary} onClick={() => setStep(step - 1)}>
              Back
            </button>
          )}
          <button type="submit" className={`${button.primary} flex-1`} disabled={busy}>
            {isLast ? (busy ? "Saving…" : "Start ordering") : "Next"}
          </button>
        </div>
      </form>
      <button type="button" className={`${link} justify-self-start text-sm`} onClick={logout}>
        Log out and finish later
      </button>
    </WelcomeLayout>
  );
}
