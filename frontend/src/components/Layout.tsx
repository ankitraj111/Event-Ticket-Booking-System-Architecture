import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import {
  CalendarDays,
  Compass,
  LogOut,
  MapPin,
  Menu,
  Moon,
  PlusCircle,
  ShieldCheck,
  Sun,
  Ticket,
  X,
} from "lucide-react";
import { useAuth } from "../features/auth/useAuth";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";

export function Layout({ children }: { children: ReactNode }) {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
      isActive
        ? "bg-[#fff1ee] text-[#f05537] dark:bg-orange-950/60 dark:text-orange-300"
        : "text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-[#f8f9fa] text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-4">
            <Link to="/" className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#f05537] text-white shadow-sm">
                <Ticket className="h-5 w-5" />
              </div>
              <div className="leading-none">
                <span className="block text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                  StagePass
                </span>
                <span className="hidden text-[10px] font-semibold uppercase tracking-wider text-[#f05537] sm:block">
                  All Events · Live
                </span>
              </div>
            </Link>

            <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 lg:inline-flex dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <MapPin className="h-3.5 w-3.5 text-[#f05537]" />
              India · INR (₹)
            </span>
          </div>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            <NavLink to="/" end className={navLinkClass}>
              <Compass className="h-4 w-4" />
              Explore Events
            </NavLink>
            <NavLink to="/bookings" className={navLinkClass}>
              <CalendarDays className="h-4 w-4" />
              My Bookings
            </NavLink>
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {isAdmin ? (
              <Link
                to="/admin/events"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#f05537] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-[#d94429]"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Admin Portal
              </Link>
            ) : (
              <Link
                to="/admin/login"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[#f05537] hover:text-[#f05537] dark:border-slate-700 dark:text-slate-200"
              >
                <PlusCircle className="h-3.5 w-3.5" />
                Create Event
              </Link>
            )}

            {user ? (
              <div className="flex items-center gap-2 border-l border-slate-200 pl-3 dark:border-slate-700">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                  {user.name}
                </span>
                {isAdmin ? <Badge tone="info">ADMIN</Badge> : null}
                <Button variant="ghost" size="sm" onClick={handleLogout}>
                  <LogOut className="h-4 w-4" />
                  Logout
                </Button>
              </div>
            ) : null}
          </div>

          <button
            type="button"
            className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden dark:text-slate-300"
            onClick={() => setMobileOpen((o) => !o)}
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen ? (
          <div className="border-t border-slate-200 px-4 py-3 md:hidden dark:border-slate-800">
            <div className="flex flex-col gap-1">
              <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
                Explore Events
              </NavLink>
              <NavLink
                to="/bookings"
                className={navLinkClass}
                onClick={() => setMobileOpen(false)}
              >
                My Bookings
              </NavLink>
              {isAdmin ? (
                <NavLink
                  to="/admin/events"
                  className={navLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  Admin Portal
                </NavLink>
              ) : (
                <NavLink
                  to="/admin/login"
                  className={navLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  Create Event
                </NavLink>
              )}
              {user ? (
                <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 dark:border-slate-800">
                  <span className="text-sm text-slate-600 dark:text-slate-300">{user.name}</span>
                  <Button variant="ghost" size="sm" onClick={handleLogout}>
                    Logout
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:py-8">{children}</main>

      <footer className="mt-14 bg-slate-900 text-slate-300">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-2 font-extrabold text-white">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#f05537] text-white">
                <Ticket className="h-4 w-4" />
              </div>
              <span>StagePass</span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              Discover concerts, tech summits, marathons, theatre nights, and hands-on workshops
              across venues with instant Razorpay UPI &amp; card booking.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">Explore</h3>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <Link to="/" className="hover:text-[#f05537]">
                  Trending Events
                </Link>
              </li>
              <li>
                <Link to="/bookings" className="hover:text-[#f05537]">
                  My Tickets &amp; QR Passes
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">Organizers</h3>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <Link
                  to={isAdmin ? "/admin/events" : "/admin/login"}
                  className="hover:text-[#f05537]"
                >
                  {isAdmin ? "Manage Events Console" : "Host an Event"}
                </Link>
              </li>
              <li>
                <a href="/docs" className="hover:text-[#f05537]">
                  API Documentation
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">Payments &amp; Trust</h3>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              10-minute atomic seat holds backed by PostgreSQL locks, HMAC-verified Razorpay
              checkout in INR (₹), and one-click pre-event cancellation.
            </p>
          </div>
        </div>
        <div className="border-t border-slate-800 px-4 py-4 text-center text-[11px] text-slate-500">
          StagePass Event Discovery &amp; Ticketing Platform · All rights reserved
        </div>
      </footer>
    </div>
  );
}
