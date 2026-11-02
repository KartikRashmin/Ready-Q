import React, { useEffect, useMemo, useState } from "react";
import {
  ShoppingCart,
  LogOut,
  User,
  Utensils,
  Clock,
  CheckCircle,
  Plus,
  Minus,
  Trash2,
  ArrowRight,
  Bell,
  Shield,
  Search,
  X,
  Eye,
  EyeOff
} from "lucide-react";
import { apiRequest } from "./lib/api.js";

const STORAGE_KEY = "canteen_auth";
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";

const PAYMENT_METHODS = ["CASH", "UPI", "CARD"];
const ORDER_STATUSES = ["PENDING", "PREPARING", "READY", "COMPLETED"];

function loadAuth() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveAuth(payload) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

function clearAuth() {
  localStorage.removeItem(STORAGE_KEY);
}

function isItemVeg(item) {
  const name = (item.name || "").toLowerCase();
  const categoryName = (item.category?.name || "").toLowerCase();
  const nonVegKeywords = ["chicken", "mutton", "fish", "egg", "meat", "pork", "beef", "non-veg", "nonveg"];
  if (nonVegKeywords.some(keyword => name.includes(keyword) || categoryName.includes(keyword))) {
    return false;
  }
  return true;
}

function formatMoney(value) {
  const number = Number(value || 0);
  return `Rs ${number.toFixed(2)}`;
}

