import React, { useCallback, useEffect, useState } from "react";
import { ClipboardList, CreditCard, QrCode } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api.js";
import { formatDateTime, formatMoney } from "@/lib/utils";
import { STATUS_COLORS, STATUS_LABELS } from "@/lib/constants.js";
import { ORDERS_REFRESH_EVENT } from "@/components/layout/StudentLayout.jsx";
import OrderStatusStepper from "@/components/orders/OrderStatusStepper.jsx";
import PickupQrDialog from "@/components/orders/PickupQrDialog.jsx";
import { Badge } from "@/components/ui/badge.jsx";
import { Button } from "@/components/ui/button.jsx";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card.jsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.jsx";
import { EmptyState, ErrorState, LoadingRows } from "@/components/common/StateViews.jsx";
import { cn } from "@/lib/utils";

const PAYMENT_BADGE_STYLES = {
  PAID: "border-tone-green-border bg-tone-green-bg text-tone-green-fg",
  UNPAID: "border-tone-yellow-border bg-tone-yellow-bg text-tone-yellow-fg",
  REFUNDED: "border-slate-500 bg-slate-50 text-slate-600",
};

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [qrOrder, setQrOrder] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [busyOrderId, setBusyOrderId] = useState(null);

  const loadOrders = useCallback(async () => {
    setError("");
    try {
      const data = await apiRequest("/api/student/orders");
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || "Could not load your orders");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  // StudentLayout owns the SSE stream; it dispatches this on order-ready.
  useEffect(() => {
    const onRefresh = () => loadOrders();
    window.addEventListener(ORDERS_REFRESH_EVENT, onRefresh);
    return () => window.removeEventListener(ORDERS_REFRESH_EVENT, onRefresh);
  }, [loadOrders]);

  const refetchQuietly = () => loadOrders();

  const handlePay = async (order) => {
    setBusyOrderId(order.id);
    try {
      await apiRequest(`/api/student/orders/${order.id}/pay-simulated`, { method: "POST" });
      toast.success("Payment successful (simulated)");
      await refetchQuietly();
    } catch (err) {
      toast.error(err.message || "Payment failed");
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCancel = async () => {
    if (!cancelTarget) return;
    setBusyOrderId(cancelTarget.id);
    try {
      await apiRequest(`/api/student/orders/${cancelTarget.id}/cancel`, { method: "POST" });
      toast.success("Order cancelled");
      setCancelTarget(null);
      await refetchQuietly();
    } catch (err) {
      toast.error(err.message || "Could not cancel the order");
    } finally {
      setBusyOrderId(null);
    }
  };

  const cancellable = (order) => order.status === "PLACED" || order.status === "ACCEPTED";
  const showQr = (order) =>
    order.pickupToken && order.status !== "COLLECTED" && order.status !== "CANCELLED";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-[22px] font-semibold leading-7 tracking-tight">My Orders</h1>
        <p className="text-sm text-muted-foreground">Track your orders live — we'll notify you the moment yours is ready.</p>
      </div>

      {loading ? (
        <LoadingRows count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadOrders} />
      ) : orders.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="No orders yet"
          description="When you place an order from today's menu, it will show up here with live status tracking."
        />
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <Card key={order.id}>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base font-semibold">
                    <span
                      aria-hidden="true"
                      className="mr-2 inline-block size-2.5 rounded-full align-middle"
                      style={{ backgroundColor: STATUS_COLORS[order.status] || "#64748b" }}
                    />
                    Order #{order.id}
                    <span className="ml-2 text-sm font-normal text-muted-foreground">{formatDateTime(order.createdAt)}</span>
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    {order.status === "CANCELLED" && (
                      <Badge className="border-red-600 bg-red-50 text-red-700" variant="outline">Cancelled</Badge>
                    )}
                    <Badge variant="outline" className={cn(PAYMENT_BADGE_STYLES[order.paymentStatus])}>
                      {order.paymentStatus}
                    </Badge>
                    {order.paymentMethod && <Badge variant="secondary">{order.paymentMethod}</Badge>}
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {order.status !== "CANCELLED" && <OrderStatusStepper status={order.status} />}

                <div className="space-y-1 text-sm">
                  {(order.items || []).map((item, idx) => (
                    <div key={idx} className="flex justify-between">
                      <span>{item.itemName} × {item.quantity}</span>
                      <span className="tabular-nums text-muted-foreground">{formatMoney(Number(item.unitPrice) * item.quantity)}</span>
                    </div>
                  ))}
                  {order.notes && <p className="pt-1 text-muted-foreground">“{order.notes}”</p>}
                  <div className="flex justify-between border-t pt-2 font-semibold">
                    <span>Total</span>
                    <span className="tabular-nums">{formatMoney(order.totalPrice)}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {order.paymentStatus === "UNPAID" && order.status !== "CANCELLED" && order.status !== "COLLECTED" && (
                    <Button disabled={busyOrderId === order.id} onClick={() => handlePay(order)}>
                      <CreditCard className="mr-2 h-4 w-4" /> Pay Now (Simulated)
                    </Button>
                  )}
                  {cancellable(order) && (
                    <Button
                      variant="destructive"
                      disabled={busyOrderId === order.id}
                      onClick={() => setCancelTarget(order)}
                    >
                      Cancel order
                    </Button>
                  )}
                  {showQr(order) && (
                    <Button variant="outline" onClick={() => setQrOrder(order)}>
                      <QrCode className="mr-2 h-4 w-4" /> Show Pickup QR
                    </Button>
                  )}
                  {order.status === "READY" && (
                    <span className="w-full rounded-lg bg-tone-green-bg px-3 py-2 text-sm font-medium text-tone-green-fg sm:w-auto">
                      Ready — show your QR at the counter.{order.paymentStatus !== "PAID" && " Pay before pickup!"}
                    </span>
                  )}
                  {order.status === "COLLECTED" && (
                    <span className="self-center text-sm text-muted-foreground">Collected · {STATUS_LABELS.COLLECTED}</span>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <PickupQrDialog order={qrOrder} open={!!qrOrder} onOpenChange={(open) => !open && setQrOrder(null)} />

      <Dialog
        open={!!cancelTarget}
        onOpenChange={(open) => {
          if (!open && busyOrderId !== cancelTarget?.id) setCancelTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel order #{cancelTarget?.id}?</DialogTitle>
            <DialogDescription>
              This will cancel the order and return its items to today's stock
              {cancelTarget?.paymentStatus === "PAID" ? " and refund your payment" : ""}. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" disabled={busyOrderId === cancelTarget?.id} onClick={() => setCancelTarget(null)}>Keep order</Button>
            <Button variant="destructive" disabled={busyOrderId === cancelTarget?.id} onClick={handleCancel}>
              Yes, cancel order
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
