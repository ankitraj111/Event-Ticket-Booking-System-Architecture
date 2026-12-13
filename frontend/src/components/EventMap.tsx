import { useEffect, useRef } from "react";
import L from "leaflet";
import type { EventItem } from "../lib/api/types";
import { formatTicketPriceLabel } from "../lib/money";

interface EventMapProps {
  events: EventItem[];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
}

export function EventMap({
  events,
  center = [19.076, 72.8777],
  zoom = 12,
  heightClass = "h-80",
}: EventMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const first = events[0];
    const resolvedCenter: [number, number] =
      first?.latitude !== undefined && first?.longitude !== undefined
        ? [first.latitude, first.longitude]
        : center;

    const map = L.map(el, {
      center: resolvedCenter,
      zoom,
      scrollWheelZoom: false,
    });
    mapRef.current = map;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    const bounds: L.LatLngTuple[] = [];
    for (const ev of events) {
      if (ev.latitude === undefined || ev.longitude === undefined) continue;
      const coords: L.LatLngTuple = [ev.latitude, ev.longitude];
      bounds.push(coords);

      const priceText = formatTicketPriceLabel(ev.ticket_price, ev.currency ?? "INR");
      const pin = L.divIcon({
        className: "stagepass-map-pin",
        html: `<div style="background:linear-gradient(135deg,#f05537,#7c3aed);color:#fff;font-weight:700;font-size:11px;padding:4px 8px;border-radius:9999px;border:2px solid #fff;box-shadow:0 4px 10px rgba(0,0,0,0.28);white-space:nowrap;">${priceText}</div>`,
        iconSize: [72, 26],
        iconAnchor: [36, 13],
      });

      const safeTitle = ev.name.replace(/[&<>"']/g, (ch) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] ?? ch
      );
      const safeVenue = ev.venue.replace(/[&<>"']/g, (ch) =>
        ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] ?? ch
      );

      L.marker(coords, { icon: pin })
        .addTo(map)
        .bindPopup(
          `<div style="min-width:160px;font-family:Inter,sans-serif;">
            <strong style="display:block;font-size:13px;color:#0f172a;">${safeTitle}</strong>
            <span style="display:block;font-size:11px;color:#475569;margin:2px 0 6px;">${safeVenue}</span>
            <a href="/events/${ev.id}" style="color:#f05537;font-weight:700;font-size:12px;text-decoration:none;">View &amp; Book &rarr;</a>
          </div>`
        );
    }

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 13 });
    }

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [events, center, zoom]);

  return (
    <div
      ref={containerRef}
      aria-label="Interactive event location map"
      className={`w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 dark:border-slate-800 dark:bg-slate-800 ${heightClass}`}
    />
  );
}
