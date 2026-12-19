import React from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/context/AuthContext.jsx";

// Gates a route subtree by authentication and (optionally) exact role.
// Logged-in users hitting the wrong role's area go to their own home.
export default function ProtectedRoute({ role }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (role && user.role !== role) {
    return <Navigate to={user.role === "ADMIN" ? "/admin/orders" : "/menu"} replace />;
  }
  return <Outlet />;
}
