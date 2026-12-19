import React, { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { ClipboardList, LayoutDashboard, LogOut, Menu as MenuIcon, QrCode, UtensilsCrossed, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext.jsx";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button.jsx";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet.jsx";

const LINKS = [
  { to: "/admin/orders", label: "Dashboard & Orders", icon: LayoutDashboard },
  { to: "/admin/pickup", label: "Pickup Counter", icon: QrCode },
  { to: "/admin/daily-menus", label: "Daily & Future Menus", icon: ClipboardList },
  { to: "/admin/catalog", label: "Catalog", icon: UtensilsCrossed },
];

function SidebarLinks({ onNavigate }) {
  return (
    <nav className="flex flex-col gap-1">
      {LINKS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
              isActive ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"
            )
          }
        >
          <Icon className="h-4 w-4" />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className="min-h-screen bg-background text-foreground lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r p-4 lg:flex">
        <Link to="/admin/orders" className="mb-6 flex items-center gap-2 px-2 font-bold">
          <UtensilsCrossed className="h-6 w-6 text-primary" />
          ReadyQ Admin
        </Link>
        <SidebarLinks />
        <div className="mt-auto border-t pt-4">
          <p className="px-2 text-sm font-medium">{user?.name}</p>
          <p className="px-2 text-xs text-muted-foreground">Administrator</p>
          <Button variant="ghost" className="mt-2 w-full justify-start" onClick={handleLogout}>
            <LogOut className="mr-2 h-4 w-4" /> Log out
          </Button>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="flex-1">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b bg-background px-4 lg:hidden">
          <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <MenuIcon className="h-5 w-5" />
          </Button>
          <span className="font-bold">ReadyQ Admin</span>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <Outlet />
        </main>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="flex flex-col">
          <SheetTitle className="mb-4 flex items-center gap-2">
            <UtensilsCrossed className="h-5 w-5 text-primary" /> ReadyQ Admin
          </SheetTitle>
          <SidebarLinks onNavigate={() => setMobileOpen(false)} />
          <div className="mt-auto border-t pt-4">
            <Button variant="ghost" className="w-full justify-start" onClick={handleLogout}>
              <LogOut className="mr-2 h-4 w-4" /> Log out
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
