import { useMemo, useState } from "react";
import { Compass, Globe2, LocateFixed, MapPin, Search } from "lucide-react";
import type { CitySummary } from "../lib/api/types";
import { findNearestCity, GLOBAL_CITIES } from "../lib/eventMedia";
import { Modal } from "./ui/Modal";
import { useToast } from "./ui/useToast";

interface CitySelectorModalProps {
  open: boolean;
  onClose: () => void;
  selectedCity: string;
  cities: CitySummary[];
  onSelectCity: (city: string) => void;
}

export function CitySelectorModal({
  open,
  onClose,
  selectedCity,
  cities,
  onSelectCity,
}: CitySelectorModalProps) {
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const [detecting, setDetecting] = useState(false);

  const mergedCities = useMemo(() => {
    const countMap = new Map(cities.map((c) => [c.city.toLowerCase(), c.event_count]));
    return GLOBAL_CITIES.map((c) => ({
      ...c,
      event_count: countMap.get(c.city.toLowerCase()) ?? 0,
    }));
  }, [cities]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return mergedCities;
    return mergedCities.filter(
      (c) => c.city.toLowerCase().includes(q) || c.country.toLowerCase().includes(q)
    );
  }, [mergedCities, search]);

  const handleDetectLocation = () => {
    if (!("geolocation" in navigator)) {
      showToast("Geolocation is unavailable in this browser; pick a city below.", "error");
      return;
    }
    setDetecting(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nearest = findNearestCity(pos.coords.latitude, pos.coords.longitude);
        setDetecting(false);
        onSelectCity(nearest.city);
        showToast(`Detected nearest hub: ${nearest.city}, ${nearest.country}`);
        onClose();
      },
      () => {
        setDetecting(false);
        showToast("Location permission denied; select your city manually.", "error");
      },
      { timeout: 6000 }
    );
  };

  return (
    <Modal open={open} onClose={onClose} title="Choose Your City">
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="search"
              aria-label="Search city"
              placeholder="Search Mumbai, London, New York, Dubai..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-[#f05537] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <button
            type="button"
            onClick={handleDetectLocation}
            disabled={detecting}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#fff1ee] px-3.5 py-2 text-xs font-bold text-[#f05537] transition-colors hover:bg-[#ffe3dd] disabled:opacity-60 dark:bg-orange-950/60 dark:text-orange-200"
          >
            <LocateFixed className="h-4 w-4" />
            {detecting ? "Detecting..." : "Detect my location"}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            onSelectCity("");
            onClose();
          }}
          className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-colors ${
            selectedCity === ""
              ? "border-[#f05537] bg-[#fff1ee] text-[#f05537] dark:bg-orange-950/40"
              : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          }`}
        >
          <span className="inline-flex items-center gap-2">
            <Globe2 className="h-4 w-4 text-violet-600" />
            All Global Cities
          </span>
          <span className="text-xs text-slate-500">12 cities</span>
        </button>

        <div className="grid max-h-72 grid-cols-2 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-3">
          {filtered.map((city) => {
            const active = selectedCity.toLowerCase() === city.city.toLowerCase();
            return (
              <button
                key={city.slug}
                type="button"
                onClick={() => {
                  onSelectCity(city.city);
                  onClose();
                }}
                className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all ${
                  active
                    ? "border-[#f05537] bg-[#fff1ee] ring-1 ring-[#f05537] dark:bg-orange-950/50"
                    : "border-slate-200 bg-white hover:border-[#f05537]/50 dark:border-slate-700 dark:bg-slate-800/60"
                }`}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#f05537] dark:bg-slate-900">
                  {active ? <Compass className="h-4 w-4" /> : <MapPin className="h-4 w-4" />}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                    {city.city}
                  </p>
                  <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                    {city.country} · {city.event_count}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
