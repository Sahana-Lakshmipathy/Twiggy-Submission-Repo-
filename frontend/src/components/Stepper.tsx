import { Minus, Plus, Trash2 } from "lucide-react";
import { useCart } from "../cart";

const MAX_QUANTITY = 20;

export function Stepper({ dishId, name, quantity }: { dishId: string; name: string; quantity: number }) {
  const { setQuantity, isPending } = useCart();
  const pending = isPending(dishId);
  return (
    <span className="stepper" aria-busy={pending}>
      <button
        type="button"
        aria-label={quantity === 1 ? `Remove ${name}` : `One less ${name}`}
        disabled={pending}
        onClick={() => void setQuantity(dishId, quantity - 1)}
      >
        {quantity === 1 ? <Trash2 aria-hidden /> : <Minus aria-hidden />}
      </button>
      <output aria-label={`${name} quantity`}>{quantity}</output>
      <button
        type="button"
        aria-label={`One more ${name}`}
        disabled={pending || quantity >= MAX_QUANTITY}
        onClick={() => void setQuantity(dishId, quantity + 1)}
      >
        <Plus aria-hidden />
      </button>
    </span>
  );
}
