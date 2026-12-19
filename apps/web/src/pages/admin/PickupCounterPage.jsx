import React, { useRef, useState } from "react";
import { BadgeCheck, QrCode, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api.js";
import { Button } from "@/components/ui/button.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card.jsx";
import { Input } from "@/components/ui/input.jsx";
import { cn } from "@/lib/utils";

export default function PickupCounterPage() {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null); // {type: 'success'|'error', title, message, orderId}
  const [recent, setRecent] = useState([]);
  const inputRef = useRef(null);

  const handleVerify = async (event) => {
    event.preventDefault();
    const normalized = code.trim().toUpperCase();
    if (!normalized) return;
    setBusy(true);
    setResult(null);
    try {
      const data = await apiRequest("/api/admin/pickup/verify", {
        method: "POST",
        body: { token: normalized },
      });
      setResult({
        type: "success",
        title: "Order collected",
        message: `Order #${data.orderId} handed over (${data.paymentStatus}).`,
        orderId: data.orderId,
        token: data.token,
      });
      setRecent((prev) => [
        { orderId: data.orderId, token: data.token, at: new Date().toLocaleTimeString() },
        ...prev,
      ].slice(0, 8));
      setCode("");
      toast.success(`Order #${data.orderId} collected`);
    } catch (err) {
      const title = err.status === 404 ? "Invalid pickup code" : "Cannot hand over this order";
      setResult({ type: "error", title, message: err.message || "Verification failed" });
      toast.error(err.message || "Verification failed");
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Pickup Counter</h1>
        <p className="text-sm text-muted-foreground">Scan the student's QR or type the code to verify and hand over the order.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-primary" /> Verify pickup code
          </CardTitle>
          <CardDescription>Only READY + PAID orders can be collected. A code works exactly once.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleVerify} className="flex gap-2">
            <Input
              ref={inputRef}
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="RQ-XXXXXX"
              className="flex-1 font-mono text-lg tracking-widest uppercase"
              autoFocus
              aria-label="Pickup code"
            />
            <Button type="submit" disabled={busy || !code.trim()}>
              {busy ? "Verifying…" : "Verify & Collect"}
            </Button>
          </form>

          {result && (
            <div
              className={cn(
                "flex items-start gap-3 rounded-lg border p-4",
                result.type === "success"
                  ? "border-green-600/40 bg-green-50 text-green-900"
                  : "border-destructive/40 bg-destructive/5 text-destructive"
              )}
              role="status"
            >
              {result.type === "success" ? (
                <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
              ) : (
                <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" />
              )}
              <div>
                <p className="font-semibold">{result.title}</p>
                <p className="text-sm">{result.message}</p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {recent.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Recently collected (this session)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-sm">
            {recent.map((entry, idx) => (
              <div key={`${entry.orderId}-${idx}`} className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2">
                <span className="font-mono">{entry.token}</span>
                <span className="text-muted-foreground">
                  Order #{entry.orderId} · {entry.at}
                </span>
              </div>
            ))}
            <p className="pt-1 text-xs text-muted-foreground">Payment is confirmed per-order on the Dashboard queue.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
