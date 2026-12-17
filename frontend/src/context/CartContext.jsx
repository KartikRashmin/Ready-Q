import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { apiRequest } from "@/lib/api.js";
import { useAuth } from "./AuthContext.jsx";

const CartContext = createContext(null);
const EMPTY_CART = { items: [], totalAmount: 0, itemCount: 0 };

export function CartProvider({ children }) {
  const { user } = useAuth();
  const [cart, setCart] = useState(EMPTY_CART);
  const [loading, setLoading] = useState(false);

  const isStudent = user?.role === "STUDENT";

  const refreshCart = useCallback(async () => {
    if (!isStudent) {
      setCart(EMPTY_CART);
      return EMPTY_CART;
    }
    setLoading(true);
    try {
      const data = await apiRequest("/api/student/cart");
      setCart(data);
      return data;
    } finally {
      setLoading(false);
    }
  }, [isStudent]);

  useEffect(() => {
    if (isStudent) {
      refreshCart().catch(() => setCart(EMPTY_CART));
    } else {
      setCart(EMPTY_CART);
    }
  }, [isStudent, user?.token]); // eslint-disable-line react-hooks/exhaustive-deps

  // Server is the source of truth: every mutation syncs from the CartResponse returned.
  const addItem = useCallback(async (menuItemId, quantity = 1) => {
    const data = await apiRequest("/api/student/cart/add", {
      method: "POST",
      body: { menuItemId, quantity },
    });
    setCart(data);
    return data;
  }, []);

  const updateQuantity = useCallback(async (menuItemId, quantity) => {
    const data = await apiRequest(`/api/student/cart/update/${menuItemId}`, {
      method: "PUT",
      query: { quantity },
    });
    setCart(data);
    return data;
  }, []);

  const removeItem = useCallback(async (menuItemId) => {
    const data = await apiRequest(`/api/student/cart/items/${menuItemId}`, { method: "DELETE" });
    setCart(data);
    return data;
  }, []);

  const clearCart = useCallback(async () => {
    await apiRequest("/api/student/cart/clear", { method: "DELETE" });
    setCart(EMPTY_CART);
  }, []);

  const itemsById = useMemo(() => {
    const map = new Map();
    for (const item of cart.items || []) {
      map.set(item.menuItemId, item);
    }
    return map;
  }, [cart]);

  const quantityOf = useCallback((menuItemId) => itemsById.get(menuItemId)?.quantity || 0, [itemsById]);

  const value = useMemo(
    () => ({
      cart,
      items: cart.items || [],
      totalAmount: cart.totalAmount || 0,
      itemCount: cart.itemCount || 0,
      itemsById,
      quantityOf,
      loading,
      refreshCart,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
      setCart,
    }),
    [cart, itemsById, quantityOf, loading, refreshCart, addItem, updateQuantity, removeItem, clearCart]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
