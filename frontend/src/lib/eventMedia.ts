import type { EventCategory, EventItem } from "./api/types";

export interface EventTypeMeta {
  value: EventCategory;
  label: string;
  tagline: string;
  image: string;
}

export const EVENT_TYPE_CARDS: EventTypeMeta[] = [
  {
    value: "CONCERT",
    label: "Music & Concerts",
    tagline: "Live bands, jazz nights & gigs",
    image: "/images/concert.jpg",
  },
  {
    value: "CONFERENCE",
    label: "Tech & Conferences",
    tagline: "Summits, keynotes & meetups",
    image: "/images/conference.jpg",
  },
  {
    value: "SPORTS",
    label: "Sports & Fitness",
    tagline: "Derbies, marathons & arenas",
    image: "/images/sports.jpg",
  },
  {
    value: "THEATRE",
    label: "Theatre & Performing Arts",
    tagline: "Stage plays, comedy & shows",
    image: "/images/theatre.jpg",
  },
  {
    value: "WORKSHOP",
    label: "Workshops & Classes",
    tagline: "Hands-on studios & bootcamps",
    image: "/images/workshop.jpg",
  },
  {
    value: "OTHER",
    label: "Festivals & Specials",
    tagline: "Cultural fests, fairs & mixers",
    image: "/images/other.jpg",
  },
];

const CATEGORY_IMAGE_MAP: Record<EventCategory, string> = {
  CONCERT: "/images/concert.jpg",
  CONFERENCE: "/images/conference.jpg",
  SPORTS: "/images/sports.jpg",
  THEATRE: "/images/theatre.jpg",
  WORKSHOP: "/images/workshop.jpg",
  OTHER: "/images/other.jpg",
};

export function getEventCoverImage(event: Pick<EventItem, "name" | "category">): string {
  return CATEGORY_IMAGE_MAP[event.category] ?? "/images/other.jpg";
}

export function getCoverImageByKeywords(text: string): string {
  const lower = text.toLowerCase();
  if (/jazz|concert|music|band|gig|dj|fest/.test(lower)) return "/images/concert.jpg";
  if (/conf|summit|pycon|tech|ai|api|developer|meetup/.test(lower)) return "/images/conference.jpg";
  if (/derby|sport|stadium|marathon|run|match|finals|cup/.test(lower)) return "/images/sports.jpg";
  if (/hamlet|theatre|theater|drama|play|comedy|stage/.test(lower)) return "/images/theatre.jpg";
  if (/workshop|bootcamp|class|studio|training/.test(lower)) return "/images/workshop.jpg";
  return "/images/other.jpg";
}
