import { CaretDownIcon } from "@phosphor-icons/react";
import { api } from "../../api";
import { modelName } from "../../format";
import { useGenie } from "../../genie";
import { useLoad } from "../../useLoad";

/** Chooses which AI model answers next. Left on Automatic, a busy model hands over to another. */
export function ModelPicker() {
  const { model, setModel } = useGenie();
  const { data: models = [] } = useLoad("models", api.chatModels);
  if (models.length < 2) return null;
  return (
    <div className="relative flex h-11 items-center rounded-lg text-sm text-muted hover:bg-sunken hover:text-ink">
      <select
        aria-label="Model"
        value={model}
        className="h-full field-sizing-content cursor-pointer appearance-none rounded-lg bg-transparent ps-3 pe-8 font-medium"
        onChange={(event) => setModel(event.target.value)}
      >
        {["", ...models].map((name) => (
          <option key={name} value={name} className="bg-surface text-ink">
            {name ? modelName(name) : "Automatic"}
          </option>
        ))}
      </select>
      <CaretDownIcon size={14} className="pointer-events-none absolute end-3" aria-hidden />
    </div>
  );
}
