import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BellRing, Check, ClipboardList, Inbox, IndianRupee, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api.js";
import { ALL_ORDER_STATUSES, STATUS_LABELS } from "@/lib/constants.js";
import { cn, formatDateTime, formatMoney } from "@/lib/utils";
import { PieChart } from "@/components/panelo-ui/blocks/charts/pie-chart";
import { Badge } from "@/components/ui/badge.jsx";
import { Button } from "@/components/ui/button.jsx";
import { Card, CardContent } from "@/components/ui/card.jsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.jsx";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table.jsx";
import { EmptyState, ErrorState, LoadingRows } from "@/components/common/StateViews.jsx";

const STATUS_STYLES = {
  PLACED: "border-sky-600 bg-sky-50 text-sky-700",
  ACCEPTED: "border-violet-600 bg-violet-50 text-violet-700",
  PREPARING: "border-amber-600 bg-amber-50 text-amber-700",
  READY: "border-green-600 bg-green-50 text-green-700",
  COLLECTED: "border-slate-500 bg-slate-50 text-slate-600",
  CANCELLED: "border-red-600 bg-red-50 text-red-700",
};

const STATUS_COLORS = {
  PLACED: "#0284c7",
  ACCEPTED: "#7c3aed",
  PREPARING: "#d97706",
  READY: "#16a34a",
  COLLECTED: "#64748b",
  CANCELLED: "#dc2626",
};

