import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ClipboardList, IndianRupee, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api.js";
import { ALL_ORDER_STATUSES, STATUS_LABELS } from "@/lib/constants.js";
import { formatDateTime, formatMoney } from "@/lib/utils";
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

const STATUS_STYLES = {
  PLACED: "border-sky-600 bg-sky-50 text-sky-700",
  ACCEPTED: "border-violet-600 bg-violet-50 text-violet-700",
  PREPARING: "border-amber-600 bg-amber-50 text-amber-700",
  READY: "border-green-600 bg-green-50 text-green-700",
  COLLECTED: "border-slate-500 bg-slate-50 text-slate-600",
  CANCELLED: "border-red-600 bg-red-50 text-red-700",
};

export default function AdminDashboardPage() {
  const [orders, setOrders] = useState([]);
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [busyOrderId, setBusyOrderId] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  const initialLoad = useRef(true);

  const loadAll = useCallback(async () => {
    try {
      const [queue, today] = await Promise.all([
        apiRequest("/api/admin/orders/queue"),
        apiRequest("/api/admin/summary/today"),
      ]);
      setOrders(Array.isArray(queue) ? queue : []);
      setSummary(today);
      setError("");
      setLastRefreshed(new Date());
    } catch (err) {
      setError(err.message || "Could not load today's orders");
    } finally {
      if (initialLoad.current) {
        initialLoad.current = false;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Live queue: poll every 20s while this page is mounted.
  useEffect(() => {
    const interval = setInterval(() => {
      loadAll();
    }, 20_000);
    return () => clearInterval(interval);
  }, [loadAll]);

  const visibleOrders = useMemo(
    () => (filter === "ALL" ? orders : orders.filter((o) => o.status === filter)),
    [orders, filter]
  );

  const runAction = async (order, actionLabel, request) => {
    setBusyOrderId(order.id);
    try {
      await request();
      toast.success(actionLabel);
      await loadAll();
    } catch (err) {
      toast.error(err.message || `${actionLabel} failed`);
    } finally {
      setBusyOrderId(null);
    }
  };

  const patchStatus = (order, status, label) =>
    runAction(order, label, () =>
      apiRequest(`/api/admin/orders/${order.id}/status`, { method: "PATCH", query: { status } })
    );

  const handleCancel = async () => {
    if (!cancelTarget) return;
    await runAction(cancelTarget, "Order cancelled and stock restored", () =>
      apiRequest(`/api/admin/orders/${cancelTarget.id}/cancel`, { method: "POST" })
    );
    setCancelTarget(null);
  };

  const handleConfirmPayment = (order) =>
    runAction(order, "Counter payment confirmed", () =>
      apiRequest(`/api/admin/orders/${order.id}/confirm-payment`, { method: "POST" })
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold">Dashboard & Order Queue</h1>
          <p className="text-sm text-muted-foreground">
            Auto-refreshes every 20 seconds
            {lastRefreshed && ` · last updated ${lastRefreshed.toLocaleTimeString()}`}
          </p>
        </div>
        <Button variant="outline" onClick={loadAll}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : error && orders.length === 0 ? (
        <ErrorState message={error} onRetry={loadAll} />
      ) : (
        <>
          {/* KPI cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <ClipboardList className="h-4 w-4" /> Today's orders
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold">{summary?.totalOrders ?? 0}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                  <IndianRupee className="h-4 w-4" /> Paid sales today
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold">{formatMoney(summary?.totalPaidSales)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">By status today</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {ALL_ORDER_STATUSES.map((status) => (
                  <Badge key={status} variant="outline" className={cn(STATUS_STYLES[status])}>
                    {STATUS_LABELS[status]}: {summary?.countsByStatus?.[status] ?? 0}
                  </Badge>
                ))}
              </CardContent>
            </Card>
          </div>

          {error && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              Refresh failed: {error}
            </p>
          )}

          {/* Status filter */}
          <div className="flex flex-wrap gap-2">
            {["ALL", ...ALL_ORDER_STATUSES].map((status) => (
              <button
                key={status}
                onClick={() => setFilter(status)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                  filter === status
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground"
                )}
              >
                {status === "ALL" ? "All" : STATUS_LABELS[status]}
              </button>
            ))}
          </div>

          {visibleOrders.length === 0 ? (
            <EmptyState title="No orders here" description="Nothing matches this filter right now. New orders appear automatically." />
          ) : (
            <div className="space-y-3">
              {visibleOrders.map((order) => (
                <Card key={order.id}>
                  <CardContent className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">Order #{order.id}</span>
                        <Badge variant="outline" className={cn(STATUS_STYLES[order.status])}>
                          {STATUS_LABELS[order.status] || order.status}
                        </Badge>
                        <Badge variant="outline" className={order.paymentStatus === "PAID" ? STATUS_STYLES.READY : STATUS_STYLES.PREPARING}>
                          {order.paymentStatus}
                        </Badge>
                        {order.pickupToken && <span className="font-mono text-xs text-muted-foreground">{order.pickupToken}</span>}
                        <span className="text-xs text-muted-foreground">{formatDateTime(order.createdAt)}</span>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {(order.items || []).map((i) => `${i.itemName} ×${i.quantity}`).join(", ")}
                        {order.notes ? ` · “${order.notes}”` : ""}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="font-bold">{formatMoney(order.totalPrice)}</span>
                      <div className="flex flex-wrap gap-1.5">
                        {order.status === "PLACED" && (
                          <Button size="sm" disabled={busyOrderId === order.id} onClick={() => patchStatus(order, "ACCEPTED", "Order accepted")}>
                            <Check className="mr-1 h-3.5 w-3.5" /> Accept
                          </Button>
                        )}
                        {order.status === "ACCEPTED" && (
                          <Button size="sm" disabled={busyOrderId === order.id} onClick={() => patchStatus(order, "PREPARING", "Order marked preparing")}>
                            Prepare
                          </Button>
                        )}
                        {order.status === "PREPARING" && (
                          <Button size="sm" disabled={busyOrderId === order.id} onClick={() => patchStatus(order, "READY", "Order marked ready — student notified")}>
                            Ready
                          </Button>
                        )}
                        {(order.status === "PLACED" || order.status === "ACCEPTED") && (
                          <Button size="sm" variant="destructive" disabled={busyOrderId === order.id} onClick={() => setCancelTarget(order)}>
                            <X className="mr-1 h-3.5 w-3.5" /> Cancel
                          </Button>
                        )}
                        {order.paymentStatus === "UNPAID" && order.status !== "CANCELLED" && order.status !== "COLLECTED" && (
                          <Button size="sm" variant="outline" disabled={busyOrderId === order.id} onClick={() => handleConfirmPayment(order)}>
                            Confirm counter payment
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      <Dialog open={!!cancelTarget} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel order #{cancelTarget?.id}?</DialogTitle>
            <DialogDescription>
              Stock will be restored{cancelTarget?.paymentStatus === "PAID" ? " and the payment marked refunded" : ""}. This cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelTarget(null)}>Keep order</Button>
            <Button variant="destructive" onClick={handleCancel}>Yes, cancel order</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
