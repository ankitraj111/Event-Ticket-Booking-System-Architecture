import {
  Baby,
  Briefcase,
  Cpu,
  Flame,
  Hammer,
  Laugh,
  Music,
  Palette,
  PartyPopper,
  Sparkles,
  Ticket,
  Trophy,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import type { EventCategory, EventItem } from "./api/types";

export interface AllEventsCategoryMeta {
  label: string;
  queryType: string;
  icon: LucideIcon;
  image: string;
  tagline: string;
}

export const ALL_EVENT_CATEGORIES: AllEventsCategoryMeta[] = [
  {
    label: "Music",
    queryType: "Music",
    icon: Music,
    image: "/images/concert.jpg",
    tagline: "Live bands, jazz nights & gigs",
  },
  {
    label: "Comedy",
    queryType: "Comedy",
    icon: Laugh,
    image: "/images/comedy.jpg",
    tagline: "Stand-up mics & specials",
  },
  {
    label: "Parties",
    queryType: "Parties",
    icon: PartyPopper,
    image: "/images/party.jpg",
    tagline: "Rooftop raves & DJ nights",
  },
  {
    label: "Workshops",
    queryType: "Workshops",
    icon: Hammer,
    image: "/images/workshop.jpg",
    tagline: "Hands-on studios & classes",
  },
  {
    label: "Food & Drink",
    queryType: "Food & Drink",
    icon: Utensils,
    image: "/images/food.jpg",
    tagline: "Street markets & tastings",
  },
  {
    label: "Sports",
    queryType: "Sports",
    icon: Trophy,
    image: "/images/sports.jpg",
    tagline: "Derbies, runs & fitness",
  },
  {
    label: "Business",
    queryType: "Business",
    icon: Briefcase,
    image: "/images/conference.jpg",
    tagline: "Founders & leadership forums",
  },
  {
    label: "Festivals",
    queryType: "Festivals",
    icon: Flame,
    image: "/images/other.jpg",
    tagline: "Cultural carnivals & fests",
  },
  {
    label: "Art",
    queryType: "Art",
    icon: Palette,
    image: "/images/art.jpg",
    tagline: "Exhibitions, theatre & plays",
  },
  {
    label: "Kids",
    queryType: "Kids",
    icon: Baby,
    image: "/images/kids.jpg",
    tagline: "Family fairs & STEM labs",
  },
  {
    label: "Tech Meetups",
    queryType: "Tech Meetups",
    icon: Cpu,
    image: "/images/conference.jpg",
    tagline: "AI hacknights & dev talks",
  },
  {
    label: "Free Events",
    queryType: "Free Events",
    icon: Ticket,
    image: "/images/other.jpg",
    tagline: "Zero-cost city experiences",
  },
];

export const EVENT_TYPE_CARDS = ALL_EVENT_CATEGORIES.slice(0, 6);

export interface StaticCityMeta {
  city: string;
  country: string;
  slug: string;
  latitude: number;
  longitude: number;
  image: string;
}

export const GLOBAL_CITIES: StaticCityMeta[] = [
  { city: "Mumbai", country: "India", slug: "mumbai", latitude: 19.076, longitude: 72.8777, image: "/images/concert.jpg" },
  { city: "Delhi", country: "India", slug: "delhi", latitude: 28.6139, longitude: 77.209, image: "/images/comedy.jpg" },
  { city: "Bangalore", country: "India", slug: "bangalore", latitude: 12.9716, longitude: 77.5946, image: "/images/conference.jpg" },
  { city: "Ahmedabad", country: "India", slug: "ahmedabad", latitude: 23.0225, longitude: 72.5714, image: "/images/other.jpg" },
  { city: "New York", country: "United States", slug: "new-york", latitude: 40.7128, longitude: -74.006, image: "/images/art.jpg" },
  { city: "London", country: "United Kingdom", slug: "london", latitude: 51.5072, longitude: -0.1276, image: "/images/theatre.jpg" },
  { city: "Dubai", country: "UAE", slug: "dubai", latitude: 25.2048, longitude: 55.2708, image: "/images/party.jpg" },
  { city: "Singapore", country: "Singapore", slug: "singapore", latitude: 1.3521, longitude: 103.8198, image: "/images/food.jpg" },
  { city: "Sydney", country: "Australia", slug: "sydney", latitude: -33.8688, longitude: 151.2093, image: "/images/sports.jpg" },
  { city: "Berlin", country: "Germany", slug: "berlin", latitude: 52.52, longitude: 13.405, image: "/images/party.jpg" },
  { city: "Paris", country: "France", slug: "paris", latitude: 48.8566, longitude: 2.3522, image: "/images/workshop.jpg" },
  { city: "Toronto", country: "Canada", slug: "toronto", latitude: 43.6532, longitude: -79.3832, image: "/images/kids.jpg" },
];

export function citySlugToName(slug: string): string {
  const normalized = slug.trim().toLowerCase();
  const match = GLOBAL_CITIES.find(
    (c) => c.slug === normalized || c.city.toLowerCase() === normalized
  );
  if (match) return match.city;
  return normalized
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function cityNameToSlug(city: string): string {
  return city.trim().toLowerCase().replace(/\s+/g, "-");
}

export function findNearestCity(lat: number, lng: number): StaticCityMeta {
  let best = GLOBAL_CITIES[0];
  let bestDist = Number.POSITIVE_INFINITY;
  for (const c of GLOBAL_CITIES) {
    const dLat = c.latitude - lat;
    const dLng = c.longitude - lng;
    const dist = dLat * dLat + dLng * dLng;
    if (dist < bestDist) {
      bestDist = dist;
      best = c;
    }
  }
  return best;
}

const TYPE_IMAGE_MAP: Record<string, string> = Object.fromEntries(
  ALL_EVENT_CATEGORIES.map((c) => [c.queryType.toLowerCase(), c.image])
);

const CATEGORY_IMAGE_MAP: Record<EventCategory, string> = {
  CONCERT: "/images/concert.jpg",
  CONFERENCE: "/images/conference.jpg",
  SPORTS: "/images/sports.jpg",
  THEATRE: "/images/theatre.jpg",
  WORKSHOP: "/images/workshop.jpg",
  OTHER: "/images/other.jpg",
};

export function getEventCoverImage(
  event: Pick<EventItem, "name" | "category" | "event_type" | "banner_url">
): string {
  if (event.banner_url?.trim()) {
    return event.banner_url.trim();
  }
  if (event.event_type?.trim()) {
    const byType = TYPE_IMAGE_MAP[event.event_type.trim().toLowerCase()];
    if (byType) return byType;
  }
  return CATEGORY_IMAGE_MAP[event.category] ?? "/images/other.jpg";
}

export function getCoverImageByKeywords(text: string): string {
  const lower = text.toLowerCase();
  if (/comedy|stand-up|laugh/.test(lower)) return "/images/comedy.jpg";
  if (/rave|party|dj|techno|sundowner|afterhours/.test(lower)) return "/images/party.jpg";
  if (/food|tasting|street|hawker|patisserie|ramen|cheese/.test(lower)) return "/images/food.jpg";
  if (/art|gallery|exhibition|sculptor|sketch/.test(lower)) return "/images/art.jpg";
  if (/kid|bubble|robot|marionette|stem/.test(lower)) return "/images/kids.jpg";
  if (/jazz|concert|music|vinyl|acoustic|quartet|brass/.test(lower)) return "/images/concert.jpg";
  if (/conf|summit|pycon|tech|ai|rust|founders|saas|fintech/.test(lower))
    return "/images/conference.jpg";
  if (/derby|sport|arena|run|5k|10k|surf|bike|roller/.test(lower)) return "/images/sports.jpg";
  if (/hamlet|theatre|playhouse/.test(lower)) return "/images/theatre.jpg";
  if (/workshop|coffee|photo|sourdough|ceramic|print/.test(lower)) return "/images/workshop.jpg";
  return "/images/other.jpg";
}

export function getEventGallery(
  event: Pick<EventItem, "name" | "category" | "event_type" | "banner_url">
): string[] {
  const primary = getEventCoverImage(event);
  const fallbacks = ["/images/party.jpg", "/images/concert.jpg", "/images/other.jpg"];
  const unique = [primary, ...fallbacks.filter((item) => item !== primary)];
  return unique.slice(0, 3);
}

export function getUrgencyLabel(event: Pick<EventItem, "starts_at" | "seats_available" | "total_seats" | "status_hint">): {
  label: string;
  tone: "hot" | "warn" | "info";
} | null {
  if (event.status_hint !== "AVAILABLE") return null;
  const msUntil = new Date(event.starts_at).getTime() - Date.now();
  const hoursUntil = msUntil / (1000 * 60 * 60);
  if (hoursUntil > 0 && hoursUntil <= 24) {
    return { label: "Tonight", tone: "hot" };
  }
  const ratio = event.total_seats > 0 ? event.seats_available / event.total_seats : 1;
  if (event.seats_available <= 15 || ratio <= 0.15) {
    return { label: "Selling fast", tone: "warn" };
  }
  if (hoursUntil > 24 && hoursUntil <= 72) {
    return { label: "This Week", tone: "info" };
  }
  return null;
}

export function buildAvatarPalette(seed: string): Array<{ initials: string; bg: string }> {
  const palettes = [
    ["AR", "bg-rose-500"],
    ["PK", "bg-violet-600"],
    ["SM", "bg-amber-500"],
    ["JD", "bg-emerald-600"],
    ["NK", "bg-sky-600"],
    ["AL", "bg-fuchsia-600"],
  ] as const;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 997;
  }
  return [0, 1, 2].map((offset) => {
    const entry = palettes[(hash + offset) % palettes.length];
    return { initials: entry[0], bg: entry[1] };
  });
}

export function downloadCalendarIcs(event: EventItem): void {
  const formatUtc = (iso: string) => {
    const d = new Date(iso);
    return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  };
  const endIso = new Date(new Date(event.starts_at).getTime() + 2 * 60 * 60 * 1000).toISOString();
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//StagePass//Event Discovery//EN",
    "BEGIN:VEVENT",
    `UID:${event.id}@stagepass.app`,
    `DTSTAMP:${formatUtc(new Date().toISOString())}`,
    `DTSTART:${formatUtc(event.starts_at)}`,
    `DTEND:${formatUtc(endIso)}`,
    `SUMMARY:${event.name}`,
    `LOCATION:${event.venue}${event.city ? `, ${event.city}` : ""}`,
    `DESCRIPTION:${(event.description || "Booked on StagePass").replace(/\n/g, " ")}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${event.code.toLowerCase()}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export { Sparkles };
