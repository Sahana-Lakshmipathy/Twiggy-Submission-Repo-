import { MinusIcon, PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { useCart } from "../cart";

const MAX_QUANTITY = 20;
const control = "grid size-10 place-items-center rounded-lg text-brand enabled:hover:bg-brand-soft disabled:opacity-50";

export function Stepper({ dishId, name, quantity }: { dishId: string; name: string; quantity: number }) {
  const { setQuantity, isPending } = useCart();
  const pending = isPending(dishId);
  return (
    <span className="inline-flex items-center rounded-lg border border-brand/40" aria-busy={pending}>
      <button
        type="button"
        className={control}
        aria-label={quantity === 1 ? `Remove ${name}` : `One less ${name}`}
        disabled={pending}
        onClick={() => void setQuantity(dishId, quantity - 1)}
      >
        {quantity === 1 ? <TrashIcon size={16} aria-hidden /> : <MinusIcon size={16} aria-hidden />}
      </button>
      <output className="min-w-6 text-center text-sm font-semibold tabular-nums" aria-label={`${name} quantity`}>
        {quantity}
      </output>
      <button
        type="button"
        className={control}
        aria-label={`One more ${name}`}
        disabled={pending || quantity >= MAX_QUANTITY}
        onClick={() => void setQuantity(dishId, quantity + 1)}
      >
        <PlusIcon size={16} aria-hidden />
      </button>
    </span>
  );
}
