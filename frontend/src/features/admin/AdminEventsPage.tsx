import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Pencil, Plus, PlusCircle, Trash2 } from "lucide-react";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { ErrorAlert } from "../../components/ui/ErrorAlert";
import { Modal } from "../../components/ui/Modal";
import { Skeleton } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/useToast";
import { ApiError } from "../../lib/api/client";
import type { EventCategory, EventItem, EventPayload } from "../../lib/api/types";
import { formatEventDate } from "../../lib/date";
import { formatCurrency } from "../../lib/money";
import { searchEvents } from "../events/api";
import { addSeats, createEvent, deleteEvent, updateEvent } from "./api";

const CATEGORIES: EventCategory[] = [
  "CONCERT",
  "CONFERENCE",
  "SPORTS",
  "THEATRE",
  "WORKSHOP",
  "OTHER",
];

const eventFormSchema = z.object({
  code: z.string().trim().min(1, "Code is required").max(32),
  name: z.string().trim().min(1, "Name is required").max(150),
  venue: z.string().trim().min(1, "Venue is required").max(150),
  category: z.enum(["CONCERT", "CONFERENCE", "SPORTS", "THEATRE", "WORKSHOP", "OTHER"]),
  starts_at: z.string().min(1, "Start date & time is required"),
  ticket_price: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,2})?$/, "Enter a valid non-negative price (e.g. 49.99)"),
  total_seats: z.coerce.number().int("Must be a whole number").min(0, "Must be >= 0"),
});

type EventFormValues = z.input<typeof eventFormSchema>;

