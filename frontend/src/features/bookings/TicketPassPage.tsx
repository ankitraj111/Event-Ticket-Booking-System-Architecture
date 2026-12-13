import { CalendarCheck2, CheckCircle2, MapPin, Ticket } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { Button } from "../../components/ui/Button";
import { formatEventDate } from "../../lib/date";
import { formatCurrency } from "../../lib/money";

export function TicketPassPage() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();

  const eventName = params.get("event") || "StagePass Event";
  const eventCode = params.get("code") || "STAGEPASS";
  const tickets = Number(params.get("tickets") || "1");
  const venue = params.get("venue") || "Confirmed Venue";
  const startsAt = params.get("starts_at");
  const total = params.get("total") || "0.00";
  const currency = params.get("currency") || "INR";

  const passUrl = typeof window !== "undefined" ? window.location.href : `/pass/${id}`;

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="bg-gradient-to-r from-[#f05537] to-violet-600 px-6 py-5 text-white">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-bold uppercase tracking-wider">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Confirmed Pass
            </span>
            <span className="font-mono text-xs font-semibold opacity-90">{eventCode}</span>
          </div>
          <h1 className="mt-3 font-['Poppins',sans-serif] text-xl font-extrabold leading-snug">
            {eventName}
          </h1>
        </div>

        <div className="space-y-5 p-6">
          <div className="flex flex-col items-center rounded-2xl border border-slate-100 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950">
            <div className="rounded-2xl bg-white p-3 shadow-sm">
              <QRCodeSVG value={passUrl} size={176} level="M" includeMargin />
            </div>
            <p className="mt-3 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
              Show this QR code at the venue entry gate
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-4 text-sm dark:border-slate-800 dark:bg-slate-800/40">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Tickets</p>
              <p className="mt-0.5 flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                <Ticket className="h-4 w-4 text-[#f05537]" />
                {tickets} {tickets === 1 ? "Pass" : "Passes"}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Amount</p>
              <p className="mt-0.5 font-bold text-slate-900 dark:text-white">
                {Number(total) <= 0 ? "Free" : formatCurrency(total, currency)}
              </p>
            </div>
            <div className="col-span-2">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Venue</p>
              <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                <MapPin className="h-4 w-4 shrink-0 text-[#f05537]" />
                {venue}
              </p>
            </div>
            {startsAt ? (
              <div className="col-span-2">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Date &amp; Time</p>
                <p className="mt-0.5 flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                  <CalendarCheck2 className="h-4 w-4 shrink-0 text-[#f05537]" />
                  {formatEventDate(startsAt)}
                </p>
              </div>
            ) : null}
          </div>

          <div className="text-center">
            <p className="font-mono text-[11px] text-slate-400">Booking ID: {id}</p>
          </div>

          <div className="flex gap-3">
            <Link to="/bookings" className="flex-1">
              <Button variant="secondary" className="w-full">
                My Bookings
              </Button>
            </Link>
            <Link to="/" className="flex-1">
              <Button className="w-full bg-gradient-to-r from-[#f05537] to-violet-600 text-white">
                Explore Events
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
