import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ArrowLeft, CalendarDays, CheckCircle2, MapPin, Minus, Plus, ShieldCheck, Users } from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ErrorAlert } from "../../components/ui/ErrorAlert";
import { Skeleton } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/useToast";
import { ApiError } from "../../lib/api/client";
import { CATEGORY_THEMES } from "../../lib/categoryTheme";
import { formatEventDate } from "../../lib/date";
import { formatCurrency, multiplyMoney } from "../../lib/money";
import { bookTickets, getEventById } from "./api";

export function EventDetailPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [tickets, setTickets] = useState(1);
  const [bookingConfirmed, setBookingConfirmed] = useState(false);

  const eventQuery = useQuery({
    queryKey: ["event", id],
    queryFn: () => getEventById(id),
    enabled: Boolean(id),
  });

  const bookMutation = useMutation({
    mutationFn: (qty: number) => bookTickets(id, qty),
    onSuccess: (created) => {
      setBookingConfirmed(true);
      setTickets(1);
      showToast(`Booked ${created.tickets} ticket(s) for ${created.event_name}`);
      void queryClient.invalidateQueries({ queryKey: ["event", id] });
      void queryClient.invalidateQueries({ queryKey: ["events"] });
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
    },
  });

  if (eventQuery.isLoading) {
    return (
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (eventQuery.isError || !eventQuery.data) {
    return (
      <div className="space-y-4">
        <Link to="/" className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600">
          <ArrowLeft className="h-4 w-4" />
          Back to events
        </Link>
        <ErrorAlert
          message={
            eventQuery.error instanceof ApiError
              ? eventQuery.error.message
              : "Event could not be loaded."
          }
        />
      </div>
    );
  }

  const event = eventQuery.data;
  const theme = CATEGORY_THEMES[event.category];
  const CategoryIcon = theme.icon;
  const isSoldOut = event.status_hint === "SOLD_OUT";
  const isStarted = event.status_hint === "STARTED";
  const canBook = event.status_hint === "AVAILABLE" && event.seats_available >= 1;
  const maxSelectable = Math.max(1, event.seats_available);
  const clampedTickets = Math.min(Math.max(1, tickets), maxSelectable);
  const totalAmount = multiplyMoney(event.ticket_price, clampedTickets);
  const pctRemaining =
    event.total_seats > 0 ? Math.round((event.seats_available / event.total_seats) * 100) : 0;

  const disabledReason = isStarted
    ? "Booking closed: this event has already started."
    : isSoldOut
      ? "Booking unavailable: all seats are sold out."
      : undefined;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-6"
    >
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-500"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to events
      </Link>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className={`bg-gradient-to-r ${theme.gradient} p-6 text-white sm:p-8`}>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold backdrop-blur">
                <CategoryIcon className="h-3.5 w-3.5" />
                {event.category}
              </span>
              <span className="rounded-full bg-black/20 px-3 py-1 font-mono text-xs backdrop-blur">
                {event.code}
              </span>
              {isStarted ? (
                <Badge tone="neutral">Started</Badge>
              ) : isSoldOut ? (
                <Badge tone="danger">Sold out</Badge>
              ) : (
                <Badge tone="success">Available</Badge>
              )}
            </div>

            <h1 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
              {event.name}
            </h1>
          </div>

          <div className="space-y-6 p-6 sm:p-8">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <CalendarDays className="mt-0.5 h-5 w-5 text-indigo-600" />
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Date &amp; Time
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                    {formatEventDate(event.starts_at)}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <MapPin className="mt-0.5 h-5 w-5 text-indigo-600" />
                <div>
                  <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Venue
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                    {event.venue}
                  </dd>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4 sm:col-span-2 dark:bg-slate-800/60">
                <Users className="mt-0.5 h-5 w-5 text-indigo-600" />
                <div className="w-full">
                  <div className="flex items-center justify-between">
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Seat Availability
                    </dt>
                    <span className="text-xs font-medium text-slate-500">
                      {pctRemaining}% open
                    </span>
                  </div>
                  <dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                    {event.seats_available} of {event.total_seats} seats remaining
                  </dd>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className={`h-full rounded-full transition-all ${
                        isSoldOut
                          ? "bg-rose-500"
                          : event.seats_available <= 10
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      }`}
                      style={{ width: `${pctRemaining}%` }}
                    />
                  </div>
                </div>
              </div>
            </dl>
          </div>
        </section>

        <aside className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">Book Tickets</h2>
          <p className="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
            {formatCurrency(event.ticket_price)}{" "}
            <span className="text-sm font-normal text-slate-500">per ticket</span>
          </p>

          <div className="mt-6">
            <label
              htmlFor="ticket-quantity"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Quantity
            </label>
            <div className="mt-2 flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                aria-label="Decrease tickets"
                disabled={!canBook || clampedTickets <= 1}
                onClick={() => setTickets((t) => Math.max(1, t - 1))}
              >
                <Minus className="h-4 w-4" />
              </Button>
              <input
                id="ticket-quantity"
                type="number"
                min={1}
                max={maxSelectable}
                disabled={!canBook}
                value={clampedTickets}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  if (!Number.isNaN(parsed)) {
                    setTickets(Math.min(Math.max(1, parsed), maxSelectable));
                  }
                }}
                className="w-20 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-center text-sm font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <Button
                variant="secondary"
                size="sm"
                aria-label="Increase tickets"
                disabled={!canBook || clampedTickets >= maxSelectable}
                onClick={() => setTickets((t) => Math.min(maxSelectable, t + 1))}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>

            {canBook ? (
              <div className="mt-3 flex gap-2">
                {[1, 2, 4]
                  .filter((preset) => preset <= maxSelectable)
                  .map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setTickets(preset)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        clampedTickets === preset
                          ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-200"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {preset} {preset === 1 ? "seat" : "seats"}
                    </button>
                  ))}
              </div>
            ) : null}
          </div>

          <div className="mt-6 space-y-2 border-t border-slate-100 pt-4 text-sm dark:border-slate-800">
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>
                {clampedTickets} × {formatCurrency(event.ticket_price)}
              </span>
              <span>{formatCurrency(totalAmount)}</span>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>Convenience fee</span>
              <span className="font-medium text-emerald-600">$0.00</span>
            </div>
            <div className="flex items-center justify-between border-t border-dashed border-slate-200 pt-2 dark:border-slate-700">
              <span className="font-semibold text-slate-900 dark:text-white">Total Price</span>
              <span
                data-testid="live-total-price"
                className="text-xl font-extrabold text-slate-900 dark:text-white"
              >
                {formatCurrency(totalAmount)}
              </span>
            </div>
          </div>

          {bookMutation.isError ? (
            <div className="mt-4">
              <ErrorAlert
                message={
                  bookMutation.error instanceof ApiError
                    ? bookMutation.error.message
                    : "Could not complete booking."
                }
              />
            </div>
          ) : null}

          <div className="mt-6" title={disabledReason}>
            <Button
              className="w-full"
              size="lg"
              disabled={!canBook}
              isLoading={bookMutation.isPending}
              onClick={() => bookMutation.mutate(clampedTickets)}
            >
              {isStarted ? "Event Started" : isSoldOut ? "Sold Out" : "Book Tickets"}
            </Button>
          </div>

          {disabledReason ? (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{disabledReason}</p>
          ) : (
            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Instant confirmation &amp; locked ticket price
            </p>
          )}

          {bookingConfirmed ? (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-center text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
              <div className="flex items-center justify-center gap-1.5 font-semibold">
                <CheckCircle2 className="h-4 w-4" />
                Booking confirmed!
              </div>
              <Link to="/bookings" className="mt-1 inline-block font-semibold underline">
                View My Bookings &amp; Pass &rarr;
              </Link>
            </div>
          ) : null}
        </aside>
      </div>
    </motion.div>
  );
}
