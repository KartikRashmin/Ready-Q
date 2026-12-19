import React, { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { ClipboardList, LayoutDashboard, LogOut, Menu as MenuIcon, QrCode, UtensilsCrossed } from "lucide-react";
import BrandLogo from "@/components/BrandLogo.jsx";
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

// Panelo-style workspace sidebar rows: quiet at rest, soft fill when current.
function SidebarLinks({ onNavigate }) {
  return (
    <nav aria-label="Admin" className="flex flex-col gap-px">
      {LINKS.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              "flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[14px] transition-[background-color,color] duration-150 hover:bg-foreground/[0.04] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              isActive
                ? "bg-foreground/[0.055] font-medium text-foreground hover:bg-foreground/[0.055]"
                : "text-foreground/80"
            )
          }
        >
          {({ isActive }) => (
            <>
              <Icon className={cn("size-4 shrink-0", isActive ? "text-foreground" : "text-foreground/60")} />
              <span className="min-w-0 flex-1 truncate">{label}</span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

function initials(name) {
  return (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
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
    <div className="min-h-screen bg-muted/40 text-foreground lg:flex">
      {/* Desktop sidebar — floating Panelo-style card */}
      <aside className="sticky top-0 hidden h-screen w-[272px] shrink-0 p-3 lg:flex">
        <div className="flex w-full flex-col rounded-2xl bg-card p-3 text-card-foreground shadow-[0_1px_2px_rgb(0_0_0/0.03)] ring-1 ring-border/70">
          <Link to="/admin/orders" className="px-2 py-2" aria-label="ReadyQ Admin home">
            <BrandLogo suffix="Admin" />
          </Link>

          <p className="mt-4 px-2 text-[13px] text-muted-foreground">Manage</p>
          <div className="mt-1.5">
            <SidebarLinks />
          </div>

          <div className="mt-auto rounded-xl bg-muted/60 p-3">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-[12px] font-semibold text-primary-foreground"
              >
                {initials(user?.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{user?.name}</p>
                <p className="text-xs text-muted-foreground">Administrator</p>
              </div>
              <Button variant="ghost" size="icon" className="shrink-0" onClick={handleLogout} aria-label="Log out" title="Log out">
                <LogOut className="size-4" />
              </Button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b bg-card px-4 lg:hidden">
          <Button variant="ghost" size="icon" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <MenuIcon className="h-5 w-5" />
          </Button>
          <BrandLogo suffix="Admin" iconClassName="h-8 w-8" textClassName="text-lg" />
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
          <Outlet />
        </main>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="flex w-[272px] flex-col p-3">
          <SheetTitle className="px-2 py-2">
            <BrandLogo suffix="Admin" iconClassName="h-8 w-8" />
          </SheetTitle>
          <p className="mt-4 px-2 text-[13px] text-muted-foreground">Manage</p>
          <div className="mt-1.5">
            <SidebarLinks onNavigate={() => setMobileOpen(false)} />
          </div>
          <div className="mt-auto w-full rounded-xl bg-muted/60 p-3">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-[12px] font-semibold text-primary-foreground"
              >
                {initials(user?.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{user?.name}</p>
                <p className="text-xs text-muted-foreground">Administrator</p>
              </div>
              <Button variant="ghost" size="icon" className="shrink-0" onClick={handleLogout} aria-label="Log out" title="Log out">
                <LogOut className="size-4" />
              </Button>
            </div>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
