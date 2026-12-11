import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ArrowRight, CalendarDays, MapPin, Search, SlidersHorizontal, Sparkles, Users } from "lucide-react";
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
import { listUpcomingEvents, searchEvents } from "./api";

const CATEGORIES: Array<{ label: string; value: EventCategory | "" }> = [
  { label: "All", value: "" },
  { label: "Concert", value: "CONCERT" },
  { label: "Conference", value: "CONFERENCE" },
  { label: "Sports", value: "SPORTS" },
  { label: "Theatre", value: "THEATRE" },
  { label: "Workshop", value: "WORKSHOP" },
  { label: "Other", value: "OTHER" },
];

function statusBadge(event: EventItem) {
  if (event.status_hint === "STARTED") {
    return <Badge tone="neutral">Started</Badge>;
  }
  if (event.status_hint === "SOLD_OUT") {
    return <Badge tone="danger">Sold out</Badge>;
  }
  if (event.seats_available <= 10) {
    return <Badge tone="warning">Only {event.seats_available} left</Badge>;
  }
  return <Badge tone="success">{event.seats_available} available</Badge>;
}

function occupancyBarColor(event: EventItem): string {
  if (event.seats_available <= 0) return "bg-rose-500";
  if (event.seats_available <= 10) return "bg-amber-500";
  return "bg-emerald-500";
}

export function EventsPage() {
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

  const totalPages = query.data ? Math.max(1, Math.ceil(query.data.total / query.data.page_size)) : 1;

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-800 p-6 text-white shadow-lg sm:p-8">
        <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
              <Sparkles className="h-3.5 w-3.5" />
              Live Box Office
            </span>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">
              Discover Events
            </h1>
            <p className="mt-1 max-w-xl text-sm text-indigo-100">
              Browse upcoming concerts, conferences, sports finals, and theatre performances with
              real-time seat counts.
            </p>
          </div>
          {query.data ? (
            <div className="rounded-2xl bg-white/10 px-4 py-3 text-right backdrop-blur">
              <p className="text-xs uppercase tracking-wider text-indigo-100">Showing</p>
              <p className="text-2xl font-bold">{query.data.total} Events</p>
            </div>
          ) : null}
        </div>
      </section>

      <section
        aria-label="Search and filter events"
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
            <input
              type="search"
              aria-label="Search by event name"
              placeholder="Search by event name..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-10 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <div className="md:col-span-3">
            <input
              type="text"
              aria-label="Filter by venue"
              placeholder="Filter by venue..."
              value={venue}
              onChange={(e) => {
                setVenue(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
              placeholder="Min price ($)"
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
              placeholder="Max price ($)"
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

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Category filter">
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
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                    active
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {cat.label}
                </button>
              );
            })}
          </div>

          {hasFilters ? (
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              Reset filters
            </Button>
          ) : null}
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

      {query.isLoading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading events">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
            >
              <Skeleton className="h-24 w-full rounded-none" />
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
                      className={`relative flex items-center justify-between bg-gradient-to-r ${theme.gradient} px-5 py-4 text-white`}
                    >
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold backdrop-blur">
                        <CategoryIcon className="h-3.5 w-3.5" />
                        {event.category}
                      </span>
                      <span className="font-mono text-xs text-white/85">{event.code}</span>
                    </div>

                    <div className="p-5">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-lg font-bold text-slate-900 group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-400">
                          {event.name}
                        </h2>
                        {statusBadge(event)}
                      </div>

                      <dl className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-2">
                          <CalendarDays className="h-4 w-4 shrink-0 text-indigo-500" />
                          <dd>{formatEventDate(event.starts_at)}</dd>
                        </div>
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4 shrink-0 text-indigo-500" />
                          <dd>{event.venue}</dd>
                        </div>
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4 shrink-0 text-indigo-500" />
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
                        From
                      </span>
                      <p className="text-lg font-extrabold text-slate-900 dark:text-white">
                        {formatCurrency(event.ticket_price)}
                      </p>
                    </div>
                    <Link
                      to={`/events/${event.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    >
                      View &amp; Book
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
    </div>
  );
}
