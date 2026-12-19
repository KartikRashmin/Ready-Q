import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { CalendarX2, Minus, Plus, Search, ShoppingCart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useCart } from "@/context/CartContext.jsx";
import { apiRequest } from "@/lib/api.js";
import { LOW_STOCK_THRESHOLD } from "@/lib/constants.js";
import { formatMoney } from "@/lib/utils";
import { Badge } from "@/components/ui/badge.jsx";
import { Button } from "@/components/ui/button.jsx";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card.jsx";
import { Input } from "@/components/ui/input.jsx";
import { EmptyState, ErrorState, LoadingGrid } from "@/components/common/StateViews.jsx";
import { cn } from "@/lib/utils";

export default function MenuPage() {
  const { openCart } = useOutletContext();
  const { quantityOf, addItem, updateQuantity, removeItem, itemCount, totalAmount } = useCart();

  const [menu, setMenu] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [diet, setDiet] = useState("ALL"); // ALL | VEG | NON_VEG

  const loadMenu = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/api/menu/today");
      setMenu(data);
    } catch (err) {
      setError(err.message || "Could not load today's menu");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMenu();
  }, [loadMenu]);

  const items = menu?.items || [];

  const categories = useMemo(
    () => [...new Set(items.map((item) => item.category).filter(Boolean))],
    [items]
  );

  const visibleItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (category !== "ALL" && item.category !== category) return false;
      if (diet === "VEG" && !item.veg) return false;
      if (diet === "NON_VEG" && item.veg) return false;
      if (q) {
        const haystack = `${item.name} ${item.description || ""} ${item.category || ""}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [items, search, category, diet]);

  const handleAdd = async (item) => {
    try {
      await addItem(item.menuItemId, 1);
    } catch (err) {
      toast.error(err.message || "Could not add to cart");
    }
  };

  const handleSetQuantity = async (item, quantity) => {
    try {
      // Backend rejects quantity <= 0 on update (400); removal at qty 1 is DELETE (H2).
      if (quantity <= 0) {
        await removeItem(item.menuItemId);
      } else {
        await updateQuantity(item.menuItemId, quantity);
      }
    } catch (err) {
      toast.error(err.message || "Could not update cart");
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-[22px] font-semibold leading-7 tracking-tight">Today's Menu</h1>
        <LoadingGrid count={6} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-[22px] font-semibold leading-7 tracking-tight">Today's Menu</h1>
        <ErrorState message={error} onRetry={loadMenu} />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-20 md:pb-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[22px] font-semibold leading-7 tracking-tight">Today's Menu</h1>
          <p className="text-sm text-muted-foreground">
            {menu?.published
              ? `Live stock for ${menu.menuDate}. Checkout reserves your items instantly.`
              : "The canteen hasn't published today's menu yet."}
          </p>
        </div>
      </div>

      {!menu?.published ? (
        <EmptyState
          icon={CalendarX2}
          title="Today's menu isn't published yet"
          description="Check back shortly — once the admin publishes today's menu, items and live stock will appear here."
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dishes…"
                className="pl-9"
                aria-label="Search dishes"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex max-w-full flex-wrap gap-1 rounded-[20px] bg-muted p-1" role="radiogroup" aria-label="Filter by category">
                <CategoryChip active={category === "ALL"} onClick={() => setCategory("ALL")}>All</CategoryChip>
                {categories.map((cat) => (
                  <CategoryChip key={cat} active={category === cat} onClick={() => setCategory(cat)}>
                    {cat}
                  </CategoryChip>
                ))}
              </div>
              <div className="inline-flex max-w-full flex-wrap gap-1 rounded-[20px] bg-muted p-1" role="radiogroup" aria-label="Filter by diet">
                <CategoryChip active={diet === "ALL"} onClick={() => setDiet("ALL")}>All</CategoryChip>
                <CategoryChip active={diet === "VEG"} onClick={() => setDiet("VEG")}>Veg</CategoryChip>
                <CategoryChip active={diet === "NON_VEG"} onClick={() => setDiet("NON_VEG")}>Non-veg</CategoryChip>
              </div>
            </div>
          </div>

          {visibleItems.length === 0 ? (
            <EmptyState title="No dishes match your filters" description="Try a different search, category, or diet filter." />
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {visibleItems.map((item) => {
                const qty = quantityOf(item.menuItemId);
                const outOfStock = !item.available || item.stockQuantity <= 0;
                return (
                  <Card key={item.menuItemId} className={cn("transition-shadow hover:shadow-md", outOfStock && "opacity-70 hover:shadow-sm")}>
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-base">{item.name}</CardTitle>
                        <VegBadge veg={item.veg} />
                      </div>
                      <CardDescription className="line-clamp-2">{item.description || item.category || ""}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.category && <Badge variant="secondary">{item.category}</Badge>}
                        <StockBadge item={item} />
                      </div>
                      <p className="text-lg font-semibold tabular-nums">{formatMoney(item.price)}</p>
                    </CardContent>
                    <CardFooter>
                      {qty === 0 ? (
                        <Button className="w-full" disabled={outOfStock} onClick={() => handleAdd(item)}>
                          {outOfStock ? "Out of stock" : <><Plus className="mr-1.5 h-4 w-4" /> Add</>}
                        </Button>
                      ) : (
                        <div className="flex w-full items-center justify-between rounded-full border bg-muted px-1 py-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-full"
                            aria-label={`Decrease ${item.name}`}
                            onClick={() => handleSetQuantity(item, qty - 1)}
                          >
                            {qty === 1 ? <Trash2 className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
                          </Button>
                          <span className="font-semibold tabular-nums">{qty} in cart</span>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-full"
                            aria-label={`Increase ${item.name}`}
                            disabled={qty >= item.stockQuantity}
                            onClick={() => handleSetQuantity(item, qty + 1)}
                          >
                            <Plus className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Mobile sticky cart bar (Blinkit-style): count + total + View Cart */}
      {itemCount > 0 && (
        <button
          onClick={openCart}
          className="fixed inset-x-3 bottom-3 z-40 flex items-center justify-between rounded-xl bg-primary px-4 py-3.5 text-primary-foreground shadow-lg md:hidden"
        >
          <span className="flex items-center gap-2 font-semibold">
            <ShoppingCart className="h-5 w-5" />
            {itemCount} item{itemCount === 1 ? "" : "s"}
          </span>
          <span className="font-bold">{formatMoney(totalAmount)} · View Cart</span>
        </button>
      )}
    </div>
  );
}

function CategoryChip({ active, onClick, children }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={cn(
        "rounded-full px-3 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "bg-background font-medium text-foreground shadow-sm"
          : "text-muted-foreground hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}

function VegBadge({ veg }) {
  return veg ? (
    <Badge className="border-tone-green-border bg-tone-green-bg text-tone-green-fg" variant="outline">Veg</Badge>
  ) : (
    <Badge className="border-red-600 bg-red-50 text-red-700" variant="outline">Non-veg</Badge>
  );
}

function StockBadge({ item }) {
  if (!item.available || item.stockQuantity <= 0) {
    return <Badge variant="destructive">Out of stock</Badge>;
  }
  if (item.stockQuantity <= LOW_STOCK_THRESHOLD) {
    return <Badge className="border-tone-yellow-border bg-tone-yellow-bg text-tone-yellow-fg" variant="outline">Only {item.stockQuantity} left</Badge>;
  }
  return (
    <Badge className="border-tone-green-border bg-tone-green-bg text-tone-green-fg" variant="outline">
      {item.stockQuantity} available
    </Badge>
  );
}
