import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { CalendarDays, ExternalLink, MapPin, QrCode, Ticket } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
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
import { getCoverImageByKeywords } from "../../lib/eventMedia";
import { formatCurrency } from "../../lib/money";
import { cancelBooking, listMyBookings } from "./api";

type StatusFilter = "ALL" | "CONFIRMED" | "CANCELLED";

export function BookingsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [confirmTarget, setConfirmTarget] = useState<BookingItem | null>(null);
  const [passTarget, setPassTarget] = useState<BookingItem | null>(null);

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

  const filteredItems = useMemo(() => {
    if (!query.data) return [];
    if (statusFilter === "ALL") return query.data.items;
    return query.data.items.filter((b) => b.status === statusFilter);
  }, [query.data, statusFilter]);

  const totalPages = query.data ? Math.max(1, Math.ceil(query.data.total / query.data.page_size)) : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            My Bookings
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Access your digital entry passes and manage upcoming reservations.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {(["ALL", "CONFIRMED", "CANCELLED"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === tab
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              {tab === "ALL" ? "All" : tab === "CONFIRMED" ? "Confirmed" : "Cancelled"}
            </button>
          ))}
        </div>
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
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title={statusFilter === "ALL" ? "No bookings yet" : `No ${statusFilter.toLowerCase()} bookings`}
          description="Explore upcoming events and reserve your first seats."
          action={
            <Link
              to="/"
              className="inline-flex items-center justify-center rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Browse events
            </Link>
          }
        />
      ) : (
        <>
          <div className="space-y-4">
            {filteredItems.map((booking, index) => {
              const canCancel =
                booking.status === "CONFIRMED" && isFutureDate(booking.event_starts_at);
              return (
                <motion.article
                  key={booking.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: Math.min(index * 0.03, 0.15) }}
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm sm:flex-row dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="relative h-36 w-full shrink-0 overflow-hidden bg-slate-900 sm:h-auto sm:w-44">
                    <img
                      src={getCoverImageByKeywords(`${booking.event_name} ${booking.event_code}`)}
                      alt={booking.event_name}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex-1 space-y-2 p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        tone={
                          booking.status === "CONFIRMED"
                            ? "success"
                            : booking.status === "PENDING_PAYMENT"
                              ? "warning"
                              : "neutral"
                        }
                      >
                        {booking.status === "PENDING_PAYMENT" ? "Awaiting Payment" : booking.status}
                      </Badge>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {booking.event_code}
                      </span>
                    </div>

                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      <Link to={`/events/${booking.event_id}`} className="hover:text-indigo-600">
                        {booking.event_name}
                      </Link>
                    </h2>

                    <div className="flex flex-wrap gap-4 text-sm text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1.5">
                        <CalendarDays className="h-4 w-4 text-indigo-500" />
                        {formatEventDate(booking.event_starts_at)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-4 w-4 text-indigo-500" />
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

                  <div className="flex flex-col justify-between gap-3 border-t border-dashed border-slate-200 bg-slate-50/70 p-5 sm:w-64 sm:border-l sm:border-t-0 dark:border-slate-700 dark:bg-slate-800/40">
                    <div>
                      <p className="text-xs font-medium text-slate-500">
                        {booking.tickets} × {formatCurrency(booking.unit_price)}
                      </p>
                      <p className="text-xl font-extrabold text-slate-900 dark:text-white">
                        {formatCurrency(booking.total_price)}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {booking.status === "CONFIRMED" ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setPassTarget(booking)}
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          View Pass
                        </Button>
                      ) : null}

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
                  </div>
                </motion.article>
              );
            })}
          </div>

          {totalPages > 1 && query.data ? (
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
      )}

      <Modal
        open={passTarget !== null}
        onClose={() => setPassTarget(null)}
        title="Digital Entry Pass"
      >
        {passTarget ? (
          <div className="space-y-5 text-center">
            <div className="rounded-2xl border border-indigo-100 bg-gradient-to-b from-indigo-50/70 to-white p-5 dark:border-indigo-900 dark:from-indigo-950/40 dark:to-slate-900">
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                <Ticket className="h-4 w-4" />
                {passTarget.event_code}
              </div>
              <h3 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                {passTarget.event_name}
              </h3>
              <p className="text-xs text-slate-500">
                {formatEventDate(passTarget.event_starts_at)} · {passTarget.event_venue}
              </p>

              <div className="my-5 flex flex-col items-center gap-3">
                {(() => {
                  const passSearch = new URLSearchParams({
                    event: passTarget.event_name,
                    code: passTarget.event_code,
                    tickets: String(passTarget.tickets),
                    venue: passTarget.event_venue,
                    starts_at: passTarget.event_starts_at,
                    total: String(passTarget.total_price),
                  }).toString();
                  const passPath = `/pass/${passTarget.id}?${passSearch}`;
                  const passUrl =
                    typeof window !== "undefined"
                      ? `${window.location.origin}${passPath}`
                      : passPath;
                  return (
                    <>
                      <Link
                        to={passPath}
                        onClick={() => setPassTarget(null)}
                        aria-label="Digital pass verification matrix"
                        className="rounded-2xl border border-slate-200 bg-white p-3 shadow-inner transition hover:border-[#f05537]"
                        title="Open digital pass"
                      >
                        <QRCodeSVG value={passUrl} size={144} level="M" includeMargin />
                      </Link>
                      <Link
                        to={passPath}
                        onClick={() => setPassTarget(null)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#f05537] hover:underline"
                      >
                        Open Full Pass <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                    </>
                  );
                })()}
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-dashed border-slate-200 pt-4 text-left text-xs dark:border-slate-700">
                <div>
                  <span className="text-slate-500">Admits</span>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {passTarget.tickets} Guest(s)
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Total Paid</span>
                  <p className="font-bold text-slate-900 dark:text-white">
                    {formatCurrency(passTarget.total_price)}
                  </p>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-500">Booking Reference</span>
                  <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    {passTarget.id}
                  </p>
                </div>
              </div>
            </div>
            <Button className="w-full" onClick={() => setPassTarget(null)}>
              Done
            </Button>
          </div>
        ) : null}
      </Modal>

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
