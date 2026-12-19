import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useCart } from "@/context/CartContext.jsx";
import { apiRequest } from "@/lib/api.js";
import { formatMoney } from "@/lib/utils";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS } from "@/lib/constants.js";
import { Badge } from "@/components/ui/badge.jsx";
import { Button } from "@/components/ui/button.jsx";
import { Input } from "@/components/ui/input.jsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select.jsx";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet.jsx";
import { EmptyState } from "@/components/common/StateViews.jsx";

export default function CartSheet({ open, onOpenChange }) {
  const { items, totalAmount, itemCount, updateQuantity, removeItem, clearCart, refreshCart } = useCart();
  const hasUnavailableToday = items.some((item) => !item.availableToday);
  const [paymentMethod, setPaymentMethod] = useState("UPI");
  const [notes, setNotes] = useState("");
  const [placing, setPlacing] = useState(false);
  const navigate = useNavigate();

  const handleCheckout = async () => {
    setPlacing(true);
    try {
      await apiRequest("/api/student/orders/place", {
        method: "POST",
        body: { paymentMethod, notes: notes.trim() || undefined },
      });
    } catch (error) {
      toast.error(error.message || "Could not place the order");
      setPlacing(false);
      return;
    }
    // Placement succeeded and is authoritative. Refreshing/clearing the local cart view
    // afterwards must never turn that success into a reported failure (M5):
    // a failed clear just falls back to refetching the (already consumed) server cart.
    try {
      await clearCart();
    } catch {
      try {
        await refreshCart();
      } catch {
        // Cart context will resync on next load; the order itself is placed.
      }
    }
    setPlacing(false);
    toast.success("Order placed! Pay when prompted, then collect with your pickup code.");
    onOpenChange(false);
    setNotes("");
    navigate("/orders");
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex flex-col">
        <SheetHeader>
          <SheetTitle>Your Cart</SheetTitle>
          <SheetDescription>
            {itemCount > 0 ? `${itemCount} item${itemCount === 1 ? "" : "s"} · prices from today's menu` : "Items you add from today's menu appear here."}
          </SheetDescription>
        </SheetHeader>

        {items.length === 0 ? (
          <EmptyState
            icon={ShoppingCart}
            title="Your cart is empty"
            description="Add items from today's menu to get started."
          />
        ) : (
          <>
            <div className="flex-1 space-y-4 overflow-y-auto py-4">
              {items.map((item) => (
                <div key={item.menuItemId} className="flex items-center gap-3 rounded-xl border bg-card p-3 shadow-[0_1px_2px_rgb(0_0_0/0.03)] ring-1 ring-border">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatMoney(item.unitPrice)} each
                      {!item.availableToday && (
                        <Badge variant="destructive" className="ml-2">Not available today</Badge>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 rounded-full border bg-muted p-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-full"
                      aria-label={`Decrease quantity of ${item.name}`}
                      onClick={() =>
                        (item.quantity === 1
                          ? removeItem(item.menuItemId)
                          : updateQuantity(item.menuItemId, item.quantity - 1)
                        ).catch((e) => toast.error(e.message))
                      }
                    >
                      {item.quantity === 1 ? <Trash2 className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                    </Button>
                    <span className="w-6 text-center text-sm font-semibold tabular-nums">{item.quantity}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-full"
                      aria-label={`Increase quantity of ${item.name}`}
                      disabled={item.quantity >= item.stockQuantity}
                      onClick={() => updateQuantity(item.menuItemId, item.quantity + 1).catch((e) => toast.error(e.message))}
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                  <span className="w-16 text-right text-sm font-semibold tabular-nums">{formatMoney(item.lineTotal)}</span>
                </div>
              ))}
            </div>

            <div className="space-y-3 border-t pt-4">
              <div className="space-y-1.5">
                <label htmlFor="cart-payment-method" className="text-sm font-medium">Payment method</label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger id="cart-payment-method">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((method) => (
                      <SelectItem key={method} value={method}>
                        {PAYMENT_METHOD_LABELS[method]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="cart-notes" className="text-sm font-medium">Notes (optional)</label>
                <Input
                  id="cart-notes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. less spicy"
                  maxLength={255}
                />
              </div>
              <div className="flex items-center justify-between text-base font-semibold">
                <span>Total</span>
                <span className="tabular-nums">{formatMoney(totalAmount)}</span>
              </div>
            </div>

            <SheetFooter className="flex-col items-stretch gap-2">
              {hasUnavailableToday && (
                <p className="text-center text-sm text-destructive">
                  Some items are not available today — remove them to check out.
                </p>
              )}
              <Button className="w-full" disabled={placing || hasUnavailableToday} onClick={handleCheckout}>
                {placing ? "Placing order…" : <>Place order <ArrowRight className="ml-2 h-4 w-4" /></>}
              </Button>
            </SheetFooter>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
