import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Map, MapPin } from "lucide-react";
import { EventCard } from "../../components/EventCard";

const EventMap = lazy(() =>
  import("../../components/EventMap").then((m) => ({ default: m.EventMap })),
);
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorAlert } from "../../components/ui/ErrorAlert";
import { Skeleton } from "../../components/ui/Skeleton";
import { ApiError } from "../../lib/api/client";
import { ALL_EVENT_CATEGORIES, citySlugToName, GLOBAL_CITIES } from "../../lib/eventMedia";
import { discoverPublicEvents } from "./api";
import { useCityFilter } from "./useCityFilter";

function resolveDateRange(
  preset: "all" | "today" | "tomorrow" | "weekend" | "custom",
  customFrom: string,
  customTo: string
): { date_from?: string; date_to?: string } {
  const now = new Date();
  if (preset === "today") {
    const end = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    return { date_from: now.toISOString(), date_to: end.toISOString() };
  }
  if (preset === "tomorrow") {
    const start = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const end = new Date(now.getTime() + 48 * 60 * 60 * 1000);
    return { date_from: start.toISOString(), date_to: end.toISOString() };
  }
  if (preset === "weekend") {
    const end = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    return { date_from: now.toISOString(), date_to: end.toISOString() };
  }
  if (preset === "custom") {
    return {
      date_from: customFrom ? new Date(customFrom).toISOString() : undefined,
      date_to: customTo ? new Date(customTo).toISOString() : undefined,
    };
  }
  return {};
}