function StatCard({ label, value, sub, icon: Icon, toneClass }) {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
          <p className="text-[28px] font-semibold leading-8 tracking-tight tabular-nums">{value}</p>
          {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
        </div>
        <span aria-hidden="true" className={cn("grid size-9 shrink-0 place-items-center rounded-lg", toneClass)}>
          <Icon className="size-[18px]" />
        </span>
      </div>
    </Card>
  );
}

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

  const countsByStatus = summary?.countsByStatus || {};
  const pieData = useMemo(
    () =>
      ALL_ORDER_STATUSES.filter((s) => (countsByStatus[s] ?? 0) > 0).map((s) => ({
        status: s,
        label: STATUS_LABELS[s] || s,
        value: countsByStatus[s] ?? 0,
        color: STATUS_COLORS[s],
      })),
    [countsByStatus]
  );
  const totalToday = summary?.totalOrders ?? 0;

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
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold leading-7 tracking-tight">Dashboard &amp; Order Queue</h1>
          <p className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
            <span aria-hidden="true" className="relative flex size-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success-solid opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex size-2 rounded-full bg-success-solid" />
            </span>
            Auto-refreshes every 20 seconds
            {lastRefreshed && <span>· last updated {lastRefreshed.toLocaleTimeString()}</span>}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadAll}>
          <RefreshCw className="mr-2 h-4 w-4" /> Refresh
        </Button>
      </div>

      {loading ? (
        <LoadingRows count={4} />
      ) : error && orders.length === 0 ? (
        <ErrorState message={error} onRetry={loadAll} />
      ) : (
        <>
          {/* KPI stat cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Today's orders"
              value={summary?.totalOrders ?? 0}
              sub="Placed today"
              icon={ClipboardList}
              toneClass="bg-tone-blue-bg text-tone-blue-fg"
            />
            <StatCard
              label="Paid sales today"
              value={formatMoney(summary?.totalPaidSales)}
              sub="Confirmed payments"
              icon={IndianRupee}
              toneClass="bg-tone-green-bg text-tone-green-fg"
            />
            <StatCard
              label="Awaiting acceptance"
              value={countsByStatus.PLACED ?? 0}
              sub="Needs your confirmation"
              icon={Inbox}
              toneClass="bg-tone-orange-bg text-tone-orange-fg"
            />
            <StatCard
              label="Ready for pickup"
              value={countsByStatus.READY ?? 0}
              sub="Awaiting collection"
              icon={BellRing}
              toneClass="bg-tone-violet-bg text-tone-violet-fg"
            />
          </div>

          {error && (
            <p className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              Refresh failed: {error}
            </p>
          )}

          {/* Orders by status: Panelo rounded pie + breakdown */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            <Card className="min-w-0 p-5 lg:col-span-2">
              {pieData.length === 1 ? (
                <div>
                  <h2 className="text-base font-medium leading-6 tracking-tight">Orders by status today</h2>
                  <div className="mt-5 flex flex-col items-center gap-4">
                    <div className="relative" role="img" aria-label={`All ${pieData[0].value} orders today are ${pieData[0].label}`}>
                      <svg viewBox="0 0 200 200" className="size-[180px] -rotate-90">
                        <circle cx="100" cy="100" r="84" fill="none" stroke="var(--muted)" strokeWidth="26" />
                        <circle
                          cx="100"
                          cy="100"
                          r="84"
                          fill="none"
                          stroke={STATUS_COLORS[pieData[0].status]}
                          strokeWidth="26"
                          strokeLinecap="round"
                          strokeDasharray={2 * Math.PI * 84}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-2xl font-semibold tabular-nums">{pieData[0].value}</span>
                        <span className="text-xs text-muted-foreground">100%</span>
                      </div>
                    </div>
                    <p className="flex items-center gap-2.5 text-sm text-foreground/85">
                      <span
                        aria-hidden="true"
                        className="size-2.5 shrink-0 rounded-[3px]"
                        style={{ backgroundColor: STATUS_COLORS[pieData[0].status] }}
                      />
                      {pieData[0].label}
                    </p>
                  </div>
                </div>
              ) : pieData.length > 1 ? (
                <PieChart data={pieData} title="Orders by status today" />
              ) : (
                <div>
                  <h2 className="text-base font-medium leading-6 tracking-tight">Orders by status today</h2>
                  <p className="mt-4 text-sm text-muted-foreground">No orders yet today.</p>
                </div>
              )}
            </Card>

            <Card className="min-w-0 p-5 lg:col-span-3">
              <h2 className="text-base font-medium leading-6 tracking-tight">By status today</h2>
              <div className="mt-5 space-y-4">
                {ALL_ORDER_STATUSES.map((status) => {
                  const count = countsByStatus[status] ?? 0;
                  const share = totalToday > 0 ? Math.round((count / totalToday) * 100) : 0;
                  return (
                    <div key={status} className="space-y-1.5">
                      <div className="flex items-center gap-2.5 text-sm">
                        <span
                          aria-hidden="true"
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: STATUS_COLORS[status] }}
                        />
                        <span className="flex-1 text-foreground/85">{STATUS_LABELS[status]}</span>
                        <span className="tabular-nums font-semibold">{count}</span>
                        <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{share}%</span>
                      </div>
                      <div
                        role="img"
                        aria-label={`${STATUS_LABELS[status]}: ${count} orders, ${share}%`}
                        className="h-1.5 overflow-hidden rounded-full bg-muted"
                      >
                        <div
                          className="h-full rounded-full transition-[width] duration-500"
                          style={{ width: `${share}%`, backgroundColor: STATUS_COLORS[status] }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>

          {/* Status filter (segmented control) */}
          <div className="inline-flex max-w-full flex-wrap gap-1 rounded-full bg-muted p-1" role="group" aria-label="Filter orders by status">
            {["ALL", ...ALL_ORDER_STATUSES].map((status) => (
              <button
                key={status}
                type="button"
                aria-pressed={filter === status}
                onClick={() => setFilter(status)}
                className={cn(
                  "rounded-full px-3 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  filter === status
                    ? "bg-background font-medium text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {status === "ALL" ? "All" : STATUS_LABELS[status]}
              </button>
            ))}
          </div>

          {visibleOrders.length === 0 ? (
            <EmptyState title="No orders here" description="Nothing matches this filter right now. New orders appear automatically." />
          ) : (
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[150px]">Order</TableHead>
                    <TableHead>Items</TableHead>
                    <TableHead className="w-[130px]">Status</TableHead>
                    <TableHead className="w-[120px]">Payment</TableHead>
                    <TableHead className="w-[110px] text-right">Total</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleOrders.map((order) => {
                    const itemsText = (order.items || []).map((i) => `${i.itemName} ×${i.quantity}`).join(", ");
                    return (
                      <TableRow key={order.id}>
                        <TableCell>
                          <div className="font-semibold">#{order.id}</div>
                          <div className="text-xs text-muted-foreground">{formatDateTime(order.createdAt)}</div>
                          {order.pickupToken && (
                            <span className="mt-1 inline-block rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                              {order.pickupToken}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="max-w-[240px]">
                          <span className="block truncate text-foreground/85" title={itemsText}>
                            {itemsText}
                          </span>
                          {order.notes && <span className="mt-0.5 block text-xs text-muted-foreground">“{order.notes}”</span>}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={cn(STATUS_STYLES[order.status])}>
                            {STATUS_LABELS[order.status] || order.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={order.paymentStatus === "PAID" ? STATUS_STYLES.READY : STATUS_STYLES.PREPARING}
                          >
                            {order.paymentStatus}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-right font-semibold tabular-nums">
                          {formatMoney(order.totalPrice)}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col items-end gap-1.5">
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
                                Confirm payment
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </Card>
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
            <Button variant="outline" disabled={busyOrderId === cancelTarget?.id} onClick={() => setCancelTarget(null)}>Keep order</Button>
            <Button variant="destructive" disabled={busyOrderId === cancelTarget?.id} onClick={handleCancel}>Yes, cancel order</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
