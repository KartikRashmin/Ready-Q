import React from "react";
import { Check } from "lucide-react";
import { ORDER_STATUSES, STATUS_LABELS } from "@/lib/constants.js";
import { cn } from "@/lib/utils";

// PLACED -> ACCEPTED -> PREPARING -> READY -> COLLECTED progress stepper.
export default function OrderStatusStepper({ status }) {
  const currentIndex = ORDER_STATUSES.indexOf(status);
  if (currentIndex === -1) return null;

  return (
    <ol className="flex items-center" aria-label={`Order status: ${STATUS_LABELS[status] || status}`}>
      {ORDER_STATUSES.map((step, index) => {
        const done = index < currentIndex;
        const active = index === currentIndex;
        return (
          <li key={step} className={cn("flex items-center", index < ORDER_STATUSES.length - 1 && "flex-1")}>
            <div className="flex flex-col items-center gap-1">
              <span
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full border text-[11px] font-bold",
                  done && "border-primary bg-primary text-primary-foreground",
                  active && "border-primary bg-primary text-primary-foreground ring-4 ring-primary/20",
                  !done && !active && "border-muted-foreground/30 text-muted-foreground"
                )}
              >
                {done ? <Check className="h-3.5 w-3.5" /> : index + 1}
              </span>
              <span
                className={cn(
                  "hidden whitespace-nowrap text-[10px] font-medium sm:block",
                  active ? "text-primary" : "text-muted-foreground"
                )}
              >
                {STATUS_LABELS[step]}
              </span>
            </div>
            {index < ORDER_STATUSES.length - 1 && (
              <span className={cn("mx-1 mb-4 hidden h-0.5 flex-1 sm:block", index < currentIndex ? "bg-primary" : "bg-muted-foreground/20")} />
            )}
          </li>
        );
      })}
    </ol>
  );
}
