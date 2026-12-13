import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CalendarDays,
  Flame,
  Globe2,
  MapPin,
  Search,
  Sparkles,
  Ticket,
} from "lucide-react";
import { EventCard } from "../../components/EventCard";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorAlert } from "../../components/ui/ErrorAlert";
import { Skeleton } from "../../components/ui/Skeleton";
import { ApiError } from "../../lib/api/client";
import {
  ALL_EVENT_CATEGORIES,
  cityNameToSlug,
  GLOBAL_CITIES,
} from "../../lib/eventMedia";
import { useAuth } from "../auth/useAuth";
import { discoverPublicEvents, listDiscoveryCities } from "./api";
import { useCityFilter } from "./useCityFilter";

const POPULAR_CITY_CHIPS = [
  "Mumbai",
  "Delhi",
  "Bangalore",
  "New York",
  "London",
  "Dubai",
  "Singapore",
];

function toIsoWindow(mode: "all" | "tonight" | "tomorrow" | "weekend"): {
  date_from?: string;
  date_to?: string;
} {
  if (mode === "all") return {};
  const now = new Date();
  if (mode === "tonight") {
    const end = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    return { date_from: now.toISOString(), date_to: end.toISOString() };
  }
  if (mode === "tomorrow") {
    const start = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const end = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    return { date_from: start.toISOString(), date_to: end.toISOString() };
  }
  const end = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  return { date_from: now.toISOString(), date_to: end.toISOString() };
}

