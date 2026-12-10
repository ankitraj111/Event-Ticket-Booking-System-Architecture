import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, MapPin } from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorAlert } from "../../components/ui/ErrorAlert";
import { Modal } from "../../components/ui/Modal";
import { Skeleton } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/useToast";
import { ApiError } from "../../lib/api/client";
import type { BookingItem } from "../../lib/api/types";
import { formatEventDate, isFutureDate } from "../../lib/date";
import { formatCurrency } from "../../lib/money";
import { cancelBooking, listMyBookings } from "./api";

export function BookingsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [page, setPage] = useState(1);
  const [confirmTarget, setConfirmTarget] = useState<BookingItem | null>(null);

  const query = useQuery({
    queryKey: ["bookings", { page }],
    queryFn: () => listMyBookings(page, 10),
  });

  const cancelMutation = useMutation({
    mutationFn: (bookingId: string) => cancelBooking(bookingId),
    onSuccess: (updated) => {
      setConfirmTarget(null);
      showToast(`Cancelled booking for ${updated.event_name}`);
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      void queryClient.invalidateQueries({ queryKey: ["events"] });
      void queryClient.invalidateQueries({ queryKey: ["event", updated.event_id] });
    },
  });

  const totalPages = query.data ? Math.max(1, Math.ceil(query.data.total / query.data.page_size)) : 1;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          My Bookings
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Review your confirmed and cancelled ticket reservations.
        </p>
      </div>

      {query.isError ? (
        <ErrorAlert
          message={
            query.error instanceof ApiError
              ? query.error.message
              : "Failed to load your bookings."
          }
        />
      ) : null}

      {query.isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
            >
              <Skeleton className="h-5 w-40" />
              <Skeleton className="h-4 w-64" />
            </div>
          ))}
        </div>
      ) : query.data && query.data.items.length === 0 ? (
        <EmptyState
          title="No bookings yet"
          description="Explore upcoming events and reserve your first seats."
          action={
            <Link
              to="/"
              className="inline-flex items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Browse events
            </Link>
          }
        />
      ) : query.data ? (
        <>
          <div className="space-y-4">
            {query.data.items.map((booking) => {
              const canCancel =
                booking.status === "CONFIRMED" && isFutureDate(booking.event_starts_at);
              return (
                <article
                  key={booking.id}
                  className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={booking.status === "CONFIRMED" ? "success" : "neutral"}>
                        {booking.status}
                      </Badge>
                      <span className="text-xs font-mono text-slate-500">
                        {booking.event_code}
                      </span>
                    </div>

                    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                      <Link to={`/events/${booking.event_id}`} className="hover:underline">
                        {booking.event_name}
                      </Link>
                    </h2>

                    <div className="flex flex-wrap gap-4 text-sm text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="h-4 w-4 text-slate-400" />
                        {formatEventDate(booking.event_starts_at)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-slate-400" />
                        {booking.event_venue}
                      </span>
                    </div>

                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Booked {formatEventDate(booking.booked_at)}
                      {booking.cancelled_at
                        ? ` · Cancelled ${formatEventDate(booking.cancelled_at)}`
                        : ""}
                    </p>
                  </div>

                  <div className="flex flex-col items-start gap-3 sm:items-end">
                    <div className="text-left sm:text-right">
                      <p className="text-sm text-slate-600 dark:text-slate-300">
                        {booking.tickets} × {formatCurrency(booking.unit_price)}
                      </p>
                      <p className="text-lg font-bold text-slate-900 dark:text-white">
                        {formatCurrency(booking.total_price)}
                      </p>
                    </div>

                    {canCancel ? (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          cancelMutation.reset();
                          setConfirmTarget(booking);
                        }}
                      >
                        Cancel Booking
                      </Button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>

          {totalPages > 1 ? (
            <nav
              aria-label="Bookings pagination"
              className="flex items-center justify-between border-t border-slate-200 pt-4 dark:border-slate-800"
            >
              <span className="text-sm text-slate-600 dark:text-slate-400">
                Page {query.data.page} of {totalPages}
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

      <Modal
        open={confirmTarget !== null}
        onClose={() => setConfirmTarget(null)}
        title="Cancel Booking"
      >
        {confirmTarget ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Are you sure you want to cancel your {confirmTarget.tickets} ticket(s) for{" "}
              <strong className="text-slate-900 dark:text-white">
                {confirmTarget.event_name}
              </strong>
              ? Your seats will be released immediately.
            </p>

            {cancelMutation.isError ? (
              <ErrorAlert
                message={
                  cancelMutation.error instanceof ApiError
                    ? cancelMutation.error.message
                    : "Unable to cancel booking."
                }
              />
            ) : null}

            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirmTarget(null)}>
                Keep Booking
              </Button>
              <Button
                variant="danger"
                isLoading={cancelMutation.isPending}
                onClick={() => cancelMutation.mutate(confirmTarget.id)}
              >
                Confirm Cancel
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
