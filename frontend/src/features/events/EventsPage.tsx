import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CalendarDays,
  Clock,
  Flame,
  Heart,
  Layers,
  MapPin,
  Search,
  Share2,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Ticket,
  Users,
} from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorAlert } from "../../components/ui/ErrorAlert";
import { Skeleton } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/useToast";
import { ApiError } from "../../lib/api/client";
import type { EventCategory, EventItem } from "../../lib/api/types";
import { CATEGORY_THEMES } from "../../lib/categoryTheme";
import { formatEventDate } from "../../lib/date";
import { EVENT_TYPE_CARDS, getEventCoverImage } from "../../lib/eventMedia";
import { formatCurrency } from "../../lib/money";
import { useAuth } from "../auth/useAuth";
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

const FEATURED_VENUES = [
  { name: "Blue Note Hall", tag: "Live Music & Jazz", image: "/images/concert.jpg" },
  { name: "Metro Convention Center", tag: "Tech & Summits", image: "/images/conference.jpg" },
  { name: "National Arena", tag: "Championship Sports", image: "/images/sports.jpg" },
  { name: "Royal Playhouse", tag: "Theatre & Arts", image: "/images/theatre.jpg" },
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
  return <Badge tone="success">{event.seats_available} left</Badge>;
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

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function EventsPage() {
  const { isAdmin } = useAuth();
  const { showToast } = useToast();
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
  const [timeTab, setTimeTab] = useState<"all" | "week" | "month">("all");
  const [ticketType, setTicketType] = useState<"all" | "budget" | "premium">("all");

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
    setTimeTab("all");
    setTicketType("all");
    setPage(1);
  };

  const applyTimeWindow = (windowType: "all" | "week" | "month") => {
    setTimeTab(windowType);
    setPage(1);
    if (windowType === "all") {
      setDateFrom("");
      setDateTo("");
      return;
    }
    const now = new Date();
    const days = windowType === "week" ? 7 : 30;
    const end = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
    setDateFrom(toLocalDateTimeInput(now));
    setDateTo(toLocalDateTimeInput(end));
  };

  const applyTicketType = (type: "all" | "budget" | "premium") => {
    setTicketType(type);
    setPage(1);
    if (type === "all") {
      setMinPrice("");
      setMaxPrice("");
    } else if (type === "budget") {
      setMinPrice("");
      setMaxPrice("100");
    } else {
      setMinPrice("100");
      setMaxPrice("");
    }
  };

  const toggleSave = (eventId: string, eventName: string) => {
    setSavedIds((prev) => {
      const exists = prev.includes(eventId);
      showToast(exists ? `Removed ${eventName} from saved` : `Saved ${eventName}`);
      return exists ? prev.filter((id) => id !== eventId) : [...prev, eventId];
    });
  };

  const handleShare = async (event: EventItem) => {
    const url = `${window.location.origin}/events/${event.id}`;
    try {
      await navigator.clipboard?.writeText(url);
      showToast("Event link copied to clipboard");
    } catch {
      showToast(`Share link: /events/${event.id}`);
    }
  };

  const totalPages = query.data ? Math.max(1, Math.ceil(query.data.total / query.data.page_size)) : 1;
  const spotlightEvent =
    !hasFilters && query.data && query.data.items.length >= 2 ? query.data.items[0] : null;

  return (
    <div className="space-y-8">
      {/* AllEvents-style Clean Discovery Hero + Photo Spotlight */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-7">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#fff1ee] px-3 py-1 text-xs font-bold text-[#f05537] dark:bg-orange-950/60 dark:text-orange-300">
              <Flame className="h-3.5 w-3.5" />
              Find Events Happening Around You
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
              Discover concerts, workshops, sports &amp; conferences
            </h1>
            <p className="max-w-xl text-sm text-slate-600 dark:text-slate-300">
              Explore live experiences by event type, weekend schedule, or budget in{" "}
              <span className="font-semibold text-slate-900 dark:text-white">INR (₹)</span>, and
              book verified QR passes in seconds.
            </p>

            {/* Dual Search Widget */}
            <div
              aria-label="Search and filter events"
              className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/70"
            >
              <div className="grid gap-2.5 sm:grid-cols-12">
                <div className="relative sm:col-span-5">
                  <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <input
                    type="search"
                    aria-label="Search by event name"
                    placeholder="Search events, artists..."
                    value={q}
                    onChange={(e) => {
                      setQ(e.target.value);
                      setPage(1);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#f05537] focus:outline-none focus:ring-2 focus:ring-[#f05537]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div className="relative sm:col-span-4">
                  <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#f05537]" />
                  <input
                    type="text"
                    aria-label="Filter by venue"
                    placeholder="Where? Venue..."
                    value={venue}
                    onChange={(e) => {
                      setVenue(e.target.value);
                      setPage(1);
                    }}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#f05537] focus:outline-none focus:ring-2 focus:ring-[#f05537]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>

                <div className="flex gap-2 sm:col-span-3">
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
                <div className="grid gap-2.5 border-t border-slate-200 pt-3 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-700">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    aria-label="Minimum price"
                    placeholder="Min price (₹)"
                    value={minPrice}
                    onChange={(e) => {
                      setMinPrice(e.target.value);
                      setTicketType("all");
                      setPage(1);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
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
                      setTicketType("all");
                      setPage(1);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <input
                    type="datetime-local"
                    aria-label="Date from"
                    value={dateFrom}
                    onChange={(e) => {
                      setDateFrom(e.target.value);
                      setTimeTab("all");
                      setPage(1);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <input
                    type="datetime-local"
                    aria-label="Date to"
                    value={dateTo}
                    onChange={(e) => {
                      setDateTo(e.target.value);
                      setTimeTab("all");
                      setPage(1);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <select
                    aria-label="Sort events"
                    value={sort}
                    onChange={(e) => {
                      setSort(e.target.value as "date" | "price");
                      setPage(1);
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="date">Soonest date</option>
                    <option value="price">Lowest price</option>
                  </select>
                </div>
              ) : null}
            </div>
          </div>

          {/* Photo Featured Spotlight */}
          <div className="lg:col-span-5">
            {spotlightEvent ? (
              <div className="group overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 text-white shadow-md dark:border-slate-700">
                <div className="relative h-52 overflow-hidden">
                  <img
                    src={getEventCoverImage(spotlightEvent)}
                    alt={spotlightEvent.name}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-black/20" />
                  <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-1 font-semibold backdrop-blur">
                      <Sparkles className="h-3 w-3 text-amber-300" />
                      Featured Spotlight
                    </span>
                    <span className="rounded-md bg-black/45 px-2 py-0.5 font-mono text-white/90 backdrop-blur">
                      {spotlightEvent.code}
                    </span>
                  </div>
                  <div className="absolute inset-x-0 bottom-0 p-4">
                    <h2 className="text-xl font-extrabold leading-tight sm:text-2xl">
                      {spotlightEvent.name}
                    </h2>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-200">
                      <MapPin className="h-3.5 w-3.5 text-[#f05537]" />
                      {spotlightEvent.venue} · {formatEventDate(spotlightEvent.starts_at)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between bg-slate-900 px-5 py-3.5">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-400">Starting at</p>
                    <p className="text-lg font-extrabold text-white">
                      {formatCurrency(spotlightEvent.ticket_price)}
                    </p>
                  </div>
                  <Link
                    to={`/events/${spotlightEvent.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#f05537] px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-[#d94429]"
                  >
                    Buy Tickets
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            ) : (
              <div className="flex h-full flex-col justify-between rounded-2xl border border-slate-200 bg-gradient-to-br from-[#fff5f2] to-orange-50 p-6 dark:border-slate-800 dark:from-slate-800 dark:to-slate-900">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#f05537] shadow-sm dark:bg-slate-800">
                    <Ticket className="h-3.5 w-3.5" />
                    Live Catalogue
                  </span>
                  <p className="mt-4 text-3xl font-extrabold text-slate-900 dark:text-white">
                    {query.data ? `${query.data.total} Events` : "Loading..."}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Updated live with zero-oversell seat protection
                  </p>
                </div>
                {hasFilters ? (
                  <Button variant="secondary" size="sm" className="mt-4 self-start" onClick={resetFilters}>
                    Clear active filters
                  </Button>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Explore by Event Type Visual Photo Strip (AllEvents style) */}
      <section aria-label="Explore by event type" className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              Explore by Event Type
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pick an experience style — live gigs, tech summits, sports, theatre, or workshops
            </p>
          </div>
          {category ? (
            <button
              type="button"
              onClick={() => {
                setCategory("");
                setPage(1);
              }}
              className="text-xs font-semibold text-[#f05537] hover:underline"
            >
              Show all types
            </button>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {EVENT_TYPE_CARDS.map((card) => {
            const active = category === card.value;
            const Icon = CATEGORY_THEMES[card.value].icon;
            return (
              <button
                key={card.value}
                type="button"
                onClick={() => {
                  setCategory(active ? "" : card.value);
                  setPage(1);
                }}
                className={`group relative h-28 overflow-hidden rounded-2xl border text-left transition-all ${
                  active
                    ? "border-[#f05537] ring-2 ring-[#f05537] shadow-md"
                    : "border-slate-200 hover:shadow-md dark:border-slate-800"
                }`}
              >
                <img
                  src={card.image}
                  alt={card.label}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                />
                <div
                  className={`absolute inset-0 ${
                    active
                      ? "bg-gradient-to-t from-[#f05537]/90 via-black/45 to-black/20"
                      : "bg-gradient-to-t from-black/85 via-black/40 to-black/15"
                  }`}
                />
                <div className="absolute inset-0 flex flex-col justify-between p-3 text-white">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white/20 backdrop-blur">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="text-xs font-bold leading-tight">{card.label}</p>
                    <p className="mt-0.5 truncate text-[10px] text-white/80">{card.tagline}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Category Pills + Temporal & Ticket Type Filters */}
      <section className="space-y-3">
        <div
          className="flex flex-wrap items-center gap-2"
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
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  active
                    ? "border-[#f05537] bg-[#f05537] text-white shadow-sm"
                    : "border-slate-200 bg-white text-slate-700 hover:border-[#f05537]/50 hover:text-[#f05537] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400">
              <Clock className="h-3.5 w-3.5" />
              When:
            </span>
            {(
              [
                { id: "all", label: "All Upcoming" },
                { id: "week", label: "This Week" },
                { id: "month", label: "This Month" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => applyTimeWindow(tab.id)}
                className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  timeTab === tab.id
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                    : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                {tab.label}
              </button>
            ))}

            <span className="ml-2 inline-flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400">
              <Layers className="h-3.5 w-3.5" />
              Pass Type:
            </span>
            {(
              [
                { id: "all", label: "All Passes" },
                { id: "budget", label: "Under ₹100" },
                { id: "premium", label: "Premium ₹100+" },
              ] as const
            ).map((pt) => (
              <button
                key={pt.id}
                type="button"
                onClick={() => applyTicketType(pt.id)}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                  ticketType === pt.id
                    ? "bg-[#fff1ee] text-[#f05537] ring-1 ring-[#f05537] dark:bg-orange-950 dark:text-orange-200"
                    : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                {pt.id !== "all" ? <Tag className="h-3 w-3" /> : null}
                {pt.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => {
                setSort((prev) => (prev === "price" ? "date" : "price"));
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 font-semibold transition-colors ${
                sort === "price"
                  ? "bg-[#fff1ee] text-[#f05537] ring-1 ring-[#f05537] dark:bg-orange-950 dark:text-orange-200"
                  : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              Price: Low to High
            </button>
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

      {/* Trending Events Photo Grid */}
      <section aria-label="Trending events" className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {hasFilters ? "Filtered Events" : "Trending Events"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Verified listings with instant Razorpay UPI &amp; card booking
            </p>
          </div>
          {query.data ? (
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Showing {query.data.total} {query.data.total === 1 ? "event" : "events"}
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
                <Skeleton className="h-44 w-full rounded-none" />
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
            description="Try adjusting your search query, time window, or event type filter."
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
                const coverImg = getEventCoverImage(event);
                const pctRemaining =
                  event.total_seats > 0
                    ? Math.round((event.seats_available / event.total_seats) * 100)
                    : 0;

                return (
                  <motion.article
                    key={event.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, delay: Math.min(index * 0.04, 0.2) }}
                    className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <div className="relative h-44 overflow-hidden bg-slate-900 text-white">
                        <img
                          src={coverImg}
                          alt={event.name}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/30" />

                        <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur">
                            <CategoryIcon className="h-3 w-3" />
                            {event.category}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleShare(event)}
                              aria-label={`Share ${event.name}`}
                              className="rounded-full bg-black/40 p-1.5 text-white backdrop-blur transition-colors hover:bg-black/60"
                            >
                              <Share2 className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleSave(event.id, event.name)}
                              aria-label={
                                isSaved ? `Remove ${event.name} from saved` : `Save ${event.name}`
                              }
                              aria-pressed={isSaved}
                              className="rounded-full bg-black/40 p-1.5 text-white backdrop-blur transition-colors hover:bg-black/60"
                            >
                              <Heart
                                className={`h-3.5 w-3.5 ${isSaved ? "fill-rose-400 text-rose-300" : ""}`}
                              />
                            </button>
                          </div>
                        </div>

                        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-3.5">
                          <div className="rounded-lg bg-white px-2.5 py-1 text-center text-slate-900 shadow-sm">
                            <span className="block text-[9px] font-bold leading-none text-[#f05537]">
                              {dateParts.month}
                            </span>
                            <span className="text-sm font-extrabold leading-tight">
                              {dateParts.day}
                            </span>
                          </div>
                          <span className="rounded-md bg-black/55 px-2 py-0.5 font-mono text-[11px] text-white/95 backdrop-blur">
                            {event.code}
                          </span>
                        </div>
                      </div>

                      <div className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <Link to={`/events/${event.id}`} className="min-w-0">
                            <h3 className="line-clamp-2 text-base font-bold text-slate-900 transition-colors group-hover:text-[#f05537] dark:text-white">
                              {event.name}
                            </h3>
                          </Link>
                          {statusBadge(event)}
                        </div>

                        <dl className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                          <div className="flex items-center gap-2">
                            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <dd>{formatEventDate(event.starts_at)}</dd>
                          </div>
                          <div className="flex items-center gap-2">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#f05537]" />
                            <dd className="truncate">{event.venue}</dd>
                          </div>
                          <div className="flex items-center gap-2">
                            <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                            <dd>
                              {event.seats_available} / {event.total_seats} seats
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

                    <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/40">
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                          Tickets
                        </span>
                        <p className="text-base font-extrabold text-slate-900 dark:text-white">
                          {formatCurrency(event.ticket_price)}
                        </p>
                      </div>
                      <Link
                        to={`/events/${event.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#f05537] px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-[#d94429] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f05537]"
                      >
                        Buy Tickets
                        <ArrowRight className="h-3.5 w-3.5" />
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

      {/* Popular Venues & Organizers Spotlight with Thumbnails */}
      <section aria-label="Popular venues" className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              Popular Venues &amp; Organizers
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any venue to see upcoming events hosted there
            </p>
          </div>
          {venue ? (
            <button
              type="button"
              onClick={() => {
                setVenue("");
                setPage(1);
              }}
              className="text-xs font-semibold text-[#f05537] hover:underline"
            >
              Show all venues
            </button>
          ) : null}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURED_VENUES.map((v) => {
            const active = venue.toLowerCase() === v.name.toLowerCase();
            return (
              <button
                key={v.name}
                type="button"
                onClick={() => {
                  setVenue(active ? "" : v.name);
                  setPage(1);
                }}
                className={`flex items-center gap-3 overflow-hidden rounded-xl border p-2.5 text-left transition-all ${
                  active
                    ? "border-[#f05537] bg-[#fff1ee] dark:bg-orange-950/40"
                    : "border-slate-200 bg-white hover:border-[#f05537]/50 dark:border-slate-800 dark:bg-slate-900"
                }`}
              >
                <img
                  src={v.image}
                  alt={v.name}
                  className="h-12 w-12 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {v.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{v.tag}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Organizer Conversion Banner */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex sm:items-center sm:justify-between sm:p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="max-w-xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff1ee] px-3 py-1 text-xs font-bold text-[#f05537] dark:bg-orange-950/60 dark:text-orange-300">
            <Sparkles className="h-3.5 w-3.5" />
            Host With StagePass
          </span>
          <h2 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Sell tickets online &amp; reach thousands of attendees
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Set up your event page in minutes, manage live seat inventory, and accept UPI, cards,
            and netbanking via Razorpay.
          </p>
        </div>
        <div className="mt-4 shrink-0 sm:mt-0">
          <Link
            to={isAdmin ? "/admin/events" : "/admin/login"}
            className="inline-flex items-center gap-2 rounded-xl bg-[#f05537] px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-[#d94429]"
          >
            {isAdmin ? "Manage Events" : "Create Your Event"}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