export function CityEventsPage() {
  const { city: citySlug = "mumbai" } = useParams();
  const cityName = useMemo(() => citySlugToName(citySlug), [citySlug]);
  const cityMeta = useMemo(
    () =>
      GLOBAL_CITIES.find((c) => c.city.toLowerCase() === cityName.toLowerCase()) ??
      GLOBAL_CITIES[0],
    [cityName]
  );

  const { setSelectedCity } = useCityFilter();
  const [datePreset, setDatePreset] = useState<"all" | "today" | "tomorrow" | "weekend" | "custom">(
    "all"
  );
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [eventType, setEventType] = useState("");
  const [priceType, setPriceType] = useState<"all" | "free" | "paid">("all");
  const [sort, setSort] = useState<"popular" | "date" | "price">("popular");
  const [showMap, setShowMap] = useState(false);

  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSelectedCity(cityName);
    document.title = `Events in ${cityName} | StagePass`;
  }, [cityName, setSelectedCity]);

  const dateBounds = useMemo(
    () => resolveDateRange(datePreset, customFrom, customTo),
    [datePreset, customFrom, customTo]
  );

  const infiniteQuery = useInfiniteQuery({
    queryKey: [
      "city-events",
      cityName,
      eventType,
      priceType,
      sort,
      dateBounds.date_from,
      dateBounds.date_to,
    ],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      discoverPublicEvents({
        city: cityName,
        event_type: eventType || undefined,
        is_free: priceType === "free" ? true : priceType === "paid" ? false : undefined,
        date_from: dateBounds.date_from,
        date_to: dateBounds.date_to,
        sort,
        page: pageParam,
        page_size: 6,
      }),
    getNextPageParam: (lastPage) => {
      const loaded = lastPage.page * lastPage.page_size;
      return loaded < lastPage.total ? lastPage.page + 1 : undefined;
    },
  });

  useEffect(() => {
    const target = loadMoreRef.current;
    if (!target || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && infiniteQuery.hasNextPage && !infiniteQuery.isFetchingNextPage) {
          infiniteQuery.fetchNextPage();
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [infiniteQuery]);

  const allItems = useMemo(
    () => infiniteQuery.data?.pages.flatMap((p) => p.items) ?? [],
    [infiniteQuery.data]
  );
  const totalCount = infiniteQuery.data?.pages[0]?.total ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/"
          onClick={() => setSelectedCity("")}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#f05537] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          All Global Cities
        </Link>

        <Button variant="secondary" size="sm" onClick={() => setShowMap((v) => !v)}>
          <Map className="h-4 w-4 text-[#f05537]" />
          {showMap ? "Hide Map" : "Show Map"}
        </Button>
      </div>

      {/* City Hero Header */}
      <section className="relative overflow-hidden rounded-3xl bg-slate-900 text-white shadow-lg">
        <img
          src={cityMeta.image}
          alt={cityName}
          className="h-44 w-full object-cover opacity-55 sm:h-52"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-950/75 to-transparent" />
        <div className="absolute inset-0 flex flex-col justify-center p-6 sm:p-8">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold backdrop-blur">
            <MapPin className="h-3.5 w-3.5 text-[#f05537]" />
            {cityMeta.country}
          </span>
          <h1 className="mt-2 font-['Poppins',sans-serif] text-3xl font-extrabold sm:text-4xl">
            Events in {cityName}
          </h1>
          <p className="mt-1 text-sm text-slate-200">
            {totalCount} curated live events, workshops, and meetups happening around {cityName}
          </p>
        </div>
      </section>

      {/* City Filters Bar */}
      <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 font-bold text-slate-500">
            <CalendarDays className="h-3.5 w-3.5" />
            Date:
          </span>
          {(
            [
              { id: "all", label: "All Dates" },
              { id: "today", label: "Today" },
              { id: "tomorrow", label: "Tomorrow" },
              { id: "weekend", label: "This Weekend" },
              { id: "custom", label: "Custom" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setDatePreset(item.id)}
              className={`rounded-full px-3 py-1.5 font-semibold transition-colors ${
                datePreset === item.id
                  ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
              }`}
            >
              {item.label}
            </button>
          ))}

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {(
              [
                { id: "all", label: "All Prices" },
                { id: "free", label: "Free" },
                { id: "paid", label: "Paid" },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPriceType(p.id)}
                className={`rounded-full px-3 py-1.5 font-semibold transition-colors ${
                  priceType === p.id
                    ? "bg-[#f05537] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                }`}
              >
                {p.label}
              </button>
            ))}

            <select
              aria-label="Sort city events"
              value={sort}
              onChange={(e) => setSort(e.target.value as "popular" | "date" | "price")}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            >
              <option value="popular">Popularity</option>
              <option value="date">Date</option>
              <option value="price">Price</option>
            </select>
          </div>
        </div>

        {datePreset === "custom" ? (
          <div className="grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 dark:border-slate-800">
            <input
              type="datetime-local"
              aria-label="Custom date from"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="datetime-local"
              aria-label="Custom date to"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        ) : null}

        <div className="flex gap-2 overflow-x-auto pt-1">
          <button
            type="button"
            onClick={() => setEventType("")}
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
              eventType === ""
                ? "bg-violet-600 text-white"
                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
            }`}
          >
            All Categories
          </button>
          {ALL_EVENT_CATEGORIES.map((cat) => (
            <button
              key={cat.queryType}
              type="button"
              onClick={() => setEventType(eventType === cat.queryType ? "" : cat.queryType)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                eventType === cat.queryType
                  ? "bg-violet-600 text-white"
                  : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </section>

      {showMap && allItems.length > 0 ? (
        <Suspense fallback={<div className="h-80 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />}>
          <EventMap
            events={allItems}
            center={[cityMeta.latitude, cityMeta.longitude]}
            zoom={12}
            heightClass="h-80"
          />
        </Suspense>
      ) : null}

      {infiniteQuery.isError ? (
        <ErrorAlert
          message={
            infiniteQuery.error instanceof ApiError
              ? infiniteQuery.error.message
              : "Could not load events for this city."
          }
        />
      ) : null}

      {infiniteQuery.isLoading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-80 rounded-2xl" />
          ))}
        </div>
      ) : allItems.length === 0 ? (
        <EmptyState
          title={`No matching events in ${cityName}`}
          description="Try clearing date or category filters to explore everything happening here."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setDatePreset("all");
                setEventType("");
                setPriceType("all");
              }}
            >
              Reset City Filters
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {allItems.map((ev, idx) => (
              <EventCard key={ev.id} event={ev} index={idx} />
            ))}
          </div>

          <div ref={loadMoreRef} className="flex justify-center pt-2">
            {infiniteQuery.hasNextPage ? (
              <Button
                variant="secondary"
                isLoading={infiniteQuery.isFetchingNextPage}
                onClick={() => infiniteQuery.fetchNextPage()}
              >
                Load More Events
              </Button>
            ) : (
              <p className="text-xs font-medium text-slate-400">
                You&apos;ve reached the end of {cityName}&apos;s listings.
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
