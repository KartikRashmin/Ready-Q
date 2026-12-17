import React, { useCallback, useEffect, useState } from "react";
import { CalendarPlus, Plus, Rocket, SendHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api.js";
import { formatMoney } from "@/lib/utils";
import { Badge } from "@/components/ui/badge.jsx";
import { Button } from "@/components/ui/button.jsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card.jsx";
import { Input } from "@/components/ui/input.jsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.jsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table.jsx";
import { EmptyState, ErrorState, LoadingRows } from "@/components/common/StateViews.jsx";

function todayIso() {
  // Local browser date (not UTC): backend "today" is server-local, and toISOString()
  // is yesterday between midnight and 05:30 IST.
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function DailyMenusPage() {
  const [date, setDate] = useState(todayIso);
  const [menu, setMenu] = useState(null); // null = no menu for date
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [catalog, setCatalog] = useState([]);
  const [addItemId, setAddItemId] = useState("");
  const [addStock, setAddStock] = useState("20");
  const [busy, setBusy] = useState(false);
  // per-row stock edits: menuItemId -> string value
  const [stockEdits, setStockEdits] = useState({});

  const loadMenu = useCallback(async (forDate) => {
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest(`/api/admin/daily-menus/${forDate}`);
      setMenu(data);
      setStockEdits({});
    } catch (err) {
      if (err.status === 404) {
        setMenu(null);
      } else {
        setError(err.message || "Could not load this date's menu");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMenu(date);
  }, [date, loadMenu]);

  useEffect(() => {
    apiRequest("/api/admin/menu")
      .then((data) => setCatalog(Array.isArray(data) ? data : []))
      .catch(() => setCatalog([]));
  }, []);

  const run = async (label, request, after) => {
    setBusy(true);
    try {
      const data = await request();
      if (data) setMenu(data);
      toast.success(label);
      if (after) await after();
    } catch (err) {
      toast.error(err.message || `${label} failed`);
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = () =>
    run("Daily menu created (draft)", () =>
      apiRequest("/api/admin/daily-menus", { method: "POST", body: { menuDate: date } })
    );

  const handleAddItem = () => {
    if (!addItemId) {
      toast.error("Pick a catalog item first");
      return;
    }
    run("Item added to menu", () =>
      apiRequest(`/api/admin/daily-menus/${date}/items`, {
        method: "POST",
        body: { menuItemId: Number(addItemId), stockQuantity: Number(addStock), available: true },
      })
    );
  };

  const handleSaveStock = (item) => {
    const stock = Number(stockEdits[item.menuItemId] ?? item.stockQuantity);
    if (!Number.isInteger(stock) || stock < 0) {
      toast.error("Stock must be a whole number ≥ 0");
      return;
    }
    run("Stock updated", () =>
      apiRequest(`/api/admin/daily-menus/${date}/items/${item.menuItemId}`, {
        method: "PATCH",
        body: { menuItemId: item.menuItemId, stockQuantity: stock, available: item.available },
      })
    );
  };

  const handleToggleAvailable = (item) =>
    run(item.available ? "Item marked unavailable" : "Item marked available", () =>
      apiRequest(`/api/admin/daily-menus/${date}/items/${item.menuItemId}`, {
        method: "PATCH",
        body: { menuItemId: item.menuItemId, stockQuantity: item.stockQuantity, available: !item.available },
      })
    );

  const handleRemove = (item) =>
    run("Item removed from menu", () =>
      apiRequest(`/api/admin/daily-menus/${date}/items/${item.menuItemId}`, { method: "DELETE" })
    );

  const handlePublish = () =>
    run("Menu published — students can order now", () =>
      apiRequest(`/api/admin/daily-menus/${date}/publish`, { method: "POST" })
    );

  const handleUnpublish = () =>
    run("Menu unpublished", () =>
      apiRequest(`/api/admin/daily-menus/${date}/unpublish`, { method: "POST" })
    );

  const isToday = date === todayIso();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Daily & Future Menus</h1>
        <p className="text-sm text-muted-foreground">
          Build any today/future menu, set stock per item, then publish for students.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <label htmlFor="menu-date" className="text-sm font-medium">Menu date</label>
          <Input
            id="menu-date"
            type="date"
            min={todayIso()}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-48"
          />
        </div>
        {menu && (
          <Badge variant={menu.published ? "default" : "secondary"} className="mb-2">
            {menu.published ? "Published" : "Draft"}
            {isToday ? " · Today" : ""}
          </Badge>
        )}
      </div>

      {loading ? (
        <LoadingRows count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadMenu(date)} />
      ) : !menu ? (
        <EmptyState
          icon={CalendarPlus}
          title={`No menu for ${date} yet`}
          description="Create a draft menu for this date, add items with stock, then publish it."
        >
          <Button className="mt-4" disabled={busy} onClick={handleCreate}>
            <CalendarPlus className="mr-2 h-4 w-4" /> Create menu
          </Button>
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {menu.items.length} item{menu.items.length === 1 ? "" : "s"}
              {menu.publishedAt && ` · published ${new Date(menu.publishedAt).toLocaleString()}`}
            </p>
            {menu.published ? (
              <Button variant="outline" disabled={busy} onClick={handleUnpublish}>
                <SendHorizontal className="mr-2 h-4 w-4" /> Unpublish
              </Button>
            ) : (
              <Button disabled={busy} onClick={handlePublish}>
                <Rocket className="mr-2 h-4 w-4" /> Publish menu
              </Button>
            )}
          </div>

          <Card>
            <CardContent className="pt-6">
              {menu.items.length === 0 ? (
                <EmptyState title="Menu is empty" description="Add catalog items below — an empty menu cannot be published." />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead>Price</TableHead>
                      <TableHead>Veg</TableHead>
                      <TableHead className="w-40">Stock</TableHead>
                      <TableHead>On menu</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {menu.items.map((item) => (
                      <TableRow key={item.menuItemId}>
                        <TableCell>
                          <span className="font-medium">{item.name}</span>
                          {item.categoryName && (
                            <span className="block text-xs text-muted-foreground">{item.categoryName}</span>
                          )}
                        </TableCell>
                        <TableCell>{formatMoney(item.price)}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className={item.veg ? "border-green-600 text-green-700" : "border-red-600 text-red-700"}>
                            {item.veg ? "Veg" : "Non-veg"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="number"
                              min="0"
                              className="h-9 w-20"
                              value={stockEdits[item.menuItemId] ?? item.stockQuantity}
                              onChange={(e) =>
                                setStockEdits((prev) => ({ ...prev, [item.menuItemId]: e.target.value }))
                              }
                              aria-label={`Stock for ${item.name}`}
                            />
                            <Button size="sm" variant="outline" disabled={busy} onClick={() => handleSaveStock(item)}>
                              Save
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Button
                            size="sm"
                            variant={item.available ? "secondary" : "outline"}
                            disabled={busy}
                            onClick={() => handleToggleAvailable(item)}
                          >
                            {item.available ? "Available" : "Unavailable"}
                          </Button>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button size="icon" variant="ghost" disabled={busy} onClick={() => handleRemove(item)} aria-label={`Remove ${item.name}`}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Add catalog item</CardTitle>
              <CardDescription>Adding an item already on this menu updates its stock.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-end gap-3">
              <div className="min-w-56 flex-1 space-y-1.5">
                <label htmlFor="add-item-select" className="text-sm font-medium">Catalog item</label>
                <Select value={addItemId} onValueChange={setAddItemId}>
                  <SelectTrigger id="add-item-select">
                    <SelectValue placeholder="Choose an item…" />
                  </SelectTrigger>
                  <SelectContent>
                    {catalog.map((item) => (
                      <SelectItem key={item.id} value={String(item.id)}>
                        {item.name} · {formatMoney(item.price)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="add-stock" className="text-sm font-medium">Stock</label>
                <Input
                  id="add-stock"
                  type="number"
                  min="0"
                  value={addStock}
                  onChange={(e) => setAddStock(e.target.value)}
                  className="w-28"
                />
              </div>
              <Button disabled={busy || !addItemId} onClick={handleAddItem}>
                <Plus className="mr-2 h-4 w-4" /> Add to menu
              </Button>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