export function EventsPage() {
  const { isAdmin } = useAuth();
  const { selectedCity, setSelectedCity, navQuery, setNavQuery } = useCityFilter();
  const [heroSearch, setHeroSearch] = useState(navQuery);
  const [activeType, setActiveType] = useState("");
  const [dateWindow, setDateWindow] = useState<"all" | "tonight" | "tomorrow" | "weekend">("all");
  const [sort, setSort] = useState<"popular" | "date" | "price">("popular");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setHeroSearch(navQuery);
    setPage(1);
  }, [navQuery]);

  const dateBounds = useMemo(() => toIsoWindow(dateWindow), [dateWindow]);

  const filterParams = useMemo(
    () => ({
      q: heroSearch,
      city: selectedCity,
      event_type: activeType || undefined,
      is_free: activeType === "Free Events" ? true : undefined,
      date_from: dateBounds.date_from,
      date_to: dateBounds.date_to,
      sort,
      page,
      page_size: 9,
    }),
    [heroSearch, selectedCity, activeType, dateBounds, sort, page]
  );

  const query = useQuery({
    queryKey: ["public-events", filterParams],
    queryFn: () => discoverPublicEvents(filterParams),
  });

  const citiesQuery = useQuery({
    queryKey: ["discovery-cities"],
    queryFn: listDiscoveryCities,
    staleTime: 60_000,
  });

  const hasFilters = Boolean(
    heroSearch.trim() || selectedCity || activeType || dateWindow !== "all" || sort !== "popular"
  );

  const resetFilters = () => {
    setHeroSearch("");
    setNavQuery("");
    setSelectedCity("");
    setActiveType("");
    setDateWindow("all");
    setSort("popular");
    setPage(1);
  };

  const citiesByCountry = useMemo(() => {
    const counts = new Map(
      (citiesQuery.data ?? []).map((c) => [c.city.toLowerCase(), c.event_count])
    );
    const groups = new Map<string, Array<{ city: string; slug: string; count: number }>>();
    for (const item of GLOBAL_CITIES) {
      const list = groups.get(item.country) ?? [];
      list.push({
        city: item.city,
        slug: item.slug,
        count: counts.get(item.city.toLowerCase()) ?? 5,
      });
      groups.set(item.country, list);
    }
    return Array.from(groups.entries());
  }, [citiesQuery.data]);

  const totalPages = query.data ? Math.max(1, Math.ceil(query.data.total / query.data.page_size)) : 1;

  return (
    <div className="space-y-10">
      {/* Energetic Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-[#2a0f18] to-[#1e1035] p-6 text-white shadow-xl sm:p-10">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#f05537]/25 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/4 h-72 w-72 rounded-full bg-violet-600/25 blur-3xl" />

        <div className="relative max-w-4xl space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-bold text-orange-200 backdrop-blur">
            <Flame className="h-3.5 w-3.5 text-[#f05537]" />
            Something amazing is happening near you tonight
          </div>

          <h1 className="font-['Poppins',sans-serif] text-3xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            Live. Don&apos;t just exist.
          </h1>
          <p className="max-w-2xl text-sm text-slate-200 sm:text-base">
            Discover live concerts, stand-up comedy, rooftop raves, gourmet food festivals, sports
            finals, and tech meetups across{" "}
            <strong className="text-white">12 global cities</strong>.
          </p>

          {/* Search + City + Date Bar */}
          <div
            aria-label="Search and filter events"
            className="grid gap-2.5 rounded-2xl border border-white/15 bg-white p-2.5 text-slate-900 shadow-lg sm:grid-cols-12 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <div className="relative sm:col-span-5">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                type="search"
                aria-label="Search by event name"
                placeholder="Search events, venues, organizers..."
                value={heroSearch}
                onChange={(e) => {
                  setHeroSearch(e.target.value);
                  setNavQuery(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 focus:border-[#f05537] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>

            <div className="relative sm:col-span-3">
              <MapPin className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#f05537]" />
              <select
                aria-label="Filter by city"
                value={selectedCity}
                onChange={(e) => {
                  setSelectedCity(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm font-medium text-slate-900 focus:border-[#f05537] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">All 12 Cities</option>
                {GLOBAL_CITIES.map((c) => (
                  <option key={c.slug} value={c.city}>
                    {c.city}
                  </option>
                ))}
              </select>
            </div>

            <div className="relative sm:col-span-4">
              <CalendarDays className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-violet-600" />
              <select
                aria-label="Date filter"
                value={dateWindow}
                onChange={(e) => {
                  setDateWindow(e.target.value as "all" | "tonight" | "tomorrow" | "weekend");
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm font-medium text-slate-900 focus:border-[#f05537] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="all">Any Upcoming Date</option>
                <option value="tonight">Tonight (Next 24h)</option>
                <option value="tomorrow">Tomorrow</option>
                <option value="weekend">This Week</option>
              </select>
            </div>
          </div>

          {/* Popular City Chips */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold text-slate-300">Popular cities:</span>
            {POPULAR_CITY_CHIPS.map((cityName) => (
              <Link
                key={cityName}
                to={`/${cityNameToSlug(cityName)}`}
                className="rounded-full border border-white/20 bg-white/10 px-3 py-1 font-semibold text-white backdrop-blur transition-colors hover:border-[#f05537] hover:bg-[#f05537]"
              >
                {cityName}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 12 Category Chips Row with Icons */}
      <section aria-label="Browse by category" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-['Poppins',sans-serif] text-lg font-bold text-slate-900 dark:text-white">
            Explore by Category
          </h2>
          {activeType ? (
            <button
              type="button"
              onClick={() => {
                setActiveType("");
                setPage(1);
              }}
              className="text-xs font-bold text-[#f05537] hover:underline"
            >
              Show all categories
            </button>
          ) : null}
        </div>
        <div
          className="flex gap-2.5 overflow-x-auto pb-2"
          role="group"
          aria-label="Category filter"
        >
          <button
            type="button"
            aria-pressed={activeType === ""}
            onClick={() => {
              setActiveType("");
              setPage(1);
            }}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-bold transition-all ${
              activeType === ""
                ? "border-transparent bg-gradient-to-r from-[#f05537] to-violet-600 text-white shadow-sm"
                : "border-slate-200 bg-white text-slate-700 hover:border-[#f05537] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            All Events
          </button>

          {ALL_EVENT_CATEGORIES.map((cat) => {
            const active = activeType === cat.queryType;
            const Icon = cat.icon;
            return (
              <button
                key={cat.label}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setActiveType(active ? "" : cat.queryType);
                  setPage(1);
                }}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-bold transition-all ${
                  active
                    ? "border-transparent bg-gradient-to-r from-[#f05537] to-violet-600 text-white shadow-sm"
                    : "border-slate-200 bg-white text-slate-700 hover:border-[#f05537] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {cat.label}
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

      {/* Trending Events Grid */}
      <section aria-label="Trending events" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-['Poppins',sans-serif] text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              {selectedCity
                ? `Trending in ${selectedCity}`
                : activeType
                  ? `Trending ${activeType}`
                  : "Trending Events"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {query.data
                ? `${query.data.total} live experiences curated across categories`
                : "Finding best events near you"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <select
              aria-label="Sort events"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as "popular" | "date" | "price");
                setPage(1);
              }}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              <option value="popular">Most Popular</option>
              <option value="date">Soonest Date</option>
              <option value="price">Lowest Price</option>
            </select>
            {hasFilters ? (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                Reset
              </Button>
            ) : null}
          </div>
        </div>

        {query.isLoading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Loading events">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
              >
                <Skeleton className="aspect-[16/9] w-full rounded-none" />
                <div className="space-y-3 p-4">
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                  <Skeleton className="h-9 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : query.data && query.data.items.length === 0 ? (
          <EmptyState
            title="No events match those filters"
            description="Try expanding your date window, picking another city, or clearing active filters."
            action={
              <Button variant="secondary" onClick={resetFilters}>
                Show All Events
              </Button>
            }
          />
        ) : query.data ? (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {query.data.items.map((event, index) => (
                <EventCard key={event.id} event={event} index={index} />
              ))}
            </div>

            {totalPages > 1 ? (
              <nav
                aria-label="Events pagination"
                className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800"
              >
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Page {query.data.page} of {totalPages} ({query.data.total} total events)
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

      {/* Explore Events Across the Globe */}
      <section
        aria-label="Explore events across the globe"
        className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#f05537]">
              <Globe2 className="h-4 w-4" />
              Global Discovery
            </span>
            <h2 className="mt-1 font-['Poppins',sans-serif] text-2xl font-extrabold text-slate-900 dark:text-white">
              Explore Events Across the Globe
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Jump into any city hub for interactive venue maps &amp; local passes
          </p>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {citiesByCountry.flatMap(([country, cityList]) =>
            cityList.map((item) => {
              const cityImageMap: Record<string, string> = {
                mumbai: "/images/party.jpg",
                delhi: "/images/concert.jpg",
                bangalore: "/images/conference.jpg",
                ahmedabad: "/images/food.jpg",
                "new-york": "/images/comedy.jpg",
                london: "/images/theatre.jpg",
                dubai: "/images/other.jpg",
                singapore: "/images/art.jpg",
                sydney: "/images/sports.jpg",
                berlin: "/images/party.jpg",
                paris: "/images/workshop.jpg",
                toronto: "/images/kids.jpg",
              };
              const cityImg = cityImageMap[item.slug] ?? "/images/concert.jpg";
              return (
                <Link
                  key={item.slug}
                  to={`/${item.slug}`}
                  className="group relative flex h-36 overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#f05537] hover:shadow-md dark:border-slate-800"
                >
                  <img
                    src={cityImg}
                    alt={`${item.city}, ${country}`}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-4 text-white">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-orange-300">
                        {country}
                      </p>
                      <h3 className="flex items-center gap-1 font-['Poppins',sans-serif] text-base font-extrabold">
                        <MapPin className="h-3.5 w-3.5 text-[#f05537]" />
                        {item.city}
                      </h3>
                    </div>
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-bold backdrop-blur-sm">
                      {item.count} events
                    </span>
                  </div>
                </Link>
              );
            }),
          )}
        </div>
      </section>

      {/* Do You Host Events? CTA Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#f05537] via-rose-600 to-violet-700 p-6 text-white shadow-lg sm:flex sm:items-center sm:justify-between sm:p-10">
        <div className="max-w-xl space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur">
            <Ticket className="h-3.5 w-3.5" />
            Do You Host Events?
          </span>
          <h2 className="font-['Poppins',sans-serif] text-2xl font-extrabold sm:text-3xl">
            Create, promote &amp; sell out your next event
          </h2>
          <p className="text-sm text-rose-100">
            Launch your event page in minutes, accept instant Razorpay payments, and manage seat
            capacity with zero overselling.
          </p>
        </div>
        <div className="mt-5 flex flex-wrap gap-3 sm:mt-0">
          <Link
            to={isAdmin ? "/admin/events" : "/admin/login"}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-extrabold text-slate-900 shadow-sm transition-transform hover:-translate-y-0.5"
          >
            {isAdmin ? "Manage Events" : "Create Event"}
            <ArrowRight className="h-4 w-4 text-[#f05537]" />
          </Link>
        </div>
      </section>
    </div>
  );
}