function toDatetimeLocalValue(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function AdminEventsPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [formModal, setFormModal] = useState<{ open: boolean; editing: EventItem | null }>({
    open: false,
    editing: null,
  });
  const [seatsModal, setSeatsModal] = useState<EventItem | null>(null);
  const [seatsInput, setSeatsInput] = useState("25");
  const [deleteTarget, setDeleteTarget] = useState<EventItem | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const eventsQuery = useQuery({
    queryKey: ["admin-events"],
    queryFn: () => searchEvents({ page: 1, page_size: 50, sort: "date" }),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EventFormValues>({
    resolver: zodResolver(eventFormSchema),
  });

  const saveMutation = useMutation({
    mutationFn: async (values: EventFormValues) => {
      const parsed = eventFormSchema.parse(values);
      const payload: EventPayload = {
        code: parsed.code,
        name: parsed.name,
        venue: parsed.venue,
        category: parsed.category,
        starts_at: new Date(parsed.starts_at).toISOString(),
        ticket_price: parsed.ticket_price,
        total_seats: parsed.total_seats,
      };
      if (formModal.editing) {
        return updateEvent(formModal.editing.id, payload);
      }
      return createEvent(payload);
    },
    onSuccess: (saved) => {
      setFormModal({ open: false, editing: null });
      setActionError(null);
      showToast(formModal.editing ? `Updated ${saved.name}` : `Created ${saved.name}`);
      void queryClient.invalidateQueries({ queryKey: ["admin-events"] });
      void queryClient.invalidateQueries({ queryKey: ["events"] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiError ? err.message : "Failed to save event.");
    },
  });

  const addSeatsMutation = useMutation({
    mutationFn: ({ eventId, seats }: { eventId: string; seats: number }) =>
      addSeats(eventId, seats),
    onSuccess: (updated) => {
      setSeatsModal(null);
      setActionError(null);
      showToast(`Added seats to ${updated.name} (${updated.seats_available} available)`);
      void queryClient.invalidateQueries({ queryKey: ["admin-events"] });
      void queryClient.invalidateQueries({ queryKey: ["events"] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiError ? err.message : "Failed to add seats.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (eventId: string) => deleteEvent(eventId),
    onSuccess: () => {
      setDeleteTarget(null);
      setActionError(null);
      showToast("Event deleted");
      void queryClient.invalidateQueries({ queryKey: ["admin-events"] });
      void queryClient.invalidateQueries({ queryKey: ["events"] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiError ? err.message : "Failed to delete event.");
    },
  });

  const openCreateModal = () => {
    setActionError(null);
    reset({
      code: "",
      name: "",
      venue: "",
      category: "CONCERT",
      starts_at: "",
      ticket_price: "25.00",
      total_seats: 100,
    });
    setFormModal({ open: true, editing: null });
  };

  const openEditModal = (ev: EventItem) => {
    setActionError(null);
    reset({
      code: ev.code,
      name: ev.name,
      venue: ev.venue,
      category: ev.category,
      starts_at: toDatetimeLocalValue(ev.starts_at),
      ticket_price: ev.ticket_price,
      total_seats: ev.total_seats,
    });
    setFormModal({ open: true, editing: ev });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Manage Events
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Create, edit, expand seat capacity, or remove events.
          </p>
        </div>

        <Button onClick={openCreateModal}>
          <Plus className="h-4 w-4" />
          New Event
        </Button>
      </div>

      {eventsQuery.data ? (
        <section aria-label="Catalogue summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Total Events
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              {eventsQuery.data.total}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Total Capacity
            </p>
            <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
              {eventsQuery.data.items.reduce((sum, ev) => sum + ev.total_seats, 0)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Seats Available
            </p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">
              {eventsQuery.data.items.reduce((sum, ev) => sum + ev.seats_available, 0)}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Tickets Sold
            </p>
            <p className="mt-1 text-2xl font-bold text-indigo-600">
              {eventsQuery.data.items.reduce(
                (sum, ev) => sum + (ev.total_seats - ev.seats_available),
                0
              )}
            </p>
          </div>
        </section>
      ) : null}

      {eventsQuery.isError ? (
        <ErrorAlert
          message={
            eventsQuery.error instanceof ApiError
              ? eventsQuery.error.message
              : "Failed to load admin events."
          }
        />
      ) : null}

      {eventsQuery.isLoading ? (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-6 w-full" />
        </div>
      ) : eventsQuery.data && eventsQuery.data.items.length === 0 ? (
        <EmptyState
          title="No events configured"
          description="Create your first event to start accepting ticket bookings."
          action={<Button onClick={openCreateModal}>Create Event</Button>}
        />
      ) : eventsQuery.data ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Starts</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Capacity</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {eventsQuery.data.items.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                    {ev.code}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900 dark:text-white">{ev.name}</div>
                    <div className="text-xs text-slate-500">
                      {ev.venue} · <Badge tone="info">{ev.category}</Badge>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {formatEventDate(ev.starts_at)}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                    {formatCurrency(ev.ticket_price)}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                    {ev.seats_available} / {ev.total_seats}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditModal(ev)}
                        aria-label={`Edit ${ev.name}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setActionError(null);
                          setSeatsInput("25");
                          setSeatsModal(ev);
                        }}
                        aria-label={`Add seats to ${ev.name}`}
                      >
                        <PlusCircle className="h-3.5 w-3.5" />
                        Add Seats
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setActionError(null);
                          setDeleteTarget(ev);
                        }}
                        aria-label={`Delete ${ev.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      <Modal
        open={formModal.open}
        onClose={() => setFormModal({ open: false, editing: null })}
        title={formModal.editing ? "Edit Event" : "Create Event"}
      >
        <form
          onSubmit={handleSubmit((vals) => saveMutation.mutateAsync(vals))}
          noValidate
          className="space-y-4"
        >
          {actionError ? <ErrorAlert message={actionError} /> : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="ev-code" className="block text-sm font-medium">
                Code
              </label>
              <input
                id="ev-code"
                type="text"
                {...register("code")}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              {errors.code ? <p className="mt-1 text-xs text-rose-600">{errors.code.message}</p> : null}
            </div>

            <div>
              <label htmlFor="ev-category" className="block text-sm font-medium">
                Category
              </label>
              <select
                id="ev-category"
                {...register("category")}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ev-name" className="block text-sm font-medium">
              Event Name
            </label>
            <input
              id="ev-name"
              type="text"
              {...register("name")}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            {errors.name ? <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p> : null}
          </div>

          <div>
            <label htmlFor="ev-venue" className="block text-sm font-medium">
              Venue
            </label>
            <input
              id="ev-venue"
              type="text"
              {...register("venue")}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            {errors.venue ? <p className="mt-1 text-xs text-rose-600">{errors.venue.message}</p> : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <label htmlFor="ev-starts" className="block text-sm font-medium">
                Starts At
              </label>
              <input
                id="ev-starts"
                type="datetime-local"
                {...register("starts_at")}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              {errors.starts_at ? (
                <p className="mt-1 text-xs text-rose-600">{errors.starts_at.message}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="ev-price" className="block text-sm font-medium">
                Ticket Price ($)
              </label>
              <input
                id="ev-price"
                type="text"
                {...register("ticket_price")}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              {errors.ticket_price ? (
                <p className="mt-1 text-xs text-rose-600">{errors.ticket_price.message}</p>
              ) : null}
            </div>

            <div>
              <label htmlFor="ev-seats" className="block text-sm font-medium">
                Total Seats
              </label>
              <input
                id="ev-seats"
                type="number"
                min="0"
                {...register("total_seats")}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              {errors.total_seats ? (
                <p className="mt-1 text-xs text-rose-600">{errors.total_seats.message}</p>
              ) : null}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setFormModal({ open: false, editing: null })}
            >
              Cancel
            </Button>
            <Button type="submit" isLoading={isSubmitting || saveMutation.isPending}>
              {formModal.editing ? "Save Changes" : "Create Event"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={seatsModal !== null} onClose={() => setSeatsModal(null)} title="Add Seats">
        {seatsModal ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Increase seat capacity for <strong>{seatsModal.name}</strong> (currently{" "}
              {seatsModal.seats_available} / {seatsModal.total_seats}).
            </p>
            {actionError ? <ErrorAlert message={actionError} /> : null}
            <div>
              <label htmlFor="add-seats-input" className="block text-sm font-medium">
                Seats to add
              </label>
              <input
                id="add-seats-input"
                type="number"
                min={1}
                value={seatsInput}
                onChange={(e) => setSeatsInput(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setSeatsModal(null)}>
                Cancel
              </Button>
              <Button
                isLoading={addSeatsMutation.isPending}
                onClick={() => {
                  const qty = Number.parseInt(seatsInput, 10);
                  if (Number.isNaN(qty) || qty < 1) {
                    setActionError("Please enter a whole number >= 1");
                    return;
                  }
                  addSeatsMutation.mutate({ eventId: seatsModal.id, seats: qty });
                }}
              >
                Confirm Add Seats
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete Event"
      >
        {deleteTarget ? (
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Delete <strong>{deleteTarget.name}</strong>? Events with confirmed bookings cannot be
              deleted.
            </p>
            {actionError ? <ErrorAlert message={actionError} /> : null}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="danger"
                isLoading={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
              >
                Confirm Delete
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
