import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Compass,
  Heart,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Ticket,
  Users,
  Zap,
} from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorAlert } from "../../components/ui/ErrorAlert";
import { Skeleton } from "../../components/ui/Skeleton";
import { ApiError } from "../../lib/api/client";
import type { EventCategory, EventItem } from "../../lib/api/types";
import { CATEGORY_THEMES } from "../../lib/categoryTheme";
import { formatEventDate } from "../../lib/date";
import { formatCurrency } from "../../lib/money";
import { useAuth } from "../auth/useAuth";
import { listUpcomingEvents, searchEvents } from "./api";

const CATEGORIES: Array<{ label: string; value: EventCategory | ""; subtitle: string }> = [
  { label: "All", value: "", subtitle: "Everything" },
  { label: "Concert", value: "CONCERT", subtitle: "Live Music" },
  { label: "Conference", value: "CONFERENCE", subtitle: "Tech & Biz" },
  { label: "Sports", value: "SPORTS", subtitle: "Matches & Runs" },
  { label: "Theatre", value: "THEATRE", subtitle: "Plays & Arts" },
  { label: "Workshop", value: "WORKSHOP", subtitle: "Hands-on" },
  { label: "Other", value: "OTHER", subtitle: "Specials" },
];

function statusBadge(event: EventItem) {
  if (event.status_hint === "STARTED") {
    return <Badge tone="neutral">Started</Badge>;
  }
  if (event.status_hint === "SOLD_OUT") {
    return <Badge tone="danger">Sold out</Badge>;
  }
  if (event.seats_available <= 10) {
    return <Badge tone="warning">Filling Fast · {event.seats_available} left</Badge>;
  }
  return <Badge tone="success">{event.seats_available} available</Badge>;
}

function occupancyBarColor(event: EventItem): string {
  if (event.seats_available <= 0) return "bg-rose-500";
  if (event.seats_available <= 10) return "bg-amber-500";
  return "bg-emerald-500";
}

function getDateParts(iso: string): { day: string; month: string } {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return { day: "--", month: "---" };
  }
  return {
    day: String(date.getDate()).padStart(2, "0"),
    month: date.toLocaleString("en-IN", { month: "short" }).toUpperCase(),
  };
}

