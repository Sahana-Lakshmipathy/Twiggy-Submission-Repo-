import { SparkleIcon, UserIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { modelName } from "../../format";
import type { ChatMessage } from "../../types";
import { DishCard } from "../DishCard";
import { OrderCard } from "./OrderCard";
import { PreviewCard } from "./PreviewCard";
import { ToolCalls } from "./ToolCalls";

/** One side's turn: a bubble with an icon, with what Genie looked up above it and what it found or ordered below. */
export function Message({ message, isLatest }: { message: ChatMessage; isLatest: boolean }) {
  const { role, content, dishes = [], preview, orders = [], tool_calls = [], model } = message;
  if (role === "user") return <UserBubble>{content}</UserBubble>;
  return (
    <>
      <ToolCalls calls={tool_calls} />
      <div className="grid gap-1">
        <GenieBubble>{content}</GenieBubble>
        {model && <p className="ms-13 text-xs text-muted">Answered by {modelName(model)}</p>}
      </div>
      {dishes.length > 0 && (
        <ul
          className="stagger grid grid-cols-1 gap-4 min-[30rem]:grid-cols-2 xl:grid-cols-3"
          aria-label="Genie's picks"
        >
          {dishes.map((dish) => (
            <DishCard key={dish.id} dish={dish} restaurantName={dish.restaurant_name} etaMinutes={dish.eta_minutes} />
          ))}
        </ul>
      )}
      {preview && <PreviewCard preview={preview} isLatest={isLatest} />}
      {orders.map((order) => (
        <OrderCard key={order.id} order={order} />
      ))}
    </>
  );
}

const row = "flex max-w-[90%] animate-rise items-start gap-3 sm:max-w-3/4";
const avatar = "grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand";
const bubble = "rounded-2xl px-4 py-2.5 wrap-anywhere whitespace-pre-wrap";

export function GenieBubble({ children }: { children: ReactNode }) {
  return (
    <div className={`${row} self-start`}>
      <span className={avatar}>
        <SparkleIcon weight="fill" aria-hidden />
      </span>
      <div className={`${bubble} rounded-ss-sm bg-sunken`}>{children}</div>
    </div>
  );
}

function UserBubble({ children }: { children: ReactNode }) {
  return (
    <div className={`${row} flex-row-reverse self-end`}>
      <span className={avatar}>
        <UserIcon weight="fill" aria-hidden />
      </span>
      <div className={`${bubble} rounded-se-sm bg-brand text-on-brand`}>{children}</div>
    </div>
  );
}
