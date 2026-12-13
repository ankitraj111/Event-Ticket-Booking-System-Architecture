import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarDays,
  ChevronDown,
  Compass,
  Globe2,
  LogOut,
  MapPin,
  Menu,
  Moon,
  PlusCircle,
  Search,
  ShieldCheck,
  Smartphone,
  Sun,
  Ticket,
  X,
} from "lucide-react";
import { useAuth } from "../features/auth/useAuth";
import { listDiscoveryCities } from "../features/events/api";
import { useCityFilter } from "../features/events/useCityFilter";
import { cityNameToSlug } from "../lib/eventMedia";
import { CitySelectorModal } from "./CitySelectorModal";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";

export function Layout({ children }: { children: ReactNode }) {
  const { user, isAdmin, logout } = useAuth();
  const { selectedCity, setSelectedCity, navQuery, setNavQuery } = useCityFilter();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [dark, setDark] = useState(false);

  const citiesQuery = useQuery({
    queryKey: ["discovery-cities"],
    queryFn: listDiscoveryCities,
    staleTime: 60_000,
  });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const handleLogout = () => {
    logout();
    navigate("/");
  };

  const handleNavSearch = (e: FormEvent) => {
    e.preventDefault();
    if (location.pathname !== "/") {
      navigate("/");
    }
  };

  const handleSelectCity = (city: string) => {
    setSelectedCity(city);
    if (city) {
      navigate(`/${cityNameToSlug(city)}`);
    } else if (location.pathname !== "/") {
      navigate("/");
    }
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
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              onClick={() => setSelectedCity("")}
              className="flex shrink-0 items-center gap-2.5"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#f05537] to-violet-600 text-white shadow-sm">
                <Ticket className="h-5 w-5" />
              </div>
              <div className="leading-none">
                <span className="block font-['Poppins',sans-serif] text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                  StagePass
                </span>
                <span className="hidden text-[10px] font-semibold tracking-wide text-[#f05537] sm:block">
                  Live. Don&apos;t just exist.
                </span>
              </div>
            </Link>

            <button
              type="button"
              onClick={() => setCityModalOpen(true)}
              aria-label="Select city"
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-[#f05537] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <MapPin className="h-3.5 w-3.5 text-[#f05537]" />
              <span className="max-w-[96px] truncate">{selectedCity || "All Cities"}</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>
          </div>

          <form
            onSubmit={handleNavSearch}
            className="relative hidden max-w-sm flex-1 lg:block"
            role="search"
          >
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              aria-label="Global event search"
              placeholder="Search events, venues, organizers..."
              value={navQuery}
              onChange={(e) => {
                setNavQuery(e.target.value);
                if (location.pathname !== "/") navigate("/");
              }}
              className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-9 pr-4 text-xs text-slate-900 focus:border-[#f05537] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#f05537]/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </form>

          <nav aria-label="Primary navigation" className="hidden items-center gap-1 md:flex">
            <NavLink to="/" end className={navLinkClass}>
              <Compass className="h-4 w-4" />
              Explore
            </NavLink>
            {user ? (
              <NavLink to="/bookings" className={navLinkClass}>
                <CalendarDays className="h-4 w-4" />
                My Tickets
              </NavLink>
            ) : null}
          </nav>

          <div className="hidden items-center gap-2 md:flex">
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <Link
              to={isAdmin ? "/admin/events" : "/admin/login"}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:border-[#f05537] hover:text-[#f05537] dark:border-slate-700 dark:text-slate-200"
            >
              {isAdmin ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5 text-[#f05537]" />
                  Admin Portal
                </>
              ) : (
                <>
                  <PlusCircle className="h-3.5 w-3.5 text-[#f05537]" />
                  Create Event
                </>
              )}
            </Link>

            {user ? (
              <div className="flex items-center gap-2 border-l border-slate-200 pl-2.5 dark:border-slate-700">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {user.name}
                </span>
                {isAdmin ? <Badge tone="info">ADMIN</Badge> : null}
                <Button variant="ghost" size="sm" onClick={handleLogout}>
                  <LogOut className="h-4 w-4" />
                  Logout
                </Button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 border-l border-slate-200 pl-2.5 dark:border-slate-700">
                <Link
                  to="/login"
                  className="rounded-lg px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-gradient-to-r from-[#f05537] to-violet-600 px-3 py-1.5 text-xs font-bold text-white shadow-sm hover:opacity-95"
                >
                  Sign up
                </Link>
              </div>
            )}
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
            <div className="flex flex-col gap-1.5">
              <NavLink to="/" end className={navLinkClass} onClick={() => setMobileOpen(false)}>
                Explore Events
              </NavLink>
              {user ? (
                <NavLink
                  to="/bookings"
                  className={navLinkClass}
                  onClick={() => setMobileOpen(false)}
                >
                  My Tickets
                </NavLink>
              ) : (
                <>
                  <NavLink to="/login" className={navLinkClass} onClick={() => setMobileOpen(false)}>
                    Sign in
                  </NavLink>
                  <NavLink
                    to="/register"
                    className={navLinkClass}
                    onClick={() => setMobileOpen(false)}
                  >
                    Sign up
                  </NavLink>
                </>
              )}
              <NavLink
                to={isAdmin ? "/admin/events" : "/admin/login"}
                className={navLinkClass}
                onClick={() => setMobileOpen(false)}
              >
                {isAdmin ? "Admin Portal" : "Create Event"}
              </NavLink>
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
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-2 font-['Poppins',sans-serif] font-extrabold text-white">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#f05537] to-violet-600 text-white">
                <Ticket className="h-4 w-4" />
              </div>
              <div>
                <span className="block text-base leading-none">StagePass</span>
                <span className="text-[10px] font-medium text-orange-300">
                  Live. Don&apos;t just exist.
                </span>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-400">
              Global event discovery and instant QR ticketing across 12 major cities with atomic
              seat locking and verified Razorpay checkout.
            </p>
            <div className="mt-4 flex items-center gap-2 text-xs text-slate-400">
              <Globe2 className="h-4 w-4 text-[#f05537]" />
              <span>12 Global Cities · INR / USD / GBP / AED</span>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">Top Cities</h3>
            <ul className="mt-3 grid grid-cols-2 gap-y-2 text-xs">
              {["Mumbai", "Delhi", "Bangalore", "New York", "London", "Dubai"].map((c) => (
                <li key={c}>
                  <Link to={`/${cityNameToSlug(c)}`} className="hover:text-[#f05537]">
                    {c}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Host &amp; Organizers
            </h3>
            <ul className="mt-3 space-y-2 text-xs">
              <li>
                <Link
                  to={isAdmin ? "/admin/events" : "/admin/login"}
                  className="hover:text-[#f05537]"
                >
                  Create Event &amp; Sell Tickets
                </Link>
              </li>
              <li>
                <Link to="/bookings" className="hover:text-[#f05537]">
                  My QR Passes
                </Link>
              </li>
              <li>
                <a href="/docs" className="hover:text-[#f05537]">
                  Developer OpenAPI Docs
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">Get The App</h3>
            <p className="mt-3 text-xs text-slate-400">
              Instant push alerts for tonight&apos;s gigs and paperless entry passes.
            </p>
            <div className="mt-3 flex flex-col gap-2">
              <span className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-white">
                <Smartphone className="h-4 w-4 text-orange-400" />
                Download on App Store
              </span>
              <span className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-white">
                <Smartphone className="h-4 w-4 text-emerald-400" />
                Get it on Google Play
              </span>
            </div>
          </div>
        </div>
        <div className="border-t border-slate-800 px-4 py-4 text-center text-[11px] text-slate-500">
          StagePass Global Discovery &amp; Ticketing · Live. Don&apos;t just exist.
        </div>
      </footer>

      <CitySelectorModal
        open={cityModalOpen}
        onClose={() => setCityModalOpen(false)}
        selectedCity={selectedCity}
        cities={citiesQuery.data ?? []}
        onSelectCity={handleSelectCity}
      />
    </div>
  );
}
