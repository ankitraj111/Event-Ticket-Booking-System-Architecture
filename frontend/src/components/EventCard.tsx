import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowRight,
  CalendarDays,
  Flame,
  Heart,
  MapPin,
  Share2,
  Users,
} from "lucide-react";
import { useToast } from "./ui/useToast";
import { Badge } from "./ui/Badge";
import { EventImage } from "./ui/EventImage";
import { toggleEventInterest } from "../features/events/api";
import type { EventItem } from "../lib/api/types";
import { CATEGORY_THEMES } from "../lib/categoryTheme";
import { formatEventDate } from "../lib/date";
import {
  buildAvatarPalette,
  getEventCoverImage,
  getUrgencyLabel,
} from "../lib/eventMedia";
import { formatTicketPriceLabel, isFreePrice } from "../lib/money";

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

function seatBadge(event: EventItem) {
  if (event.status_hint === "STARTED") {
    return <Badge tone="neutral">Started</Badge>;
  }
  if (event.status_hint === "SOLD_OUT") {
    return <Badge tone="danger">Sold out</Badge>;
  }
  if (event.seats_available <= 15) {
    return <Badge tone="warning">Few left · {event.seats_available}</Badge>;
  }
  return <Badge tone="success">{event.seats_available} left</Badge>;
}

interface EventCardProps {
  event: EventItem;
  index?: number;
}

export function EventCard({ event, index = 0 }: EventCardProps) {
  const { showToast } = useToast();
  const [interested, setInterested] = useState(false);
  const [interestedCount, setInterestedCount] = useState(event.interested_count ?? 120);
  const [updatingInterest, setUpdatingInterest] = useState(false);

  const theme = CATEGORY_THEMES[event.category];
  const CategoryIcon = theme.icon;
  const dateParts = getDateParts(event.starts_at);
  const coverImg = getEventCoverImage(event);
  const urgency = getUrgencyLabel(event);
  const avatars = buildAvatarPalette(event.id);
  const free = isFreePrice(event.ticket_price);
  const priceLabel = formatTicketPriceLabel(event.ticket_price, event.currency ?? "INR");
  const displayType = event.event_type || theme.label;

  const handleToggleInterest = async () => {
    if (updatingInterest) return;
    const nextState = !interested;
    const delta: 1 | -1 = nextState ? 1 : -1;
    setInterested(nextState);
    setInterestedCount((c) => Math.max(0, c + delta));
    setUpdatingInterest(true);
    try {
      const updated = await toggleEventInterest(event.id, delta);
      setInterestedCount(updated.interested_count);
    } catch {
      // Keep smooth local state if offline or MSW test does not mock interest endpoint
    } finally {
      setUpdatingInterest(false);
    }
  };

  const handleShare = async () => {
    const url = `${window.location.origin}/events/${event.id}`;
    try {
      await navigator.clipboard?.writeText(url);
      showToast("Event link copied!");
    } catch {
      showToast(`Share link: /events/${event.id}`);
    }
  };

  return (
    <motion.article
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index * 0.03, 0.18) }}
      className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition-all hover:-translate-y-1 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900"
    >
      <div>
        <div className="relative aspect-[16/9] overflow-hidden bg-slate-900 text-white">
          <Link to={`/events/${event.id}`} className="block h-full w-full">
            <EventImage
              src={coverImg}
              alt={event.name}
              className="group-hover:scale-105"
            />
          </Link>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/30" />

          <div className="absolute inset-x-0 top-0 flex items-start justify-between p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur">
                <CategoryIcon className="h-3 w-3 text-orange-300" />
                {displayType}
              </span>
              {urgency ? (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold shadow-sm ${
                    urgency.tone === "hot"
                      ? "bg-[#f05537] text-white"
                      : urgency.tone === "warn"
                        ? "bg-amber-400 text-slate-950"
                        : "bg-indigo-600 text-white"
                  }`}
                >
                  {urgency.tone === "hot" ? <Flame className="h-3 w-3" /> : null}
                  {urgency.label}
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleShare}
                aria-label={`Share ${event.name}`}
                className="rounded-full bg-black/45 p-1.5 text-white backdrop-blur transition-colors hover:bg-black/70"
              >
                <Share2 className="h-3.5 w-3.5" />
              </button>
              <motion.button
                type="button"
                whileTap={{ scale: 1.3 }}
                onClick={handleToggleInterest}
                aria-label={
                  interested ? `Remove interest in ${event.name}` : `Interested in ${event.name}`
                }
                aria-pressed={interested}
                className={`rounded-full p-1.5 backdrop-blur transition-colors ${
                  interested
                    ? "bg-[#f05537] text-white"
                    : "bg-black/45 text-white hover:bg-black/70"
                }`}
              >
                <Heart className={`h-3.5 w-3.5 ${interested ? "fill-white" : ""}`} />
              </motion.button>
            </div>
          </div>

          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between p-3">
            <div className="rounded-xl bg-white px-2.5 py-1 text-center text-slate-900 shadow-sm">
              <span className="block text-[9px] font-bold leading-none text-[#f05537]">
                {dateParts.month}
              </span>
              <span className="text-sm font-extrabold leading-tight">{dateParts.day}</span>
            </div>
            {free ? (
              <span className="rounded-full bg-emerald-500 px-2.5 py-0.5 text-[11px] font-extrabold text-white shadow-sm">
                FREE
              </span>
            ) : null}
          </div>
        </div>

        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <Link to={`/events/${event.id}`} className="min-w-0">
              <h3 className="line-clamp-2 font-['Poppins',sans-serif] text-base font-bold leading-snug text-slate-900 transition-colors group-hover:text-[#f05537] dark:text-white">
                {event.name}
              </h3>
            </Link>
            {seatBadge(event)}
          </div>

          <dl className="mt-2.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2">
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <dd>{formatEventDate(event.starts_at)}</dd>
            </div>
            <div className="flex items-center gap-2">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#f05537]" />
              <dd className="truncate">
                {event.venue}
                {event.city ? ` · ${event.city}` : ""}
              </dd>
            </div>
          </dl>

          {/* Social Proof: Overlapping Avatars + Interested Count */}
          <div className="mt-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex -space-x-2">
                {avatars.map((av, idx) => (
                  <span
                    key={`${av.initials}-${idx}`}
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-[9px] font-bold text-white dark:border-slate-900 ${av.bg}`}
                  >
                    {av.initials}
                  </span>
                ))}
              </div>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                <strong className="text-slate-900 dark:text-white">{interestedCount}</strong>{" "}
                interested
              </span>
            </div>
            {event.organizer_name ? (
              <span className="inline-flex items-center gap-1 truncate text-[11px] text-slate-500">
                <Users className="h-3 w-3 shrink-0" />
                {event.organizer_name}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/80 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/40">
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            {free ? "Entry" : "Tickets from"}
          </span>
          <p
            className={`text-base font-extrabold ${
              free ? "text-emerald-600 dark:text-emerald-400" : "text-slate-900 dark:text-white"
            }`}
          >
            {priceLabel}
          </p>
        </div>
        <Link
          to={`/events/${event.id}`}
          className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-[#f05537] to-violet-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-opacity hover:opacity-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f05537]"
        >
          {free ? "RSVP Free" : "Get Tickets"}
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </motion.article>
  );
}
