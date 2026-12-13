import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import confetti from "canvas-confetti";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  CalendarDays,
  CalendarPlus,
  CheckCircle2,
  Heart,
  MapPin,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  Share2,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import { EventCard } from "../../components/EventCard";
import { EventMap } from "../../components/EventMap";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ErrorAlert } from "../../components/ui/ErrorAlert";
import { EventImage } from "../../components/ui/EventImage";
import { Skeleton } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/useToast";
import { ApiError } from "../../lib/api/client";
import type { PublicEventDetailResponse, RazorpayOrderResponse } from "../../lib/api/types";
import { CATEGORY_THEMES } from "../../lib/categoryTheme";
import { formatEventDate } from "../../lib/date";
import {
  cityNameToSlug,
  downloadCalendarIcs,
  getEventGallery,
} from "../../lib/eventMedia";
import { formatCurrency, formatTicketPriceLabel, isFreePrice, multiplyMoney } from "../../lib/money";
import { useAuth } from "../auth/useAuth";
import { RazorpayCheckoutModal } from "../payments/RazorpayCheckoutModal";
import {
  cancelPendingRazorpayOrder,
  createRazorpayOrder,
  demoAuthorizeRazorpay,
  verifyRazorpayPayment,
} from "../payments/api";
import { loadRazorpayScript } from "../payments/razorpayCheckout";
import { bookTickets, getEventById, getPublicEventDetail, toggleEventInterest } from "./api";

