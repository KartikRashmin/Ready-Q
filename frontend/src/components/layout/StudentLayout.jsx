import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { LogOut, ShoppingCart, UtensilsCrossed } from "lucide-react";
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

  const navLinkClass = ({ isActive }) =>
    cn(
      "hidden md:inline-block text-sm font-semibold transition-colors",
      isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
    );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b bg-background">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/menu" className="flex items-center gap-2 font-bold">
            <UtensilsCrossed className="h-6 w-6 text-primary" />
            <span>ReadyQ Canteen</span>
          </Link>

          <nav className="flex items-center gap-6">
            <NavLink to="/menu" className={navLinkClass}>
              Menu
            </NavLink>
            <NavLink to="/orders" className={navLinkClass}>
              My Orders
            </NavLink>
            <button
              onClick={openCart}
              className="relative rounded-md p-2 text-muted-foreground hover:text-primary"
              aria-label="Open cart"
            >
              <ShoppingCart className="h-5 w-5" />
              {itemCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-primary-foreground">
                  {itemCount}
                </span>
              )}
            </button>
            <div className="hidden items-center gap-2 text-sm text-muted-foreground sm:flex">
              <span className="font-medium text-foreground">{user?.name}</span>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Log out"
              onClick={() => {
                logout();
                navigate("/login", { replace: true });
              }}
            >
              <LogOut className="h-5 w-5" />
            </Button>
          </nav>
        </div>
        {/* Mobile tab row */}
        <div className="flex border-t md:hidden">
          <NavLink
            to="/menu"
            className={({ isActive }) =>
              cn("flex-1 py-2.5 text-center text-sm font-semibold", isActive ? "text-primary" : "text-muted-foreground")
            }
          >
            Menu
          </NavLink>
          <NavLink
            to="/orders"
            className={({ isActive }) =>
              cn("flex-1 py-2.5 text-center text-sm font-semibold", isActive ? "text-primary" : "text-muted-foreground")
            }
          >
            My Orders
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
