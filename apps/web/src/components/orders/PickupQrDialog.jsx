import React from "react";
import { QRCodeSVG } from "qrcode.react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button.jsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.jsx";

export default function PickupQrDialog({ order, open, onOpenChange }) {
  if (!order) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(order.pickupToken);
      toast.success("Pickup code copied");
    } catch {
      toast.error("Could not copy the code");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm text-center">
        <DialogHeader className="items-center text-center">
          <DialogTitle>Show this at the counter</DialogTitle>
          <DialogDescription>
            Order #{order.id} · Show the QR code or read out the code below.
          </DialogDescription>
        </DialogHeader>

        <div className="flex justify-center py-2">
          <div className="rounded-2xl border bg-white p-4 shadow-sm ring-1 ring-border">
            <QRCodeSVG value={order.pickupToken} size={192} includeMargin={false} />
          </div>
        </div>

        <div className="flex items-center justify-center">
          <span className="inline-flex items-center gap-1 rounded-full bg-muted py-1 pl-4 pr-1">
            <span className="font-mono text-xl font-bold tracking-widest tabular-nums sm:text-2xl">{order.pickupToken}</span>
            <Button variant="ghost" size="icon" className="rounded-full" onClick={handleCopy} aria-label="Copy pickup code">
              <Copy className="h-4 w-4" />
            </Button>
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