export function EventDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [tickets, setTickets] = useState(1);
  const [bookingConfirmed, setBookingConfirmed] = useState(false);
  const [sandboxOrder, setSandboxOrder] = useState<RazorpayOrderResponse | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [interested, setInterested] = useState(false);
  const [interestedDelta, setInterestedDelta] = useState(0);
  const [followingOrg, setFollowingOrg] = useState(false);
  const idempotencyKeyRef = useRef<string | null>(null);

  const detailQuery = useQuery<PublicEventDetailResponse>({
    queryKey: ["public-event-detail", id],
    queryFn: async () => {
      try {
        return await getPublicEventDetail(id);
      } catch (err) {
        if (user) {
          const fallbackEvent = await getEventById(id);
          return { event: fallbackEvent, similar_events: [] };
        }
        throw err;
      }
    },
    enabled: Boolean(id),
  });

  const event = detailQuery.data?.event;
  const similarEvents = detailQuery.data?.similar_events ?? [];

  useEffect(() => {
    setActivePhotoIdx(0);
    setInterested(false);
    setInterestedDelta(0);
    if (event) {
      document.title = `${event.name} | StagePass`;
      if (!isFreePrice(event.ticket_price)) {
        void loadRazorpayScript();
      }
    }
  }, [event]);

  const invalidateBookingQueries = () => {
    void queryClient.invalidateQueries({ queryKey: ["public-event-detail", id] });
    void queryClient.invalidateQueries({ queryKey: ["public-events"] });
    void queryClient.invalidateQueries({ queryKey: ["events"] });
    void queryClient.invalidateQueries({ queryKey: ["bookings"] });
  };

  const triggerConfetti = () => {
    try {
      const testCanvas = document.createElement("canvas");
      if (!testCanvas.getContext?.("2d")) return;
      void confetti({
        particleCount: 90,
        spread: 75,
        origin: { y: 0.6 },
      });
    } catch {
      // Ignore in headless/jsdom test environments without canvas
    }
  };

  const verifyMutation = useMutation({
    mutationFn: verifyRazorpayPayment,
    onSuccess: (confirmed) => {
      setSandboxOrder(null);
      setPaymentError(null);
      idempotencyKeyRef.current = null;
      setBookingConfirmed(true);
      setTickets(1);
      triggerConfetti();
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
      idempotencyKeyRef.current = null;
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
          theme: { color: "#f05537" },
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

  const freeBookMutation = useMutation({
    mutationFn: (qty: number) => bookTickets(id, qty),
    onSuccess: (confirmed) => {
      setPaymentError(null);
      setBookingConfirmed(true);
      triggerConfetti();
      showToast(`Confirmed! Booked ${confirmed.tickets} free ticket(s) for ${confirmed.event_name}`);
      invalidateBookingQueries();
    },
    onError: (err) => {
      setPaymentError(err instanceof ApiError ? err.message : "Could not complete free booking.");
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

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
        <Skeleton className="h-56 w-full rounded-xl" />
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (detailQuery.isError || !event) {
    return (
      <div className="space-y-4">
        <Link to="/" className="inline-flex items-center gap-1 text-sm font-medium text-[#f05537]">
          <ArrowLeft className="h-4 w-4" />
          Back to events
        </Link>
        <ErrorAlert
          message={
            detailQuery.error instanceof ApiError
              ? detailQuery.error.message
              : "Event could not be loaded."
          }
        />
      </div>
    );
  }

  const theme = CATEGORY_THEMES[event.category];
  const CategoryIcon = theme.icon;
  const gallery = getEventGallery(event);
  const currency = event.currency ?? "INR";
  const isSoldOut = event.status_hint === "SOLD_OUT";
  const isStarted = event.status_hint === "STARTED";
  const canBook = event.status_hint === "AVAILABLE" && event.seats_available >= 1;
  const maxSelectable = Math.max(1, event.seats_available);
  const clampedTickets = Math.min(Math.max(1, tickets), maxSelectable);
  const totalAmount = multiplyMoney(event.ticket_price, clampedTickets);
  const free = isFreePrice(event.ticket_price);
  const pctRemaining =
    event.total_seats > 0 ? Math.round((event.seats_available / event.total_seats) * 100) : 0;
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const displayInterested = (event.interested_count ?? 120) + interestedDelta;
  const tagsList = (event.tags || event.event_type || event.category)
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  const disabledReason = isStarted
    ? "Booking closed: this event has already started."
    : isSoldOut
      ? "Booking unavailable: all seats are sold out."
      : undefined;

  const handleToggleInterested = async () => {
    const next = !interested;
    const delta: 1 | -1 = next ? 1 : -1;
    setInterested(next);
    setInterestedDelta((d) => d + delta);
    try {
      await toggleEventInterest(event.id, delta);
    } catch {
      // ignore if offline
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard?.writeText(window.location.href);
      showToast("Event link copied to clipboard!");
    } catch {
      showToast("Copy URL from address bar to share.");
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="space-y-8"
    >
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#f05537] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Explore Events
        </Link>
        {event.city ? (
          <>
            <span>/</span>
            <Link to={`/${cityNameToSlug(event.city)}`} className="hover:text-[#f05537]">
              {event.city}
            </Link>
          </>
        ) : null}
        <span>/</span>
        <span>{event.event_type || event.category}</span>
        <span>/</span>
        <span className="truncate text-slate-800 dark:text-slate-200">{event.name}</span>
      </nav>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="relative aspect-[16/9] max-h-[380px] w-full overflow-hidden bg-slate-900 text-white">
              <EventImage src={gallery[activePhotoIdx] ?? gallery[0]} alt={event.name} />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/45 to-black/25" />
              <div className="absolute inset-0 flex flex-col justify-between p-6 sm:p-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-xs font-semibold backdrop-blur">
                      <CategoryIcon className="h-3.5 w-3.5 text-orange-300" />
                      {event.event_type || event.category}
                    </span>
                    <span className="rounded-full bg-black/55 px-3 py-1 font-mono text-xs backdrop-blur">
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

                  <div className="flex items-center gap-2">
                    <motion.button
                      type="button"
                      whileTap={{ scale: 1.25 }}
                      onClick={handleToggleInterested}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold backdrop-blur ${
                        interested ? "bg-[#f05537] text-white" : "bg-black/55 text-white"
                      }`}
                    >
                      <Heart className={`h-3.5 w-3.5 ${interested ? "fill-white" : ""}`} />
                      {displayInterested} interested
                    </motion.button>
                  </div>
                </div>

                <div>
                  <h1 className="font-['Poppins',sans-serif] text-2xl font-extrabold tracking-tight sm:text-4xl">
                    {event.name}
                  </h1>
                  {event.city ? (
                    <p className="mt-1 text-sm text-slate-200">
                      {event.venue} · {event.city}, {event.country ?? ""}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Thumbnail Gallery + Quick Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-3 dark:border-slate-800 dark:bg-slate-800/40">
              <div className="flex items-center gap-2">
                {gallery.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setActivePhotoIdx(idx)}
                    aria-label={`View photo ${idx + 1}`}
                    className={`h-11 w-16 overflow-hidden rounded-lg border-2 transition-all ${
                      activePhotoIdx === idx
                        ? "border-[#f05537] shadow-sm"
                        : "border-transparent opacity-70 hover:opacity-100"
                    }`}
                  >
                    <img src={imgUrl} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => downloadCalendarIcs(event)}>
                  <CalendarPlus className="h-4 w-4 text-[#f05537]" />
                  Save to Calendar
                </Button>
                <Button variant="secondary" size="sm" onClick={handleShare}>
                  <Share2 className="h-4 w-4" />
                  Share
                </Button>
              </div>
            </div>

            <div className="space-y-6 p-6 sm:p-8">
              {/* Description + Tags */}
              {event.description ? (
                <div>
                  <h2 className="font-['Poppins',sans-serif] text-lg font-bold text-slate-900 dark:text-white">
                    About This Event
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    {event.description}
                  </p>
                </div>
              ) : null}

              {tagsList.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {tagsList.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              ) : null}

              <dl className="grid gap-4 sm:grid-cols-2">
                <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
                  <CalendarDays className="mt-0.5 h-5 w-5 text-[#f05537]" />
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Date &amp; Time ({timezone})
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {formatEventDate(event.starts_at)}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/60">
                  <MapPin className="mt-0.5 h-5 w-5 text-[#f05537]" />
                  <div>
                    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Venue &amp; City
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {event.venue}
                      {event.city ? `, ${event.city}` : ""}
                    </dd>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4 sm:col-span-2 dark:bg-slate-800/60">
                  <Users className="mt-0.5 h-5 w-5 text-[#f05537]" />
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

              {/* Organizer Card with Follow */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/40">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-[#f05537] to-violet-600 font-extrabold text-white">
                    {(event.organizer_name ?? "SP").slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Hosted By
                    </p>
                    <p className="font-['Poppins',sans-serif] text-sm font-bold text-slate-900 dark:text-white">
                      {event.organizer_name ?? "StagePass Live"}
                    </p>
                  </div>
                </div>
                <Button
                  variant={followingOrg ? "secondary" : "primary"}
                  size="sm"
                  onClick={() => {
                    setFollowingOrg((prev) => {
                      const next = !prev;
                      showToast(
                        next
                          ? `Following ${event.organizer_name ?? "Organizer"}`
                          : `Unfollowed ${event.organizer_name ?? "Organizer"}`
                      );
                      return next;
                    });
                  }}
                >
                  {followingOrg ? (
                    <>
                      <UserCheck className="h-4 w-4 text-emerald-600" />
                      Following
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4" />
                      Follow Organizer
                    </>
                  )}
                </Button>
              </div>

              {/* Embedded Leaflet Venue Map */}
              {event.latitude !== undefined && event.longitude !== undefined ? (
                <div className="space-y-2">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Venue Map
                  </h2>
                  <EventMap
                    events={[event]}
                    center={[event.latitude, event.longitude]}
                    zoom={13}
                    heightClass="h-56"
                  />
                </div>
              ) : null}

              <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
                <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Event Highlights &amp; Guarantees
                </h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-3">
                  <div className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 p-3 dark:border-slate-800">
                    <QrCode className="mt-0.5 h-4 w-4 shrink-0 text-[#f05537]" />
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
        </div>

        <aside className="h-fit rounded-3xl border border-slate-200 bg-white p-6 shadow-sm lg:sticky lg:top-24 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="font-['Poppins',sans-serif] text-lg font-bold text-slate-900 dark:text-white">
            Book Tickets
          </h2>
          <p className="mt-1 text-3xl font-extrabold text-slate-900 dark:text-white">
            {formatTicketPriceLabel(event.ticket_price, currency)}{" "}
            {!free ? <span className="text-sm font-normal text-slate-500">per ticket</span> : null}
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
                          ? "bg-[#fff1ee] text-[#f05537] dark:bg-orange-950 dark:text-orange-200"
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
                {clampedTickets} × {formatTicketPriceLabel(event.ticket_price, currency)}
              </span>
              <span>{formatCurrency(totalAmount, currency)}</span>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>Convenience fee</span>
              <span className="font-medium text-emerald-600">{formatCurrency("0.00", currency)}</span>
            </div>
            <div className="flex items-center justify-between border-t border-dashed border-slate-200 pt-2 dark:border-slate-700">
              <span className="font-semibold text-slate-900 dark:text-white">Total Price</span>
              <span
                data-testid="live-total-price"
                className="text-xl font-extrabold text-slate-900 dark:text-white"
              >
                {formatCurrency(totalAmount, currency)}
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
              className="w-full bg-gradient-to-r from-[#f05537] to-violet-600 text-white hover:opacity-95 focus-visible:ring-[#f05537]"
              size="lg"
              disabled={!canBook}
              isLoading={createOrderMutation.isPending || freeBookMutation.isPending}
              onClick={() => {
                if (!user) {
                  showToast("Sign in to reserve seats and complete booking");
                  navigate("/login");
                  return;
                }
                setBookingConfirmed(false);
                if (isFreePrice(event.ticket_price)) {
                  freeBookMutation.mutate(clampedTickets);
                } else {
                  createOrderMutation.mutate(clampedTickets);
                }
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

      {/* Similar Events Carousel / Row */}
      {similarEvents.length > 0 ? (
        <section aria-label="Similar events" className="space-y-4 border-t border-slate-200 pt-8 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-['Poppins',sans-serif] text-xl font-extrabold text-slate-900 dark:text-white">
                Similar Events You Might Like
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Happening around {event.city || "your city"} or matching {event.event_type || event.category}
              </p>
            </div>
            {event.city ? (
              <Link
                to={`/${cityNameToSlug(event.city)}`}
                className="text-xs font-bold text-[#f05537] hover:underline"
              >
                Explore all in {event.city} &rarr;
              </Link>
            ) : null}
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {similarEvents.map((sim, idx) => (
              <EventCard key={sim.id} event={sim} index={idx} />
            ))}
          </div>
        </section>
      ) : null}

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