function getInitials(name) {
  if (!name) return "";
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

export default function App() {
  const [auth, setAuth] = useState(loadAuth());
  const [view, setView] = useState(() => {
    if (!auth) return "login";
    return auth.role === "ADMIN" ? "admin" : "menu";
  });

  const [menuItems, setMenuItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [cart, setCart] = useState([]);
  const [cartTotal, setCartTotal] = useState(0);
  const [orders, setOrders] = useState([]);
  const [adminOrders, setAdminOrders] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [dietFilter, setDietFilter] = useState("ALL"); // ALL, VEG, NON_VEG
  const [showPassword, setShowPassword] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [adminFilter, setAdminFilter] = useState("ALL");
  const [authError, setAuthError] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [readyPopup, setReadyPopup] = useState("");

  // Custom Cart and Toast Animation States
  const [flyingParticles, setFlyingParticles] = useState([]);
  const [isCartBouncing, setIsCartBouncing] = useState(false);
  const [addedItems, setAddedItems] = useState(new Set());
  const [toasts, setToasts] = useState([]);

  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: ""
  });

  const [orderForm, setOrderForm] = useState({
    paymentMethod: "CASH",
    notes: ""
  });

  const menuById = useMemo(() => {
    const map = new Map();
    menuItems.forEach((item) => map.set(item.id, item));
    return map;
  }, [menuItems]);

  const cartCount = cart.reduce((sum, item) => sum + (item.quantity || 0), 0);

  useEffect(() => {
    if (!auth) return;
    if (auth.role === "USER") {
      loadMenu();
      loadCategories();
      loadCart();
      const stopNotifications = startNotificationStream();
      return () => stopNotifications();
    }
    if (auth.role === "ADMIN") {
      loadAdminOrders();
    }
  }, [auth]);


  useEffect(() => {
    if (view !== "admin" || auth?.role !== "ADMIN") return;
    const interval = setInterval(() => {
      loadAdminOrders();
    }, 30000); // refresh every 30 seconds
    return () => clearInterval(interval);
  }, [view, auth]);

  useEffect(() => {
    if (view === "orders" && auth?.role === "USER") {
      loadOrders();
    }
    if (view === "cart" && auth?.role === "USER") {
      loadCart();
    }
    if (view === "admin" && auth?.role === "ADMIN") {
      loadAdminOrders();
    }
  }, [view, auth]);

  useEffect(() => {
    if (flyingParticles.length > 0) {
      const unmounted = flyingParticles.filter((p) => !p.isMounted);
      if (unmounted.length > 0) {
        const raf = requestAnimationFrame(() => {
          setFlyingParticles((prev) =>
            prev.map((p) => (p.isMounted ? p : { ...p, isMounted: true }))
          );
        });
        return () => cancelAnimationFrame(raf);
      }
    }
  }, [flyingParticles]);

  async function loadMenu() {
    try {
      const data = await apiRequest("/api/menu", { token: auth?.token });
      setMenuItems(data || []);
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function loadCategories() {
    try {
      const data = await apiRequest("/api/menu/categories", { token: auth?.token });
      setCategories(data || []);
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function loadCart() {
    try {
      const data = await apiRequest("/api/user/cart", { token: auth?.token });
      setCart(data || []);
      const total = await apiRequest("/api/user/cart/total", { token: auth?.token });
      setCartTotal(Number(total || 0));
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function loadOrders() {
    try {
      const data = await apiRequest("/api/user/orders", { token: auth?.token });
      setOrders(data || []);
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function loadAdminOrders() {
    try {
      const data = await apiRequest("/api/admin/orders", { token: auth?.token });
      setAdminOrders(data || []);
    } catch (error) {
      setNotice(error.message);
    }
  }

  function startNotificationStream() {
    if (!auth?.token) {
      return () => {};
    }

    const controller = new AbortController();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";

    fetch(`${API_BASE_URL}/api/user/notifications/stream`, {
      headers: {
        Authorization: `Bearer ${auth.token}`,
        Accept: "text/event-stream"
      },
      signal: controller.signal
    })
      .then((response) => {
        if (!response.ok || !response.body) {
          throw new Error("Unable to open notification stream");
        }

        const reader = response.body.getReader();
        const read = () => reader.read().then(({ done, value }) => {
          if (done) return;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop() || "";

          events.forEach((rawEvent) => {
            let eventType = "";
            let data = "";
            rawEvent.split("\n").forEach((line) => {
              if (line.startsWith("event:")) {
                eventType = line.replace("event:", "").trim();
              }
              if (line.startsWith("data:")) {
                data += line.replace("data:", "").trim();
              }
            });

            if (eventType === "order-ready") {
              setReadyPopup(data || "Your order is ready. Please pick it up before it gets cold.");
              loadOrders();
            }
          });

          return read();
        });

        return read();
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setNotice(error.message);
        }
      });

    return () => controller.abort();
  }

  async function handleLogin(event) {
    event.preventDefault();
    setBusy(true);
    setAuthError("");
    try {
      const payload = {
        email: authForm.email,
        password: authForm.password
      };
      const data = await apiRequest("/api/auth/login", { method: "POST", body: payload });
      const nextAuth = {
        token: data.token,
        role: data.role,
        name: data.name,
        email: authForm.email
      };
      setAuth(nextAuth);
      saveAuth(nextAuth);
      setView(data.role === "ADMIN" ? "admin" : "menu");
      setAuthForm({ name: "", email: "", password: "", phone: "" });
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRegister(event) {
    event.preventDefault();
    setBusy(true);
    setAuthError("");
    try {
      const payload = {
        name: authForm.name,
        email: authForm.email,
        password: authForm.password,
        phone: authForm.phone
      };
      const data = await apiRequest("/api/auth/register", { method: "POST", body: payload });
      const nextAuth = {
        token: data.token,
        role: data.role,
        name: data.name,
        email: authForm.email
      };
      setAuth(nextAuth);
      saveAuth(nextAuth);
      setView("menu");
      setAuthForm({ name: "", email: "", password: "", phone: "" });
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setBusy(false);
    }
  }

  function handleLogout() {
    clearAuth();
    setAuth(null);
    setView("login");
    setCart([]);
    setOrders([]);
    setAdminOrders([]);
  }

  async function addToCart(itemId, event) {
    const item = menuById.get(itemId);
    if (event && item) {
      const buttonRect = event.currentTarget.getBoundingClientRect();
      const cartElement = document.querySelector('[aria-label="Cart"]');
      if (cartElement) {
        const cartRect = cartElement.getBoundingClientRect();
        const id = Date.now() + Math.random();
        
        const newParticle = {
          id,
          startX: buttonRect.left + buttonRect.width / 2 - 18,
          startY: buttonRect.top + buttonRect.height / 2 - 18,
          endX: cartRect.left + cartRect.width / 2 - 18,
          endY: cartRect.top + cartRect.height / 2 - 18,
          isMounted: false
        };
        
        setFlyingParticles((prev) => [...prev, newParticle]);
        
        setTimeout(() => {
          setFlyingParticles((prev) => prev.filter((p) => p.id !== id));
          setIsCartBouncing(true);
          setTimeout(() => setIsCartBouncing(false), 600);
        }, 800);
      }
      
      // Temporary "Added!" button state
      setAddedItems((prev) => {
        const next = new Set(prev);
        next.add(itemId);
        return next;
      });
      setTimeout(() => {
        setAddedItems((prev) => {
          const next = new Set(prev);
          next.delete(itemId);
          return next;
        });
      }, 1200);
      
      // Slide-in Toast notification
      const toastId = Date.now() + Math.random();
      setToasts((prev) => [...prev, { id: toastId, item }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== toastId));
      }, 3500);
    }

    try {
      await apiRequest("/api/user/cart/add", {
        method: "POST",
        token: auth?.token,
        body: { menuItemId: itemId, quantity: 1 }
      });
      await loadCart();
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function updateCartItem(itemId, quantity) {
    try {
      await apiRequest(`/api/user/cart/update/${itemId}`, {
        method: "PUT",
        token: auth?.token,
        query: { quantity }
      });
      await loadCart();
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function clearCart() {
    try {
      await apiRequest("/api/user/cart/clear", { method: "DELETE", token: auth?.token });
      await loadCart();
    } catch (error) {
      setNotice(error.message);
    }
  }

  async function placeOrder() {
    if (cart.length === 0) return;
    setBusy(true);
    try {
      await apiRequest("/api/user/orders/place", {
        method: "POST",
        token: auth?.token,
        body: {
          paymentMethod: orderForm.paymentMethod,
          notes: orderForm.notes
        }
      });
      setOrderForm({ paymentMethod: "CASH", notes: "" });
      await loadOrders();
      await loadCart();
      setView("orders");
    } catch (error) {
      setNotice(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function updateOrderStatus(orderId, action) {
    const actionPath = {
      PREPARING: `/api/admin/orders/${orderId}/prepare`,
      READY: `/api/admin/orders/${orderId}/ready`,
      COMPLETED: `/api/admin/orders/${orderId}/complete`
    };

    const path = actionPath[action];
    if (!path) return;

    try {
      await apiRequest(path, { method: "PATCH", token: auth?.token });
      await loadAdminOrders();
    } catch (error) {
      setNotice(error.message);
    }
  }

  const filteredMenu = useMemo(() => {
    return menuItems.filter((item) => {
      if (selectedCategory !== "ALL" && item.category?.id !== Number(selectedCategory)) {
        return false;
      }
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const itemName = (item.name || "").toLowerCase();
        const itemDesc = (item.description || "").toLowerCase();
        const catName = (item.category?.name || "").toLowerCase();
        if (!itemName.includes(query) && !itemDesc.includes(query) && !catName.includes(query)) {
          return false;
        }
      }
      if (dietFilter === "VEG") {
        if (!isItemVeg(item)) {
          return false;
        }
      }
      return true;
    });
  }, [menuItems, selectedCategory, searchQuery, dietFilter]);

  const statusPriority = {
    PENDING: 0,
    PREPARING: 1,
    READY: 2,
    COMPLETED: 3
  };

  const sortedAdminOrders = [...adminOrders].sort((a, b) => {
    const statusDiff = (statusPriority[a.status] ?? 99) - (statusPriority[b.status] ?? 99);
    if (statusDiff !== 0) return statusDiff;
    const aTime = a.createdAt ? Date.parse(a.createdAt) : 0;
    const bTime = b.createdAt ? Date.parse(b.createdAt) : 0;
    return bTime - aTime;
  });

  const filteredAdminOrders = adminFilter === "ALL"
    ? sortedAdminOrders
    : sortedAdminOrders.filter((order) => order.status === adminFilter);

  const statusBadge = (status) => {
    const base = "inline-flex items-center rounded-xl px-2.5 py-1 text-xs font-semibold gap-1.5 border";
    if (status === "PENDING") {
      return <span className={`${base} bg-[#E2E8F0] text-[#64748B] border-[#CBD5E1]`}><Clock className="h-3 w-3" />Pending</span>;
    }
    if (status === "PREPARING") {
      return <span className={`${base} bg-[#FEF3C7] text-[#F59E0B] border-[#FDE68A]`}><Clock className="h-3 w-3" />Preparing</span>;
    }
    if (status === "READY") {
      return <span className={`${base} bg-[#DCFCE7] text-[#22C55E] border-[#BBF7D0]`}><Bell className="h-3 w-3" />Ready</span>;
    }
    return <span className={`${base} bg-[#DCFCE7] text-[#22C55E] border-[#BBF7D0]`}><CheckCircle className="h-3 w-3" />Completed</span>;
  };

  return (
    <div className={`min-h-screen bg-[#FFFFFF] text-[#1F2937] ${auth && auth.role === "USER" ? "pb-16 md:pb-0" : ""}`}>
      <nav className="bg-[#FFFFFF] border-b border-[#E5E7EB] sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <img src="/logo.png" alt="readyQ Logo" className="h-10 w-auto object-contain" />
            </div>

            {auth && (
              <div className="flex items-center space-x-3 md:space-x-6">
                {auth.role === "USER" && (
                  <>
                    <button onClick={() => setView("menu")} className={`hidden md:inline-block text-sm font-semibold transition-colors ${view === "menu" ? "text-[#FF7A00]" : "text-[#6B7280] hover:text-[#1F2937]"}`}>
                      Menu
                    </button>
                    <button onClick={() => setView("orders")} className={`hidden md:inline-block text-sm font-semibold transition-colors ${view === "orders" ? "text-[#FF7A00]" : "text-[#6B7280] hover:text-[#1F2937]"}`}>
                      My Orders
                    </button>
                    <button
                      onClick={() => setView("cart")}
                      className={`hidden md:relative p-2 text-[#6B7280] hover:text-[#FF7A00] transition-all duration-300 ${
                        isCartBouncing ? "animate-cart-pulse text-[#FF7A00] scale-110" : ""
                      }`}
                      aria-label="Cart"
                    >
                      <ShoppingCart className="h-5 w-5" />
                      {cartCount > 0 && (
                        <span className="absolute top-0 right-0 inline-flex items-center justify-center px-1.5 py-0.5 text-[10px] font-bold leading-none text-white transform translate-x-1/4 -translate-y-1/4 bg-[#FF7A00] rounded-full">
                          {cartCount}
                        </span>
                      )}
                    </button>
                  </>
                )}
                {auth.role === "ADMIN" && (
                  <button onClick={() => setView("admin")} className={`text-sm font-semibold transition-colors ${view === "admin" ? "text-[#FF7A00]" : "text-[#6B7280] hover:text-[#1F2937]"}`}>
                    Dashboard
                  </button>
                )}

                <div className="flex items-center space-x-3 md:border-l md:pl-6 border-[#E5E7EB]">
                  <div className="hidden md:flex items-center space-x-2 text-[#6B7280]">
                    {auth.role === "ADMIN" ? <Shield className="h-4 w-4 text-[#9CA3AF]" /> : <User className="h-4 w-4 text-[#9CA3AF]" />}
                    <span className="text-sm font-medium text-[#1F2937]">{auth.name}</span>
                  </div>
                  <div
                    className="flex md:hidden items-center justify-center h-9 w-9 rounded-full bg-gradient-to-br from-[#FF7A00] to-[#FF9E43] text-white text-xs font-extrabold shadow-sm select-none"
                    title={auth.name}
                  >
                    {getInitials(auth.name)}
                  </div>
                  <button onClick={handleLogout} className="p-2 text-[#9CA3AF] hover:text-[#DC2626] transition-colors" title="Logout">
                    <LogOut className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </nav>

      {notice && (
        <div className="mx-auto mt-4 max-w-4xl rounded-xl border border-[#FF7A00]/25 bg-[#FFF1E6] px-4 py-3 text-sm text-[#FF7A00] font-medium">
          {notice}
        </div>
      )}

      {readyPopup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/20 backdrop-blur-sm px-4">
          <div className="max-w-md w-full bg-[#FFFFFF] p-7 rounded-2xl shadow-2xl border border-[#E5E7EB] text-center">
            <div className="mx-auto h-12 w-12 bg-[#FFF1E6] rounded-full flex items-center justify-center">
              <Bell className="h-5 w-5 text-[#FF7A00]" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-[#1F2937]">Order Update</h3>
            <p className="mt-2 text-sm text-[#6B7280]">
              {readyPopup || "Your order is ready. Please pick it up before it gets cold."}
            </p>
            <button
              onClick={() => setReadyPopup("")}
              className="mt-6 w-full flex justify-center py-2.5 px-4 text-sm font-semibold rounded-xl text-white bg-[#FF7A00] hover:bg-[#E56E00] transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      <main>
        {!auth && (view === "login" || view === "register") && (
          <div className="min-h-[calc(100vh-64px)] flex items-center justify-center bg-[#FFFFFF] py-6 sm:py-12 px-4 sm:px-6 lg:px-8">
            <div className="max-w-md w-full space-y-8 bg-transparent sm:bg-[#F5F7FA] p-4 sm:p-10 rounded-2xl border-0 sm:border border-[#E5E7EB] shadow-none sm:shadow-sm">
              <div className="text-center">
                <div className="mx-auto h-12 w-auto flex items-center justify-center">
                  <img src="/icon.png" alt="readyQ Icon" className="h-12 w-auto object-contain" />
                </div>
                <h2 className="mt-6 text-2xl font-bold tracking-tight text-[#1F2937]">
                  {view === "login" ? "Sign in to your account" : "Create a new account"}
                </h2>
                <p className="mt-2 text-sm text-[#6B7280]">
                  {view === "login" ? "Or " : "Already have an account? "}
                  <button
                    onClick={() => {
                      setView(view === "login" ? "register" : "login");
                      setAuthError("");
                    }}
                    className="font-semibold text-[#FF7A00] hover:text-[#E56E00] transition-colors"
                  >
                    {view === "login" ? "register here" : "sign in here"}
                  </button>
                </p>
              </div>

              <form className="mt-8 space-y-5" onSubmit={view === "login" ? handleLogin : handleRegister}>
                <div className="space-y-4">
                  {view === "register" && (
                    <div>
                      <label className="sr-only">Full name</label>
                      <input
                        type="text"
                        required
                        className="appearance-none rounded-xl relative block w-full px-3.5 py-3 border border-[#E5E7EB] placeholder-[#9CA3AF] text-[#1F2937] bg-[#FFFFFF] focus:outline-none focus:ring-4 focus:ring-[#FFF1E6] focus:border-[#FF7A00] sm:text-sm transition-all"
                        placeholder="Full name"
                        value={authForm.name}
                        onChange={(event) => setAuthForm({ ...authForm, name: event.target.value })}
                      />
                    </div>
                  )}
                  <div>
                    <label className="sr-only">Email</label>
                    <input
                      type="email"
                      required
                      className="appearance-none rounded-xl relative block w-full px-3.5 py-3 border border-[#E5E7EB] placeholder-[#9CA3AF] text-[#1F2937] bg-[#FFFFFF] focus:outline-none focus:ring-4 focus:ring-[#FFF1E6] focus:border-[#FF7A00] sm:text-sm transition-all"
                      placeholder="Email"
                      value={authForm.email}
                      onChange={(event) => setAuthForm({ ...authForm, email: event.target.value })}
                    />
                  </div>
                  <div className="relative">
                    <label className="sr-only">Password</label>
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      className="appearance-none rounded-xl relative block w-full pl-3.5 pr-11 py-3 border border-[#E5E7EB] placeholder-[#9CA3AF] text-[#1F2937] bg-[#FFFFFF] focus:outline-none focus:ring-4 focus:ring-[#FFF1E6] focus:border-[#FF7A00] sm:text-sm transition-all"
                      placeholder="Password"
                      value={authForm.password}
                      onChange={(event) => setAuthForm({ ...authForm, password: event.target.value })}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 flex items-center pr-3.5 text-[#9CA3AF] hover:text-[#FF7A00] transition-colors"
                      title={showPassword ? "Hide Password" : "Show Password"}
                    >
                      {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                    </button>
                  </div>
                  {view === "register" && (
                    <div>
                      <label className="sr-only">Phone</label>
                      <input
                        type="tel"
                        className="appearance-none rounded-xl relative block w-full px-3.5 py-3 border border-[#E5E7EB] placeholder-[#9CA3AF] text-[#1F2937] bg-[#FFFFFF] focus:outline-none focus:ring-4 focus:ring-[#FFF1E6] focus:border-[#FF7A00] sm:text-sm transition-all"
                        placeholder="Phone"
                        value={authForm.phone}
                        onChange={(event) => setAuthForm({ ...authForm, phone: event.target.value })}
                      />
                    </div>
                  )}
                </div>

                {authError && <p className="text-[#DC2626] text-sm text-center font-medium">{authError}</p>}

                <div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full flex justify-center py-3 px-4 border border-transparent text-sm font-semibold rounded-xl text-[#FFFFFF] bg-[#FF7A00] hover:bg-[#E56E00] focus:outline-none focus:ring-4 focus:ring-[#FFF1E6] transition-all disabled:cursor-not-allowed disabled:opacity-75 shadow-sm"
                  >
                    {busy ? "Please wait..." : view === "login" ? "Sign In" : "Register"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {auth?.role === "USER" && view === "menu" && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#1F2937]">Today&apos;s Menu</h1>
                <p className="mt-1 text-sm text-[#6B7280]">Select items to add to your order.</p>
              </div>
              <div className="relative max-w-sm w-full">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#9CA3AF]" />
                <input
                  type="text"
                  placeholder="Search dishes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-[#E5E7EB] placeholder-[#9CA3AF] text-[#1F2937] bg-[#FFFFFF] focus:outline-none focus:ring-4 focus:ring-[#FFF1E6] focus:border-[#FF7A00] text-xs font-medium transition-all"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-full hover:bg-[#F5F7FA] text-[#9CA3AF] hover:text-[#1F2937] transition-all"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
              <div className="flex space-x-2 overflow-x-auto pb-1.5 scrollbar-none w-full md:w-auto">
                <button
                  onClick={() => setSelectedCategory("ALL")}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                    selectedCategory === "ALL"
                      ? "bg-[#FF7A00] text-[#FFFFFF] shadow-sm"
                      : "bg-[#FFFFFF] text-[#6B7280] border border-[#E5E7EB] hover:bg-[#F5F7FA] hover:text-[#1F2937]"
                  }`}
                >
                  All Categories
                </button>
                {categories.map((category) => (
                  <button
                    key={category.id}
                    onClick={() => setSelectedCategory(`${category.id}`)}
                    className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                      selectedCategory === `${category.id}`
                        ? "bg-[#FF7A00] text-[#FFFFFF] shadow-sm"
                        : "bg-[#FFFFFF] text-[#6B7280] border border-[#E5E7EB] hover:bg-[#F5F7FA] hover:text-[#1F2937]"
                    }`}
                  >
                    {category.name}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setDietFilter(dietFilter === "VEG" ? "NON_VEG" : "VEG")}
                className={`relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                  dietFilter === "VEG" ? "bg-[#008A1E]" : "bg-slate-200"
                }`}
              >
                <span
                  className={`pointer-events-none relative inline-flex h-6 w-6 transform rounded-full bg-white shadow-md transition duration-200 ease-in-out items-center justify-center ${
                    dietFilter === "VEG" ? "translate-x-7" : "translate-x-0"
                  }`}
                >
                  {dietFilter === "VEG" ? (
                    <span className="w-3.5 h-3.5 border border-[#16A34A] flex items-center justify-center rounded-sm bg-[#DCFCE7]/30 scale-90">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
                    </span>
                  ) : (
                    <span className="w-3.5 h-3.5 border border-[#DC2626] flex items-center justify-center rounded-sm bg-[#FEE2E2]/30 scale-90">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626]" />
                    </span>
                  )}
                </span>
              </button>
            </div>

            {filteredMenu.length === 0 ? (
              <div className="text-center py-16 bg-[#F5F7FA] rounded-2xl border border-[#E5E7EB] p-8 max-w-xl mx-auto mt-4">
                <Utensils className="mx-auto h-10 w-10 text-[#9CA3AF] mb-4" />
                <h3 className="text-base font-bold text-[#1F2937]">No dishes found</h3>
                <p className="mt-1.5 text-xs text-[#6B7280]">We couldn&apos;t find any items matching your search or filters.</p>
                <button
                  onClick={() => {
                    setSearchQuery("");
                    setSelectedCategory("ALL");
                    setDietFilter("ALL");
                  }}
                  className="mt-6 text-xs font-semibold text-[#FF7A00] hover:text-[#E56E00] transition-colors"
                >
                  Reset all filters &rarr;
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredMenu.map((item) => (
                <div key={item.id} className="flex flex-col bg-[#F5F7FA] rounded-2xl border border-[#E5E7EB] overflow-hidden hover:shadow-lg transition-all duration-300 h-full">
                  <div className="h-32 bg-[#FFFFFF] flex items-center justify-center text-4xl shrink-0 overflow-hidden">
                    {item.imageUrl ? (
                      <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-3xl font-bold text-[#9CA3AF]">{item.name?.charAt(0) || "F"}</span>
                    )}
                  </div>
                  <div className="p-5 sm:p-6 flex flex-col flex-grow">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="flex items-center space-x-1.5">
                          <span className={`w-3 h-3 border flex items-center justify-center rounded-sm shrink-0 ${
                            isItemVeg(item) ? 'border-[#16A34A] bg-[#DCFCE7]/30' : 'border-[#DC2626] bg-[#FEE2E2]/30'
                          }`}>
                            <span className={`w-1 h-1 rounded-full ${
                              isItemVeg(item) ? 'bg-[#16A34A]' : 'bg-[#DC2626]'
                            }`} />
                          </span>
                          <span className="text-[10px] font-bold text-[#FF7A00] uppercase tracking-wider">
                            {item.category?.name || "Uncategorized"}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-base font-bold text-[#1F2937] leading-tight">{item.name}</h3>
                      </div>
                      <span className="text-base font-bold text-[#16A34A] shrink-0 ml-4">{formatMoney(item.price)}</span>
                    </div>
                    {item.description && (
                      <p className="mt-2 text-xs text-[#6B7280] line-clamp-2 leading-relaxed">{item.description}</p>
                    )}
                    <div className="flex-grow"></div>
                    <button
                      onClick={(event) => addToCart(item.id, event)}
                      disabled={!item.available}
                      className={`mt-6 w-full flex items-center justify-center space-x-2 py-2.5 rounded-xl text-xs font-semibold transition-all duration-300 ${
                        !item.available
                          ? "bg-[#E5E7EB] text-[#9CA3AF] cursor-not-allowed border border-[#E5E7EB]"
                          : addedItems.has(item.id)
                          ? "bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] shadow-lg shadow-green-50 scale-[0.98]"
                          : "bg-[#FF7A00] hover:bg-[#E56E00] text-[#FFFFFF] shadow-sm"
                      }`}
                    >
                      {addedItems.has(item.id) ? (
                        <>
                          <CheckCircle className="h-4 w-4 animate-scale-up" />
                          <span>Added!</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-4 w-4" />
                          <span>{item.available ? "Add to Cart" : "Unavailable"}</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

        {auth?.role === "USER" && view === "cart" && (
          <section className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
            <h1 className="text-2xl font-bold tracking-tight text-[#1F2937] mb-8">Your Cart</h1>

            {cart.length === 0 ? (
              <div className="bg-[#F5F7FA] rounded-2xl border border-[#E5E7EB] p-12 text-center">
                <ShoppingCart className="mx-auto h-10 w-10 text-[#9CA3AF] mb-4" />
                <h3 className="text-base font-bold text-[#1F2937]">Your cart is empty</h3>
                <p className="mt-1.5 text-xs text-[#6B7280]">Looks like you haven&apos;t added any delicious items yet.</p>
                <button onClick={() => setView("menu")} className="mt-6 text-xs font-semibold text-[#FF7A00] hover:text-[#E56E00] transition-colors">
                  Browse Menu &rarr;
                </button>
              </div>
            ) : (
              <div className="bg-[#F5F7FA] rounded-2xl border border-[#E5E7EB] overflow-hidden">
                <ul className="divide-y divide-[#E5E7EB]">
                  {cart.map((item) => {
                    const menuItem = menuById.get(item.menuItemId);
                    const quantity = item.quantity || 0;
                    return (
                      <li key={item.menuItemId} className="p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FFFFFF]/50 transition-colors">
                        <div>
                          <h4 className="text-sm font-bold text-[#1F2937]">{menuItem?.name || "Item"}</h4>
                          <p className="text-xs text-[#6B7280] mt-0.5">{formatMoney(menuItem?.price)} &times; {quantity}</p>
                        </div>
                        <div className="flex items-center justify-between sm:justify-end space-x-4 w-full sm:w-auto">
                          <div className="flex items-center gap-2.5 rounded-xl border border-[#E5E7EB] px-3 py-1 bg-[#FFFFFF]">
                            <button onClick={() => updateCartItem(item.menuItemId, quantity - 1)} className="text-[#9CA3AF] hover:text-[#FF7A00] transition-colors">
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="text-xs font-bold text-[#1F2937] w-4 text-center">{quantity}</span>
                            <button onClick={() => updateCartItem(item.menuItemId, quantity + 1)} className="text-[#9CA3AF] hover:text-[#FF7A00] transition-colors">
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                          <button onClick={() => updateCartItem(item.menuItemId, 0)} className="text-[#9CA3AF] hover:text-[#DC2626] p-1.5 rounded-lg hover:bg-[#FEE2E2] transition-colors">
                            <Trash2 className="h-4.5 w-4.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <div className="bg-[#FFFFFF] p-6 border-t border-[#E5E7EB]">
                  <div className="flex justify-between items-center mb-6">
                    <span className="text-sm font-semibold text-[#6B7280]">Total Amount</span>
                    <span className="text-xl font-bold text-[#16A34A]">{formatMoney(cartTotal)}</span>
                  </div>
                  <button
                    onClick={placeOrder}
                    disabled={busy}
                    className="w-full flex items-center justify-center space-x-2 bg-[#FF7A00] hover:bg-[#E56E00] text-white py-3.5 rounded-xl font-semibold text-sm transition-all disabled:cursor-not-allowed disabled:opacity-70 shadow-sm"
                  >
                    <span>Confirm Purchase</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <div className="mt-6 grid gap-4 md:grid-cols-2">
                    <select
                      className="w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-xs focus:ring-4 focus:ring-[#FFF1E6] focus:border-[#FF7A00] focus:outline-none transition-all text-[#1F2937] bg-[#FFFFFF]"
                      value={orderForm.paymentMethod}
                      onChange={(event) => setOrderForm({ ...orderForm, paymentMethod: event.target.value })}
                    >
                      {PAYMENT_METHODS.map((method) => (
                        <option key={method} value={method}>{method}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      className="w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-xs focus:ring-4 focus:ring-[#FFF1E6] focus:border-[#FF7A00] focus:outline-none transition-all placeholder-[#9CA3AF] text-[#1F2937] bg-[#FFFFFF]"
                      placeholder="Order notes (optional)"
                      value={orderForm.notes}
                      onChange={(event) => setOrderForm({ ...orderForm, notes: event.target.value })}
                    />
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {auth?.role === "USER" && view === "orders" && (
          <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
            <h1 className="text-2xl font-bold tracking-tight text-[#1F2937] mb-8">My Orders</h1>

            {orders.length === 0 ? (
              <div className="text-center py-12 bg-[#F5F7FA] rounded-2xl border border-[#E5E7EB]">
                <Utensils className="mx-auto h-10 w-10 text-[#9CA3AF] mb-4" />
                <h3 className="text-base font-bold text-[#1F2937]">No orders yet</h3>
                <p className="mt-1.5 text-xs text-[#6B7280]">Go to the menu to place your first order.</p>
              </div>
            ) : (
              <div className="space-y-6">
                {orders.map((order) => (
                  <div key={order.id} className="bg-[#F5F7FA] rounded-2xl border border-[#E5E7EB] overflow-hidden">
                    <div className="border-b border-[#E5E7EB] bg-[#FFFFFF] px-6 py-4 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-[#1F2937]">Order #{String(order.id).slice(-6)}</p>
                        <p className="text-[10px] text-[#9CA3AF] mt-0.5">{order.createdAt?.replace("T", " ") || "recently"}</p>
                      </div>
                      {statusBadge(order.status)}
                    </div>
                    <div className="px-6 py-4">
                      <ul className="divide-y divide-[#E5E7EB]">
                        {order.orderItems?.map((item) => (
                          <li key={item.id} className="py-2.5 flex justify-between text-xs">
                            <span className="text-[#6B7280]">{item.quantity}&times; {item.menuItem?.name || "Item"}</span>
                            <span className="font-semibold text-[#1F2937]">{formatMoney(item.unitPrice * item.quantity)}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-4 pt-4 border-t border-[#E5E7EB] flex justify-between items-center">
                        <span className="text-xs font-semibold text-[#6B7280]">Total</span>
                        <span className="font-bold text-base text-[#16A34A]">{formatMoney(order.totalPrice)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {auth?.role === "ADMIN" && view === "admin" && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-8">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#1F2937]">Kitchen Dashboard</h1>
                <p className="mt-1 text-sm text-[#6B7280]">Manage incoming orders and update statuses.</p>
              </div>
              <div className="bg-[#F5F7FA] p-3.5 rounded-xl border border-[#E5E7EB] flex space-x-6 text-center self-start sm:self-auto">
                <div>
                  <p className="text-xl font-bold text-[#1F2937]">{sortedAdminOrders.filter((o) => o.status === "PENDING").length}</p>
                  <p className="text-[10px] text-[#9CA3AF] uppercase font-bold tracking-wider">Pending</p>
                </div>
                <div className="border-l border-[#E5E7EB] pl-6">
                  <p className="text-xl font-bold text-[#FF7A00]">{sortedAdminOrders.filter((o) => o.status === "PREPARING").length}</p>
                  <p className="text-[10px] text-[#9CA3AF] uppercase font-bold tracking-wider">Preparing</p>
                </div>
              </div>
            </div>

            <div className="flex space-x-2 mb-6 overflow-x-auto pb-2">
              {["ALL", "PENDING", "PREPARING", "READY", "COMPLETED"].map((filterStatus) => (
                <button
                  key={filterStatus}
                  onClick={() => setAdminFilter(filterStatus)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                    adminFilter === filterStatus
                      ? "bg-[#FF7A00] text-[#FFFFFF] shadow-sm"
                      : "bg-[#FFFFFF] text-[#6B7280] border border-[#E5E7EB] hover:bg-[#F5F7FA]"
                  }`}
                >
                  {filterStatus === "ALL" ? "All Orders" : filterStatus.charAt(0) + filterStatus.slice(1).toLowerCase()}
                </button>
              ))}
            </div>

            <div className="bg-transparent md:bg-[#F5F7FA] rounded-2xl border-0 md:border border-[#E5E7EB] overflow-hidden">
              {filteredAdminOrders.length === 0 ? (
                <div className="text-center py-16 bg-[#F5F7FA] rounded-2xl border border-[#E5E7EB]">
                  <Utensils className="mx-auto h-10 w-10 text-[#9CA3AF] mb-4" />
                  <h3 className="text-sm font-bold text-[#1F2937]">No {adminFilter !== "ALL" ? adminFilter.toLowerCase() : "active"} orders</h3>
                  <p className="mt-1.5 text-xs text-[#6B7280]">The kitchen queue is currently empty.</p>
                </div>
              ) : (
                <>
                  {/* Desktop Table View */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="min-w-full divide-y divide-[#E5E7EB]">
                      <thead className="bg-[#FFFFFF]">
                        <tr>
                          <th className="px-6 py-3.5 text-left text-[10px] font-bold text-[#9CA3AF] uppercase tracking-wider">Order ID & Time</th>
                          <th className="px-6 py-3.5 text-left text-[10px] font-bold text-[#9CA3AF] uppercase tracking-wider">Customer</th>
                          <th className="px-6 py-3.5 text-left text-[10px] font-bold text-[#9CA3AF] uppercase tracking-wider">Items</th>
                          <th className="px-6 py-3.5 text-left text-[10px] font-bold text-[#9CA3AF] uppercase tracking-wider">Total</th>
                          <th className="px-6 py-3.5 text-left text-[10px] font-bold text-[#9CA3AF] uppercase tracking-wider">Status</th>
                          <th className="px-6 py-3.5 text-right text-[10px] font-bold text-[#9CA3AF] uppercase tracking-wider">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="bg-[#F5F7FA] divide-y divide-[#E5E7EB]">
                        {filteredAdminOrders.map((order) => (
                          <tr key={order.id} className="hover:bg-[#FFFFFF]/40 transition-colors">
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="text-xs font-bold text-[#1F2937]">#{String(order.id).slice(-6)}</div>
                              <div className="text-[10px] text-[#9CA3AF] mt-0.5">{order.createdAt?.replace("T", " ") || ""}</div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="text-xs font-bold text-[#1F2937]">{order.user?.name || "Unknown"}</div>
                            </td>
                            <td className="px-6 py-4">
                              <div className="text-xs text-[#6B7280] max-w-xs leading-relaxed">
                                {order.orderItems?.map((i) => `${i.quantity}x ${i.menuItem?.name || "Item"}`).join(", ")}
                              </div>
                              {order.notes && (
                                <p className="mt-2 text-[10px] text-[#9CA3AF] leading-relaxed"><span className="font-semibold text-[#6B7280]">Note:</span> {order.notes}</p>
                              )}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              <div className="text-xs font-bold text-[#1F2937]">{formatMoney(order.totalPrice)}</div>
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap">
                              {statusBadge(order.status)}
                            </td>
                            <td className="px-6 py-4 whitespace-nowrap text-right text-xs font-medium">
                              {order.status === "PENDING" && (
                                <button
                                  onClick={() => updateOrderStatus(order.id, "PREPARING")}
                                  className="text-[#FF7A00] hover:text-[#E56E00] bg-[#FFF1E6] px-3 py-1.5 rounded-xl border border-[#FF7A00]/25 font-bold tracking-tight text-[10px] transition-colors"
                                >
                                  Accept & Prepare
                                </button>
                              )}
                              {order.status === "PREPARING" && (
                                <button
                                  onClick={() => updateOrderStatus(order.id, "READY")}
                                  className="text-[#22C55E] hover:text-[#16A34A] bg-[#DCFCE7] px-3 py-1.5 rounded-xl border border-[#22C55E]/25 font-bold tracking-tight text-[10px] transition-colors"
                                >
                                  Mark Ready
                                </button>
                              )}
                              {order.status === "READY" && (
                                <button
                                  onClick={() => updateOrderStatus(order.id, "COMPLETED")}
                                  className="text-[#6B7280] hover:text-[#1F2937] bg-[#FFFFFF] px-3 py-1.5 rounded-xl border border-[#E5E7EB] font-bold tracking-tight text-[10px] transition-colors"
                                >
                                  Mark Completed
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Cards List View */}
                  <div className="block md:hidden space-y-4 p-1">
                    {filteredAdminOrders.map((order) => (
                      <div
                        key={order.id}
                        className="bg-[#FFFFFF] rounded-2xl border border-[#E5E7EB]/80 shadow-[0_4px_16px_rgba(0,0,0,0.02)] overflow-hidden transition-all duration-300"
                      >
                        {/* Top Bar: Order ID, Timestamp & Status */}
                        <div className="px-5 py-4 border-b border-[#F5F7FA] flex justify-between items-center bg-[#FAFBFC]/50">
                          <div>
                            <span className="text-sm font-extrabold text-[#1F2937]">Order #{String(order.id).slice(-6)}</span>
                            <span className="block text-[10px] text-[#9CA3AF] mt-0.5 font-medium">
                              {order.createdAt?.replace("T", " ").slice(5, 16) || "recently"}
                            </span>
                          </div>
                          {statusBadge(order.status)}
                        </div>

                        {/* Customer Info */}
                        <div className="px-5 pt-4 pb-3 flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <div className="h-8 w-8 rounded-full bg-[#FFF1E6] flex items-center justify-center text-[#FF7A00] font-bold text-[10px] border border-[#FF7A00]/10 shrink-0">
                              {getInitials(order.user?.name || "Unknown")}
                            </div>
                            <div>
                              <span className="text-xs font-bold text-[#1F2937] block">{order.user?.name || "Unknown"}</span>
                              <span className="text-[9px] text-[#9CA3AF] block font-medium">Customer</span>
                            </div>
                          </div>
                          <span className="text-[9px] font-bold text-[#9CA3AF] bg-[#F5F7FA] px-2.5 py-1 rounded-lg border border-[#E5E7EB]/50">
                            {order.paymentMethod}
                          </span>
                        </div>

                        {/* Items List (Receipt Style) */}
                        <div className="px-5 py-3 border-t border-b border-[#F5F7FA] space-y-2.5">
                          {order.orderItems?.map((i) => (
                            <div key={i.id} className="flex justify-between items-center text-xs">
                              <span className="text-[#4B5563] font-medium">{i.menuItem?.name || "Item"}</span>
                              <span className="text-[#1F2937] font-bold">Qty: {i.quantity}</span>
                            </div>
                          ))}

                          {/* Customer Notes */}
                          {order.notes && (
                            <div className="mt-3 border-l-2 border-[#FF7A00] bg-[#FFF9F2] px-3 py-2 rounded-r-xl text-xs text-[#C25E00] leading-relaxed font-medium">
                              <span className="font-extrabold text-[#D95B00]">Note:</span> {order.notes}
                            </div>
                          )}
                        </div>

                        {/* Footer: Price and Touch Actions */}
                        <div className="px-5 py-4 flex justify-between items-center bg-[#FAFBFC]/30">
                          <div>
                            <span className="text-[9px] font-bold text-[#9CA3AF] uppercase tracking-wider block">Total Amount</span>
                            <span className="text-base font-extrabold text-[#16A34A]">{formatMoney(order.totalPrice)}</span>
                          </div>

                          <div>
                            {order.status === "PENDING" && (
                              <button
                                onClick={() => updateOrderStatus(order.id, "PREPARING")}
                                className="text-white bg-[#FF7A00] hover:bg-[#E56E00] active:scale-[0.97] px-4.5 py-2.5 rounded-xl font-bold tracking-tight text-xs shadow-sm transition-all"
                              >
                                Accept & Prepare
                              </button>
                            )}
                            {order.status === "PREPARING" && (
                              <button
                                onClick={() => updateOrderStatus(order.id, "READY")}
                                className="text-white bg-[#22C55E] hover:bg-[#16A34A] active:scale-[0.97] px-4.5 py-2.5 rounded-xl font-bold tracking-tight text-xs shadow-sm transition-all"
                              >
                                Mark Ready
                              </button>
                            )}
                            {order.status === "READY" && (
                              <button
                                onClick={() => updateOrderStatus(order.id, "COMPLETED")}
                                className="text-[#1F2937] bg-[#FFFFFF] hover:bg-[#F5F7FA] active:scale-[0.97] px-4.5 py-2.5 rounded-xl border border-[#E5E7EB] font-bold tracking-tight text-xs shadow-sm transition-all"
                              >
                                Mark Completed
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Toast Notification Container */}
      <div className="fixed top-20 right-4 left-4 md:left-auto md:right-6 md:w-80 max-w-sm z-[9999] flex flex-col gap-3 pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="bg-[#F5F7FA] border border-[#E5E7EB] rounded-2xl shadow-lg p-3.5 flex items-center gap-3.5 pointer-events-auto animate-toast-slide-in transition-all duration-300"
          >
            <div className="h-9 w-9 bg-[#FFF1E6] rounded-xl flex items-center justify-center text-[#FF7A00] font-bold text-sm shrink-0 border border-[#FF7A00]/25 overflow-hidden">
              {toast.item?.imageUrl ? (
                <img src={toast.item.imageUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                toast.item?.name?.charAt(0) || "✓"
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-[#1F2937] truncate">Added to Cart!</p>
              <p className="text-[10px] text-[#6B7280] truncate mt-0.5">{toast.item?.name}</p>
            </div>
            <button
              onClick={() => setView("cart")}
              className="text-[10px] font-semibold text-[#FF7A00] hover:text-[#E56E00] bg-[#FFF1E6] px-2.5 py-1.5 rounded-xl transition-colors shrink-0"
            >
              View Cart
            </button>
          </div>
        ))}
      </div>

      {/* Curved Flying Particles */}
      {flyingParticles.map((particle) => (
        <div
          key={particle.id}
          style={{
            position: "fixed",
            left: 0,
            top: 0,
            transform: particle.isMounted
              ? `translate3d(${particle.endX}px, 0, 0)`
              : `translate3d(${particle.startX}px, 0, 0)`,
            transition: "transform 0.8s linear",
            pointerEvents: "none",
            zIndex: 9999,
          }}
        >
          <div
            className="h-8 w-8 bg-[#FF7A00] text-white font-bold text-xs flex items-center justify-center rounded-full shadow-lg border border-white/50"
            style={{
              transform: particle.isMounted
                ? "translate3d(0, var(--target-y, 0px), 0) scale(0.2)"
                : "translate3d(0, 0px, 0) scale(1)",
              transition: "transform 0.8s cubic-bezier(0.06, 0.97, 0.74, 1.25), opacity 0.8s ease-out",
              opacity: particle.isMounted ? 0.1 : 1,
              "--target-y": `${particle.endY - particle.startY}px`,
            }}
          >
            +1
          </div>
        </div>
      ))}

      {/* Mobile Bottom Navigation Bar */}
      {auth && auth.role === "USER" && (
        <div className="fixed bottom-0 left-0 right-0 z-50 bg-[#FFFFFF] border-t border-[#E5E7EB] shadow-[0_-4px_12px_rgba(0,0,0,0.05)] md:hidden">
          <div className="flex justify-around items-center h-16">
            {/* Menu Tab */}
            <button
              onClick={() => setView("menu")}
              className={`flex flex-col items-center justify-center w-full h-full gap-1 transition-all ${
                view === "menu" ? "text-[#FF7A00]" : "text-[#9CA3AF]"
              }`}
            >
              <Utensils className={`h-5 w-5 transition-transform duration-200 ${view === "menu" ? "scale-110" : ""}`} />
              <span className="text-[10px] font-bold tracking-tight uppercase">Menu</span>
            </button>

            {/* Cart Tab */}
            <button
              onClick={() => setView("cart")}
              className={`relative flex flex-col items-center justify-center w-full h-full gap-1 transition-all ${
                view === "cart" ? "text-[#FF7A00]" : "text-[#9CA3AF]"
              }`}
            >
              <div className="relative">
                <ShoppingCart className={`h-5 w-5 transition-transform duration-200 ${view === "cart" ? "scale-110" : ""}`} />
                {cartCount > 0 && (
                  <span className="absolute -top-1.5 -right-2 inline-flex items-center justify-center px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-white bg-[#FF7A00] rounded-full border border-white">
                    {cartCount}
                  </span>
                )}
              </div>
              <span className="text-[10px] font-bold tracking-tight uppercase">Cart</span>
            </button>

            {/* Orders Tab */}
            <button
              onClick={() => setView("orders")}
              className={`flex flex-col items-center justify-center w-full h-full gap-1 transition-all ${
                view === "orders" ? "text-[#FF7A00]" : "text-[#9CA3AF]"
              }`}
            >
              <Clock className={`h-5 w-5 transition-transform duration-200 ${view === "orders" ? "scale-110" : ""}`} />
              <span className="text-[10px] font-bold tracking-tight uppercase">Orders</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
