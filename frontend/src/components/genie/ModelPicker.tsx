import { api } from "../../api";
import { modelName } from "../../format";
import { useGenie } from "../../genie";
import { useLoad } from "../../useLoad";
import { Filter } from "../browse/Filter";

/** Chooses which AI model answers next. Left on automatic, a busy model hands over to another. */
export function ModelPicker() {
  const { model, setModel } = useGenie();
  const { data: models = [] } = useLoad("models", api.chatModels);
  if (models.length < 2) return null;
  return (
    <Filter label="Model" any="Automatic" value={model} onChange={setModel}>
      {models.map((name) => [name, modelName(name)])}
    </Filter>
  );
}
