import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ClipboardList, LogOut, ShoppingCart, UtensilsCrossed } from "lucide-react";
import BrandLogo from "@/components/BrandLogo.jsx";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext.jsx";
import { useCart } from "@/context/CartContext.jsx";
import { subscribeOrderEvents } from "@/lib/orderStream.js";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button.jsx";
import CartSheet from "@/components/cart/CartSheet.jsx";

// Student chrome. The SSE order-ready stream lives HERE (not just on /orders)
// so the toast fires on /menu too; `ordersRefreshSignal` lets OrdersPage
// refetch when it is mounted (see OrdersPage dispatch listener).
export const ORDERS_REFRESH_EVENT = "orders:refresh";

export default function StudentLayout() {
  const { user, logout } = useAuth();
  const { itemCount } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const [cartOpen, setCartOpen] = useState(false);
  const subscribedForToken = useRef(null);

  useEffect(() => {
    if (!user?.token || subscribedForToken.current === user.token) return;
    subscribedForToken.current = user.token;
    const unsubscribe = subscribeOrderEvents((eventName, data) => {
      if (eventName === "order-ready") {
        toast.success("Your order is ready!", { description: data || undefined });
        window.dispatchEvent(new CustomEvent(ORDERS_REFRESH_EVENT));
      }
    });
    return () => {
      subscribedForToken.current = null;
      unsubscribe();
    };
  }, [user?.token]);

  const openCart = useCallback(() => setCartOpen(true), []);

  // Panelo-style segmented pill nav (matches the admin dashboard).
  const navLinkClass = ({ isActive }) =>
    cn(
      "hidden rounded-full px-4 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:inline-block",
      isActive
        ? "bg-background font-medium text-foreground shadow-sm"
        : "text-muted-foreground hover:text-foreground"
    );

  const nameParts = (user?.name || "").split(/\s+/).filter(Boolean);
  const initials =
    nameParts
      .slice(0, 2)
      .map((part) => part[0].toUpperCase())
      .join("") || "?";

  return (
    <div className="min-h-screen bg-muted text-foreground">
      <header className="sticky top-0 z-40 border-b bg-card">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/menu" aria-label="ReadyQ Canteen home">
            <BrandLogo suffix="Canteen" />
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <nav aria-label="Student" className="hidden gap-1 rounded-full bg-muted p-1 md:inline-flex">
              <NavLink to="/menu" className={navLinkClass}>
                Menu
              </NavLink>
              <NavLink to="/orders" className={navLinkClass}>
                My Orders
              </NavLink>
            </nav>
            <Button
              variant="ghost"
              size="icon"
              onClick={openCart}
              className="relative rounded-full"
              aria-label="Open cart"
            >
              <ShoppingCart className="h-5 w-5" />
              {itemCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold tabular-nums text-primary-foreground">
                  {itemCount}
                </span>
              )}
            </Button>
            <div className="hidden items-center gap-2 rounded-full bg-muted py-1 pl-1 pr-3 sm:flex">
              <span
                aria-hidden="true"
                className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground"
              >
                {initials}
              </span>
              <span className="max-w-[10rem] truncate text-sm font-medium" title={user?.name}>
                {user?.name}
              </span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full"
              aria-label="Log out"
              title="Log out"
              onClick={() => {
                logout();
                navigate("/login", { replace: true });
              }}
            >
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
        {/* Mobile tab row */}
        <div className="flex border-t md:hidden">
          <NavLink
            to="/menu"
            className={({ isActive }) =>
              cn(
                "flex flex-1 items-center justify-center gap-2 py-2.5 text-sm font-semibold transition-colors",
                isActive ? "text-primary" : "text-muted-foreground"
              )
            }
          >
            <UtensilsCrossed className="h-4 w-4" /> Menu
          </NavLink>
          <NavLink
            to="/orders"
            className={({ isActive }) =>
              cn(
                "flex flex-1 items-center justify-center gap-2 py-2.5 text-sm font-semibold transition-colors",
                isActive ? "text-primary" : "text-muted-foreground"
              )
            }
          >
            <ClipboardList className="h-4 w-4" /> My Orders
          </NavLink>
        </div>
      </header>

      <main key={location.pathname} className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 md:pb-10 lg:px-8">
        <Outlet context={{ openCart }} />
      </main>

      <CartSheet open={cartOpen} onOpenChange={setCartOpen} />
    </div>
  );
}
