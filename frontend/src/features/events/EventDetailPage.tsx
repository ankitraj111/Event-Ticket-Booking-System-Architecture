import { useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  MapPin,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Users,
  Zap,
} from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ErrorAlert } from "../../components/ui/ErrorAlert";
import { Skeleton } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/useToast";
import { ApiError } from "../../lib/api/client";
import type { RazorpayOrderResponse } from "../../lib/api/types";
import { CATEGORY_THEMES } from "../../lib/categoryTheme";
import { formatEventDate } from "../../lib/date";
import { getEventCoverImage } from "../../lib/eventMedia";
import { formatCurrency, multiplyMoney } from "../../lib/money";
import { useAuth } from "../auth/useAuth";
import { RazorpayCheckoutModal } from "../payments/RazorpayCheckoutModal";
import {
  cancelPendingRazorpayOrder,
  createRazorpayOrder,
  demoAuthorizeRazorpay,
  verifyRazorpayPayment,
} from "../payments/api";
import { loadRazorpayScript } from "../payments/razorpayCheckout";
import { getEventById } from "./api";

export function EventDetailPage() {
  const { id = "" } = useParams();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { user } = useAuth();
  const [tickets, setTickets] = useState(1);
  const [bookingConfirmed, setBookingConfirmed] = useState(false);
  const [sandboxOrder, setSandboxOrder] = useState<RazorpayOrderResponse | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const idempotencyKeyRef = useRef<string | null>(null);

  const eventQuery = useQuery({
    queryKey: ["event", id],
    queryFn: () => getEventById(id),
    enabled: Boolean(id),
  });

  const invalidateBookingQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ["event", id] });
    void queryClient.invalidateQueries({ queryKey: ["events"] });
    void queryClient.invalidateQueries({ queryKey: ["bookings"] });
  };

  const verifyMutation = useMutation({
    mutationFn: verifyRazorpayPayment,
    onSuccess: (confirmed) => {
      setSandboxOrder(null);
      setPaymentError(null);
      idempotencyKeyRef.current = null;
      setBookingConfirmed(true);
      setTickets(1);
      showToast(`Payment verified! Booked ${confirmed.tickets} ticket(s) for ${confirmed.event_name}`);
      invalidateBookingQueries();
    },
    onError: (err) => {
      setPaymentError(err instanceof ApiError ? err.message : "Payment verification failed.");
    },
  });

  const cancelOrderMutation = useMutation({
    mutationFn: (bookingId: string) => cancelPendingRazorpayOrder(bookingId),
    onSuccess: () => {
      setSandboxOrder(null);
      setPaymentError(null);
      idempotencyKeyRef.current = null;
      showToast("Payment cancelled and held seats released", "error");
      invalidateBookingQueries();
    },
    onError: (err) => {
      setSandboxOrder(null);
      setPaymentError(err instanceof ApiError ? err.message : "Unable to release held seats.");
      invalidateBookingQueries();
    },
  });

  const createOrderMutation = useMutation({
    mutationFn: async (qty: number) => {
      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : `idem_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      }
      return createRazorpayOrder(id, qty, idempotencyKeyRef.current);
    },
    onSuccess: async (order) => {
      setPaymentError(null);
      invalidateBookingQueries();

      if (order.mode === "live") {
        const loaded = await loadRazorpayScript();
        if (!loaded || !window.Razorpay) {
          setPaymentError("Unable to load Razorpay Checkout SDK. Releasing hold.");
          cancelOrderMutation.mutate(order.booking_id);
          return;
        }
        const rzp = new window.Razorpay({
          key: order.key_id,
          amount: order.amount_minor,
          currency: order.currency,
          name: "StagePass",
          description: order.event_name,
          order_id: order.order_id,
          prefill: {
            name: user?.name,
            email: user?.email,
          },
          theme: { color: "#4f46e5" },
          handler: (response) => {
            verifyMutation.mutate({
              booking_id: order.booking_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
          },
          modal: {
            ondismiss: () => {
              cancelOrderMutation.mutate(order.booking_id);
            },
          },
        });
        rzp.open();
        return;
      }

      setSandboxOrder(order);
    },
    onError: (err) => {
      idempotencyKeyRef.current = null;
      setPaymentError(err instanceof ApiError ? err.message : "Could not initiate Razorpay order.");
    },
  });

  const handleSimulatedPay = async (order: RazorpayOrderResponse) => {
    setPaymentError(null);
    try {
      const signed = await demoAuthorizeRazorpay(order.booking_id, order.order_id);
      verifyMutation.mutate({
        booking_id: order.booking_id,
        razorpay_order_id: signed.razorpay_order_id,
        razorpay_payment_id: signed.razorpay_payment_id,
        razorpay_signature: signed.razorpay_signature,
      });
    } catch (err) {
      setPaymentError(err instanceof ApiError ? err.message : "Simulated payment failed.");
    }
  };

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
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs font-medium text-slate-500">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-rose-600 hover:text-rose-500"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to events
        </Link>
        <span>/</span>
        <span>{event.category}</span>
        <span>/</span>
        <span className="truncate text-slate-800 dark:text-slate-200">{event.name}</span>
      </nav>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="relative h-56 overflow-hidden bg-slate-900 text-white sm:h-64">
            <img
              src={getEventCoverImage(event)}
              alt={event.name}
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/55 to-black/25" />
            <div className="absolute inset-0 flex flex-col justify-between p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1 text-xs font-semibold backdrop-blur">
                  <CategoryIcon className="h-3.5 w-3.5" />
                  {event.category}
                </span>
                <span className="rounded-full bg-black/45 px-3 py-1 font-mono text-xs backdrop-blur">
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

              <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                {event.name}
              </h1>
            </div>
          </div>

          <div className="space-y-6 p-6 sm:p-8">
            <dl className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <CalendarDays className="mt-0.5 h-5 w-5 text-rose-600" />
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
                <MapPin className="mt-0.5 h-5 w-5 text-rose-600" />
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
                <Users className="mt-0.5 h-5 w-5 text-rose-600" />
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

            <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Event Highlights &amp; Guarantees
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
                  <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Digital QR Pass
                    </p>
                    <p className="text-[11px] text-slate-500">Instant entry pass after payment</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
                  <Zap className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      10-Min Seat Hold
                    </p>
                    <p className="text-[11px] text-slate-500">Reserved exclusively during checkout</p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
                  <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Easy Cancellation
                    </p>
                    <p className="text-[11px] text-slate-500">Cancel anytime before event start</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <aside className="h-fit rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:sticky lg:top-24 dark:border-slate-800 dark:bg-slate-900">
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
              <span className="font-medium text-emerald-600">{formatCurrency("0.00")}</span>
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

          {paymentError && !sandboxOrder ? (
            <div className="mt-4">
              <ErrorAlert message={paymentError} />
            </div>
          ) : null}

          <div className="mt-6" title={disabledReason}>
            <Button
              className="w-full bg-[#f05537] text-white hover:bg-[#d94429] focus-visible:ring-[#f05537]"
              size="lg"
              disabled={!canBook}
              isLoading={createOrderMutation.isPending}
              onClick={() => {
                setBookingConfirmed(false);
                createOrderMutation.mutate(clampedTickets);
              }}
            >
              {isStarted ? "Event Started" : isSoldOut ? "Sold Out" : "Book Tickets"}
            </Button>
          </div>

          {disabledReason ? (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{disabledReason}</p>
          ) : (
            <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              Secured by Razorpay · UPI, Cards &amp; Netbanking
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

      <RazorpayCheckoutModal
        order={sandboxOrder}
        isSubmitting={verifyMutation.isPending || cancelOrderMutation.isPending}
        error={paymentError}
        onConfirmPay={handleSimulatedPay}
        onCancelCheckout={(order) => cancelOrderMutation.mutate(order.booking_id)}
      />
    </motion.div>
  );
}