export function EventsPage() {
  const { isAdmin } = useAuth();
  const [q, setQ] = useState("");
  const [venue, setVenue] = useState("");
  const [category, setCategory] = useState<EventCategory | "">("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [sort, setSort] = useState<"date" | "price">("date");
  const [page, setPage] = useState(1);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [savedIds, setSavedIds] = useState<string[]>([]);

  const hasFilters = Boolean(
    q.trim() ||
      venue.trim() ||
      category ||
      minPrice.trim() ||
      maxPrice.trim() ||
      dateFrom ||
      dateTo ||
      sort !== "date"
  );

  const filterParams = useMemo(
    () => ({
      q,
      venue,
      category,
      min_price: minPrice,
      max_price: maxPrice,
      date_from: dateFrom,
      date_to: dateTo,
      sort,
      page,
      page_size: 9,
    }),
    [q, venue, category, minPrice, maxPrice, dateFrom, dateTo, sort, page]
  );

  const query = useQuery({
    queryKey: ["events", hasFilters ? filterParams : { upcoming: true, page }],
    queryFn: () => (hasFilters ? searchEvents(filterParams) : listUpcomingEvents(page, 9)),
  });

  const resetFilters = () => {
    setQ("");
    setVenue("");
    setCategory("");
    setMinPrice("");
    setMaxPrice("");
    setDateFrom("");
    setDateTo("");
    setSort("date");
    setPage(1);
  };

  const toggleSave = (eventId: string) => {
    setSavedIds((prev) =>
      prev.includes(eventId) ? prev.filter((id) => id !== eventId) : [...prev, eventId]
    );
  };

  const totalPages = query.data ? Math.max(1, Math.ceil(query.data.total / query.data.page_size)) : 1;

  return (
    <div className="space-y-8">
      <section className="relative overflow-hidden rounded-3xl border border-rose-200/60 bg-gradient-to-br from-slate-900 via-rose-950 to-indigo-950 p-6 text-white shadow-xl sm:p-10">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-rose-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-64 w-64 rounded-full bg-orange-400/15 blur-3xl" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-rose-200 backdrop-blur">
              <Compass className="h-3.5 w-3.5 text-orange-300" />
              Event Discovery Marketplace
            </span>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
              Discover experiences &amp; book tickets in seconds
            </h1>
            <p className="mt-2.5 text-sm text-slate-200 sm:text-base">
              Explore curated concerts, tech conferences, marathons, theatre nights, and workshops
              with instant Razorpay INR checkout.
            </p>
            <div className="mt-4 flex flex-wrap gap-4 text-xs font-medium text-slate-200">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Instant QR E-Tickets
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Zap className="h-4 w-4 text-amber-300" />
                Zero Convenience Fee
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-sky-300" />
                Zero-Oversell Seat Lock
              </span>
            </div>
          </div>

          {query.data ? (
            <div className="flex shrink-0 items-center gap-3 self-start rounded-2xl border border-white/15 bg-white/10 px-5 py-3.5 backdrop-blur lg:self-end">
              <Ticket className="h-7 w-7 text-orange-300" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-rose-200">
                  Live Catalogue
                </p>
                <p className="text-2xl font-extrabold">{query.data.total} Events</p>
              </div>
            </div>
          ) : null}
        </div>

        <div
          aria-label="Search and filter events"
          className="relative mt-7 space-y-3 rounded-2xl border border-white/15 bg-white p-3 text-slate-900 shadow-lg dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <div className="grid gap-2.5 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="search"
                aria-label="Search by event name"
                placeholder="Search events, conferences, concerts..."
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm text-slate-900 focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="relative md:col-span-3">
              <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                aria-label="Filter by venue"
                placeholder="Venue or hall..."
                value={venue}
                onChange={(e) => {
                  setVenue(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-rose-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="md:col-span-2">
              <select
                aria-label="Sort events"
                value={sort}
                onChange={(e) => {
                  setSort(e.target.value as "date" | "price");
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="date">Soonest date</option>
                <option value="price">Lowest price</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <Button
                variant="secondary"
                className="w-full py-2.5"
                onClick={() => setShowAdvanced((v) => !v)}
                aria-expanded={showAdvanced}
              >
                <SlidersHorizontal className="h-4 w-4" />
                Filters
              </Button>
            </div>
          </div>

          {showAdvanced ? (
            <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800">
              <input
                type="number"
                min="0"
                step="0.01"
                aria-label="Minimum price"
                placeholder="Min price (₹)"
                value={minPrice}
                onChange={(e) => {
                  setMinPrice(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                aria-label="Maximum price"
                placeholder="Max price (₹)"
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="datetime-local"
                aria-label="Date from"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="datetime-local"
                aria-label="Date to"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-500 dark:text-slate-400">Quick picks:</span>
              <button
                type="button"
                onClick={() => {
                  setMaxPrice((prev) => (prev === "100" ? "" : "100"));
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors ${
                  maxPrice === "100"
                    ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-200"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                <Tag className="h-3 w-3" />
                Under ₹100
              </button>
              <button
                type="button"
                onClick={() => {
                  setSort((prev) => (prev === "price" ? "date" : "price"));
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors ${
                  sort === "price"
                    ? "bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-200"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                Budget friendly
              </button>
            </div>
            {hasFilters ? (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                Reset filters
              </Button>
            ) : null}
          </div>
        </div>
      </section>

      <section aria-label="Browse by category" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Browse by Category
          </h2>
          {category ? (
            <button
              type="button"
              onClick={() => {
                setCategory("");
                setPage(1);
              }}
              className="text-xs font-semibold text-rose-600 hover:text-rose-500"
            >
              View all categories
            </button>
          ) : null}
        </div>
        <div
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7"
          role="group"
          aria-label="Category filter"
        >
          {CATEGORIES.map((cat) => {
            const active = category === cat.value;
            const Icon = cat.value ? CATEGORY_THEMES[cat.value].icon : Sparkles;
            return (
              <button
                key={cat.label}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setCategory(cat.value);
                  setPage(1);
                }}
                className={`flex flex-col items-start rounded-2xl border p-3 text-left transition-all ${
                  active
                    ? "border-rose-500 bg-rose-50/80 shadow-sm ring-1 ring-rose-500 dark:border-rose-500 dark:bg-rose-950/40"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700"
                }`}
              >
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                    active
                      ? "bg-gradient-to-br from-rose-600 to-orange-500 text-white"
                      : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <span className="mt-2.5 text-sm font-bold text-slate-900 dark:text-white">
                  {cat.label}
                </span>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {cat.subtitle}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {query.isError ? (
        <ErrorAlert
          message={
            query.error instanceof ApiError
              ? query.error.message
              : "Failed to load events. Please try again."
          }
        />
      ) : null}

      <section aria-label="Upcoming events" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {hasFilters ? "Search Results" : "Trending & Upcoming Events"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Real-time seat inventory · Book directly with UPI, Cards, or Netbanking
            </p>
          </div>
          {query.data ? (
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {query.data.total} {query.data.total === 1 ? "event" : "events"}
            </span>
          ) : null}
        </div>

        {query.isLoading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading events">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
              >
                <Skeleton className="h-28 w-full rounded-none" />
                <div className="space-y-3 p-5">
                  <Skeleton className="h-6 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-9 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : query.data && query.data.items.length === 0 ? (
          <EmptyState
            title="No matching events"
            description="Try adjusting your search query or clearing active filters."
            action={
              hasFilters ? (
                <Button variant="secondary" onClick={resetFilters}>
                  Clear filters
                </Button>
              ) : undefined
            }
          />
        ) : query.data ? (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {query.data.items.map((event, index) => {
                const theme = CATEGORY_THEMES[event.category];
                const CategoryIcon = theme.icon;
                const dateParts = getDateParts(event.starts_at);
                const isSaved = savedIds.includes(event.id);
                const pctRemaining =
                  event.total_seats > 0
                    ? Math.round((event.seats_available / event.total_seats) * 100)
                    : 0;

                return (
                  <motion.article
                    key={event.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: Math.min(index * 0.04, 0.2) }}
                    className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <div
                        className={`relative flex items-start justify-between bg-gradient-to-r ${theme.gradient} px-5 py-4 text-white`}
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 flex-col items-center justify-center rounded-xl bg-white/95 text-slate-900 shadow-sm">
                            <span className="text-[10px] font-bold leading-none text-rose-600">
                              {dateParts.month}
                            </span>
                            <span className="text-base font-extrabold leading-tight">
                              {dateParts.day}
                            </span>
                          </div>
                          <div>
                            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur">
                              <CategoryIcon className="h-3 w-3" />
                              {event.category}
                            </span>
                            <p className="mt-1 font-mono text-[11px] text-white/85">{event.code}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleSave(event.id)}
                          aria-label={isSaved ? `Remove ${event.name} from saved` : `Save ${event.name}`}
                          aria-pressed={isSaved}
                          className="rounded-full bg-white/15 p-2 text-white backdrop-blur transition-colors hover:bg-white/25"
                        >
                          <Heart
                            className={`h-4 w-4 ${isSaved ? "fill-rose-400 text-rose-200" : ""}`}
                          />
                        </button>
                      </div>

                      <div className="p-5">
                        <div className="flex items-start justify-between gap-2">
                          <Link to={`/events/${event.id}`} className="min-w-0">
                            <h3 className="text-lg font-bold text-slate-900 transition-colors group-hover:text-rose-600 dark:text-white dark:group-hover:text-rose-400">
                              {event.name}
                            </h3>
                          </Link>
                          {statusBadge(event)}
                        </div>

                        <dl className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                          <div className="flex items-center gap-2">
                            <CalendarDays className="h-4 w-4 shrink-0 text-rose-500" />
                            <dd>{formatEventDate(event.starts_at)}</dd>
                          </div>
                          <div className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 shrink-0 text-rose-500" />
                            <dd>{event.venue}</dd>
                          </div>
                          <div className="flex items-center gap-2">
                            <Users className="h-4 w-4 shrink-0 text-rose-500" />
                            <dd>
                              {event.seats_available} / {event.total_seats} seats available
                            </dd>
                          </div>
                        </dl>

                        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full transition-all ${occupancyBarColor(event)}`}
                            style={{ width: `${pctRemaining}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 dark:border-slate-800 dark:bg-slate-800/40">
                      <div>
                        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                          Tickets from
                        </span>
                        <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                          {formatCurrency(event.ticket_price)}
                        </p>
                      </div>
                      <Link
                        to={`/events/${event.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-rose-600 to-orange-500 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-opacity hover:opacity-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                      >
                        Book Now
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </motion.article>
                );
              })}
            </div>

            {totalPages > 1 ? (
              <nav
                aria-label="Events pagination"
                className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800"
              >
                <span className="text-sm text-slate-600 dark:text-slate-400">
                  Page {query.data.page} of {totalPages} ({query.data.total} events)
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </Button>
                </div>
              </nav>
            ) : null}
          </>
        ) : null}
      </section>

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:flex sm:items-center sm:justify-between sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="max-w-xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-200">
            <Sparkles className="h-3.5 w-3.5" />
            For Event Creators &amp; Organizers
          </span>
          <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Planning a concert, summit, or workshop?
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Launch your event page in minutes, manage live seat inventory, and accept UPI, cards,
            and netbanking seamlessly via Razorpay.
          </p>
        </div>
        <div className="mt-4 shrink-0 sm:mt-0">
          <Link
            to={isAdmin ? "/admin/events" : "/admin/login"}
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100"
          >
            {isAdmin ? "Manage Events" : "Open Organizer Portal"}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
