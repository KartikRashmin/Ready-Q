import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "@/context/AuthContext.jsx";
import { CartProvider } from "@/context/CartContext.jsx";
import ProtectedRoute from "@/components/layout/ProtectedRoute.jsx";
import StudentLayout from "@/components/layout/StudentLayout.jsx";
import AdminLayout from "@/components/layout/AdminLayout.jsx";
import LoginPage from "@/pages/auth/LoginPage.jsx";
import RegisterPage from "@/pages/auth/RegisterPage.jsx";
import MenuPage from "@/pages/student/MenuPage.jsx";
import OrdersPage from "@/pages/student/OrdersPage.jsx";
import AdminDashboardPage from "@/pages/admin/AdminDashboardPage.jsx";
import PickupCounterPage from "@/pages/admin/PickupCounterPage.jsx";
import DailyMenusPage from "@/pages/admin/DailyMenusPage.jsx";
import CatalogPage from "@/pages/admin/CatalogPage.jsx";

function RoleHome() {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === "ADMIN" ? "/admin/orders" : "/menu"} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <CartProvider>
        <Routes>
          <Route path="/" element={<RoleHome />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Student area — /menu is strictly STUDENT-protected */}
          <Route element={<ProtectedRoute role="STUDENT" />}>
            <Route element={<StudentLayout />}>
              <Route path="/menu" element={<MenuPage />} />
              <Route path="/orders" element={<OrdersPage />} />
            </Route>
          </Route>

          {/* Admin area */}
          <Route element={<ProtectedRoute role="ADMIN" />}>
            <Route element={<AdminLayout />}>
              <Route path="/admin" element={<Navigate to="/admin/orders" replace />} />
              <Route path="/admin/orders" element={<AdminDashboardPage />} />
              <Route path="/admin/pickup" element={<PickupCounterPage />} />
              <Route path="/admin/daily-menus" element={<DailyMenusPage />} />
              <Route path="/admin/catalog" element={<CatalogPage />} />
            </Route>
          </Route>

          <Route path="*" element={<RoleHome />} />
        </Routes>
      </CartProvider>
    </AuthProvider>
  );
}
