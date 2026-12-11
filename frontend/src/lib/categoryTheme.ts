import {
  Cpu,
  Drama,
  Mic2,
  Music,
  Sparkles,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import type { EventCategory } from "./api/types";

export interface CategoryTheme {
  label: string;
  gradient: string;
  pillClass: string;
  icon: LucideIcon;
}

export const CATEGORY_THEMES: Record<EventCategory, CategoryTheme> = {
  CONCERT: {
    label: "Concert",
    gradient: "from-violet-600 via-indigo-600 to-purple-700",
    pillClass: "bg-violet-100 text-violet-800 dark:bg-violet-950/70 dark:text-violet-200",
    icon: Music,
  },
  CONFERENCE: {
    label: "Conference",
    gradient: "from-sky-600 via-blue-600 to-indigo-700",
    pillClass: "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-200",
    icon: Cpu,
  },
  SPORTS: {
    label: "Sports",
    gradient: "from-emerald-600 via-teal-600 to-cyan-700",
    pillClass: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200",
    icon: Trophy,
  },
  THEATRE: {
    label: "Theatre",
    gradient: "from-rose-600 via-pink-600 to-fuchsia-700",
    pillClass: "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-200",
    icon: Drama,
  },
  WORKSHOP: {
    label: "Workshop",
    gradient: "from-amber-500 via-orange-600 to-rose-600",
    pillClass: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-200",
    icon: Mic2,
  },
  OTHER: {
    label: "Special Event",
    gradient: "from-slate-700 via-slate-800 to-indigo-900",
    pillClass: "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200",
    icon: Sparkles,
  },
};
