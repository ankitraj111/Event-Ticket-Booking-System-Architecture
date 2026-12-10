import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, MapPin, Search, Users } from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorAlert } from "../../components/ui/ErrorAlert";
import { Skeleton } from "../../components/ui/Skeleton";
import { formatEventDate } from "../../lib/date";
import { formatCurrency } from "../../lib/money";
import type { EventCategory, EventItem } from "../../lib/api/types";
import { ApiError } from "../../lib/api/client";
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
    return <Badge tone="warning">{event.seats_available} left</Badge>;
  }
  return <Badge tone="success">{event.seats_available} seats left</Badge>;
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
    queryFn: () =>
      hasFilters ? searchEvents(filterParams) : listUpcomingEvents(page, 9),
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
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Discover Events
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Browse upcoming live shows, conferences, and sports experiences.
          </p>
        </div>
      </div>

      <section
        aria-label="Search and filter events"
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              aria-label="Search by event name"
              placeholder="Search by event name..."
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>

          <input
            type="text"
            aria-label="Filter by venue"
            placeholder="Venue..."
            value={venue}
            onChange={(e) => {
              setVenue(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />

          <select
            aria-label="Sort events"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as "date" | "price");
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          >
            <option value="date">Sort by soonest date</option>
            <option value="price">Sort by lowest price</option>
          </select>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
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
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            type="datetime-local"
            aria-label="Date from"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            type="datetime-local"
            aria-label="Date to"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Category filter">
            {CATEGORIES.map((cat) => {
              const active = category === cat.value;
              return (
                <button
                  key={cat.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setCategory(cat.value);
                    setPage(1);
                  }}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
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
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading events">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <Skeleton className="h-5 w-24" />
              <Skeleton className="h-6 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-9 w-full" />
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
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {query.data.items.map((event) => (
              <article
                key={event.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="info">{event.category}</Badge>
                    {statusBadge(event)}
                  </div>
                  <h2 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">
                    {event.name}
                  </h2>
                  <p className="text-xs font-mono text-slate-500">{event.code}</p>

                  <dl className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 shrink-0 text-slate-400" />
                      <dd>{formatEventDate(event.starts_at)}</dd>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 shrink-0 text-slate-400" />
                      <dd>{event.venue}</dd>
                    </div>
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 shrink-0 text-slate-400" />
                      <dd>
                        {event.seats_available} / {event.total_seats} seats available
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                  <span className="text-lg font-bold text-slate-900 dark:text-white">
                    {formatCurrency(event.ticket_price)}
                  </span>
                  <Link
                    to={`/events/${event.id}`}
                    className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                  >
                    View &amp; Book
                  </Link>
                </div>
              </article>
            ))}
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
