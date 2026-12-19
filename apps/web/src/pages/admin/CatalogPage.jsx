import React, { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api.js";
import { formatMoney } from "@/lib/utils";
import { Badge } from "@/components/ui/badge.jsx";
import { Button } from "@/components/ui/button.jsx";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card.jsx";
import { Input } from "@/components/ui/input.jsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.jsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs.jsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table.jsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog.jsx";
import { EmptyState, ErrorState, LoadingRows } from "@/components/common/StateViews.jsx";

const EMPTY_CATEGORY = { name: "", displayOrder: "" };
const EMPTY_ITEM = {
  categoryId: "",
  name: "",
  description: "",
  price: "",
  prepTimeMinutes: "",
  available: true,
  veg: true,
  imageUrl: "",
};

export default function CatalogPage() {
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [categoryDialog, setCategoryDialog] = useState(null); // {mode:'create'|'edit', id?, form}
  const [itemDialog, setItemDialog] = useState(null); // {mode, id?, form}

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [cats, menuItems] = await Promise.all([
        apiRequest("/api/admin/categories"),
        apiRequest("/api/admin/menu"),
      ]);
      setCategories(Array.isArray(cats) ? cats : []);
      setItems(Array.isArray(menuItems) ? menuItems : []);
    } catch (err) {
      setError(err.message || "Could not load the catalog");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const run = async (label, request, after) => {
    setBusy(true);
    try {
      await request();
      toast.success(label);
      if (after) after();
      await loadAll();
    } catch (err) {
      toast.error(err.message || `${label} failed`);
    } finally {
      setBusy(false);
    }
  };

  // ─── Categories ─────────────────────────────────────────────────────────────
  const saveCategory = () => {
    const { mode, id, form } = categoryDialog;
    const body = {
      name: form.name.trim(),
      displayOrder: form.displayOrder === "" ? undefined : Number(form.displayOrder),
    };
    if (mode === "create") {
      run("Category created", () => apiRequest("/api/admin/categories", { method: "POST", body }), () =>
        setCategoryDialog(null)
      );
    } else {
      run("Category updated", () =>
        apiRequest(`/api/admin/categories/${id}`, { method: "PUT", body }), () => setCategoryDialog(null)
      );
    }
  };

  const deleteCategory = (category) =>
    run("Category deleted", () => apiRequest(`/api/admin/categories/${category.id}`, { method: "DELETE" }));

  // ─── Menu items ─────────────────────────────────────────────────────────────
  const saveItem = () => {
    const { mode, id, form } = itemDialog;
    const body = {
      categoryId: Number(form.categoryId),
      name: form.name.trim(),
      description: form.description.trim() || undefined,
      price: Number(form.price),
      prepTimeMinutes: form.prepTimeMinutes === "" ? undefined : Number(form.prepTimeMinutes),
      available: form.available,
      veg: form.veg,
      imageUrl: form.imageUrl.trim() || undefined,
    };
    if (mode === "create") {
      run("Item created", () => apiRequest("/api/admin/menu", { method: "POST", body }), () =>
        setItemDialog(null)
      );
    } else {
      run("Item updated", () => apiRequest(`/api/admin/menu/${id}`, { method: "PUT", body }), () =>
        setItemDialog(null)
      );
    }
  };

  const toggleItem = (item) =>
    run(item.available ? "Item marked unavailable" : "Item marked available", () =>
      apiRequest(`/api/admin/menu/${item.id}/toggle`, { method: "PATCH" })
    );

  const deleteItem = (item) =>
    run("Item deleted", () => apiRequest(`/api/admin/menu/${item.id}`, { method: "DELETE" }));

  if (loading) return <LoadingRows count={5} />;
  if (error) return <ErrorState message={error} onRetry={loadAll} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Catalog</h1>
        <p className="text-sm text-muted-foreground">Manage categories and menu items students can order from.</p>
      </div>

      <Tabs defaultValue="items">
        <TabsList>
          <TabsTrigger value="items">Menu Items</TabsTrigger>
          <TabsTrigger value="categories">Categories</TabsTrigger>
        </TabsList>

        <TabsContent value="items" className="space-y-4">
          <div className="flex justify-end">
            <Button disabled={busy} onClick={() => setItemDialog({ mode: "create", form: { ...EMPTY_ITEM } })}>
              <Plus className="mr-2 h-4 w-4" /> Add item
            </Button>
          </div>
          {items.length === 0 ? (
            <EmptyState title="No menu items yet" description="Create your first catalog item to start building daily menus." />
          ) : (
            <Card>
              <CardContent className="pt-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Price</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">{item.name}</TableCell>
                        <TableCell>{item.categoryName || "—"}</TableCell>
                        <TableCell>{formatMoney(item.price)}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className={item.veg ? "border-green-600 text-green-700" : "border-red-600 text-red-700"}>
                            {item.veg ? "Veg" : "Non-veg"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Button size="sm" variant={item.available ? "secondary" : "outline"} disabled={busy} onClick={() => toggleItem(item)}>
                            {item.available ? "Available" : "Unavailable"}
                          </Button>
                        </TableCell>
                        <TableCell className="space-x-1 text-right">
                          <Button
                            size="icon"
                            variant="ghost"
                            disabled={busy}
                            aria-label={`Edit ${item.name}`}
                            onClick={() =>
                              setItemDialog({
                                mode: "edit",
                                id: item.id,
                                form: {
                                  categoryId: String(item.categoryId ?? ""),
                                  name: item.name || "",
                                  description: item.description || "",
                                  price: String(item.price ?? ""),
                                  prepTimeMinutes: item.prepTimeMinutes ?? "",
                                  available: Boolean(item.available),
                                  veg: Boolean(item.veg),
                                  imageUrl: item.imageUrl || "",
                                },
                              })
                            }
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" disabled={busy} aria-label={`Delete ${item.name}`} onClick={() => deleteItem(item)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="categories" className="space-y-4">
          <div className="flex justify-end">
            <Button disabled={busy} onClick={() => setCategoryDialog({ mode: "create", form: { ...EMPTY_CATEGORY } })}>
              <Plus className="mr-2 h-4 w-4" /> Add category
            </Button>
          </div>
          {categories.length === 0 ? (
            <EmptyState title="No categories yet" description="Categories group your menu items on the student menu." />
          ) : (
            <Card>
              <CardContent className="pt-6">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Display order</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {categories.map((category) => (
                      <TableRow key={category.id}>
                        <TableCell className="font-medium">{category.name}</TableCell>
                        <TableCell>{category.displayOrder ?? "—"}</TableCell>
                        <TableCell className="space-x-1 text-right">
                          <Button
                            size="icon"
                            variant="ghost"
                            disabled={busy}
                            aria-label={`Edit ${category.name}`}
                            onClick={() =>
                              setCategoryDialog({
                                mode: "edit",
                                id: category.id,
                                form: { name: category.name, displayOrder: category.displayOrder ?? "" },
                              })
                            }
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button size="icon" variant="ghost" disabled={busy} aria-label={`Delete ${category.name}`} onClick={() => deleteCategory(category)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Category dialog */}
      <Dialog open={!!categoryDialog} onOpenChange={(open) => !open && setCategoryDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{categoryDialog?.mode === "edit" ? "Edit category" : "Add category"}</DialogTitle>
          </DialogHeader>
          {categoryDialog && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="cat-name" className="text-sm font-medium">Name</label>
                <Input
                  id="cat-name"
                  value={categoryDialog.form.name}
                  onChange={(e) =>
                    setCategoryDialog((prev) => ({ ...prev, form: { ...prev.form, name: e.target.value } }))
                  }
                  placeholder="e.g. Snacks"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="cat-order" className="text-sm font-medium">Display order</label>
                <Input
                  id="cat-order"
                  type="number"
                  value={categoryDialog.form.displayOrder}
                  onChange={(e) =>
                    setCategoryDialog((prev) => ({ ...prev, form: { ...prev.form, displayOrder: e.target.value } }))
                  }
                  placeholder="1"
                />
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCategoryDialog(null)}>Cancel</Button>
                <Button disabled={busy || !categoryDialog.form.name.trim()} onClick={saveCategory}>
                  {categoryDialog.mode === "edit" ? "Save changes" : "Create category"}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Menu item dialog */}
      <Dialog open={!!itemDialog} onOpenChange={(open) => !open && setItemDialog(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{itemDialog?.mode === "edit" ? "Edit item" : "Add item"}</DialogTitle>
          </DialogHeader>
          {itemDialog && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="item-category" className="text-sm font-medium">Category</label>
                <Select
                  value={itemDialog.form.categoryId}
                  onValueChange={(value) =>
                    setItemDialog((prev) => ({ ...prev, form: { ...prev.form, categoryId: value } }))
                  }
                >
                  <SelectTrigger id="item-category">
                    <SelectValue placeholder="Choose a category…" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="item-name" className="text-sm font-medium">Name</label>
                <Input
                  id="item-name"
                  value={itemDialog.form.name}
                  onChange={(e) => setItemDialog((prev) => ({ ...prev, form: { ...prev.form, name: e.target.value } }))}
                  placeholder="e.g. Paneer Sandwich"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="item-desc" className="text-sm font-medium">Description</label>
                <Input
                  id="item-desc"
                  value={itemDialog.form.description}
                  onChange={(e) => setItemDialog((prev) => ({ ...prev, form: { ...prev.form, description: e.target.value } }))}
                  placeholder="Short description (optional)"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="item-price" className="text-sm font-medium">Price (₹)</label>
                  <Input
                    id="item-price"
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={itemDialog.form.price}
                    onChange={(e) => setItemDialog((prev) => ({ ...prev, form: { ...prev.form, price: e.target.value } }))}
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="item-prep" className="text-sm font-medium">Prep time (min)</label>
                  <Input
                    id="item-prep"
                    type="number"
                    min="0"
                    value={itemDialog.form.prepTimeMinutes}
                    onChange={(e) => setItemDialog((prev) => ({ ...prev, form: { ...prev.form, prepTimeMinutes: e.target.value } }))}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="item-image" className="text-sm font-medium">Image URL (optional)</label>
                <Input
                  id="item-image"
                  value={itemDialog.form.imageUrl}
                  onChange={(e) => setItemDialog((prev) => ({ ...prev, form: { ...prev.form, imageUrl: e.target.value } }))}
                  placeholder="https://…"
                />
              </div>
              <div className="flex gap-6">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={itemDialog.form.veg}
                    onChange={(e) => setItemDialog((prev) => ({ ...prev, form: { ...prev.form, veg: e.target.checked } }))}
                    className="h-4 w-4 accent-primary"
                  />
                  Veg
                </label>
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={itemDialog.form.available}
                    onChange={(e) => setItemDialog((prev) => ({ ...prev, form: { ...prev.form, available: e.target.checked } }))}
                    className="h-4 w-4 accent-primary"
                  />
                  Available
                </label>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setItemDialog(null)}>Cancel</Button>
                <Button
                  disabled={busy || !itemDialog.form.categoryId || !itemDialog.form.name.trim() || !itemDialog.form.price}
                  onClick={saveItem}
                >
                  {itemDialog.mode === "edit" ? "Save changes" : "Create item"}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
