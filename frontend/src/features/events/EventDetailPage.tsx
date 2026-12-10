import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, MapPin, Minus, Plus, Users } from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ErrorAlert } from "../../components/ui/ErrorAlert";
import { Skeleton } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/useToast";
import { ApiError } from "../../lib/api/client";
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
        <Skeleton className="h-6 w-32" />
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
  const isSoldOut = event.status_hint === "SOLD_OUT";
  const isStarted = event.status_hint === "STARTED";
  const canBook = event.status_hint === "AVAILABLE" && event.seats_available >= 1;
  const maxSelectable = Math.max(1, event.seats_available);
  const clampedTickets = Math.min(Math.max(1, tickets), maxSelectable);
  const totalAmount = multiplyMoney(event.ticket_price, clampedTickets);

  const disabledReason = isStarted
    ? "Booking closed: this event has already started."
    : isSoldOut
      ? "Booking unavailable: all seats are sold out."
      : undefined;

  return (
    <div className="space-y-6">
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-500"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to events
      </Link>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="info">{event.category}</Badge>
            <Badge tone="neutral">{event.code}</Badge>
            {isStarted ? (
              <Badge tone="neutral">Started</Badge>
            ) : isSoldOut ? (
              <Badge tone="danger">Sold out</Badge>
            ) : (
              <Badge tone="success">Available</Badge>
            )}
          </div>

          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {event.name}
          </h1>

          <dl className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
              <CalendarDays className="mt-0.5 h-5 w-5 text-indigo-600" />
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Date &amp; Time
                </dt>
                <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
                  {formatEventDate(event.starts_at)}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
              <MapPin className="mt-0.5 h-5 w-5 text-indigo-600" />
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Venue
                </dt>
                <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
                  {event.venue}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
              <Users className="mt-0.5 h-5 w-5 text-indigo-600" />
              <div>
                <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Seat Availability
                </dt>
                <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-white">
                  {event.seats_available} of {event.total_seats} seats remaining
                </dd>
              </div>
            </div>
          </dl>
        </section>

        <aside className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Book Tickets</h2>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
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
                className="w-20 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-center text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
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
          </div>

          <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
            <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
              Total Price
            </span>
            <span data-testid="live-total-price" className="text-xl font-bold text-slate-900 dark:text-white">
              {formatCurrency(totalAmount)}
            </span>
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
          ) : null}

          {bookingConfirmed ? (
            <p className="mt-4 text-center text-sm text-emerald-700 dark:text-emerald-300">
              Booking confirmed!{" "}
              <Link to="/bookings" className="font-semibold underline">
                View My Bookings
              </Link>
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
