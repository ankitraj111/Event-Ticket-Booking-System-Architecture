import { Suspense, lazy } from "react";
import { MotionConfig } from "framer-motion";
import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { ToastProvider } from "./components/ui/Toast";
import { AuthProvider } from "./features/auth/AuthContext";
import { LoginPage } from "./features/auth/LoginPage";
import { AdminRoute, ProtectedRoute } from "./features/auth/ProtectedRoute";
import { RegisterPage } from "./features/auth/RegisterPage";
import { CityProvider } from "./features/events/CityContext";
import { EventsPage } from "./features/events/EventsPage";

const AdminEventsPage = lazy(() =>
  import("./features/admin/AdminEventsPage").then((m) => ({ default: m.AdminEventsPage })),
);
const AdminLayout = lazy(() =>
  import("./features/admin/AdminLayout").then((m) => ({ default: m.AdminLayout })),
);
const AdminLoginPage = lazy(() =>
  import("./features/admin/AdminLoginPage").then((m) => ({ default: m.AdminLoginPage })),
);
const BookingsPage = lazy(() =>
  import("./features/bookings/BookingsPage").then((m) => ({ default: m.BookingsPage })),
);
const TicketPassPage = lazy(() =>
  import("./features/bookings/TicketPassPage").then((m) => ({ default: m.TicketPassPage })),
);
const CityEventsPage = lazy(() =>
  import("./features/events/CityEventsPage").then((m) => ({ default: m.CityEventsPage })),
);
const EventDetailPage = lazy(() =>
  import("./features/events/EventDetailPage").then((m) => ({ default: m.EventDetailPage })),
);

function RouteFallback() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <div className="h-8 w-48 animate-pulse rounded-lg bg-slate-200 dark:bg-slate-800" />
      <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-64 animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
      </div>
    </div>
  );
}

function AppShell() {
  return (
    <Layout>
      <Outlet />
    </Layout>
  );
}

function AdminShell() {
  return (
    <AdminLayout>
      <Outlet />
    </AdminLayout>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <CityProvider>
          <ToastProvider>
            <Suspense fallback={<RouteFallback />}>
              <Routes>
              {/* Auth */}
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Dedicated Admin Portal */}
              <Route path="/admin/login" element={<AdminLoginPage />} />
              <Route element={<AdminRoute />}>
                <Route element={<AdminShell />}>
                  <Route path="/admin" element={<Navigate to="/admin/events" replace />} />
                  <Route path="/admin/events" element={<AdminEventsPage />} />
                </Route>
              </Route>

              {/* Public Discovery & Protected Bookings */}
              <Route element={<AppShell />}>
                <Route path="/" element={<EventsPage />} />
                <Route path="/events/:id" element={<EventDetailPage />} />
                <Route path="/pass/:id" element={<TicketPassPage />} />
                <Route element={<ProtectedRoute />}>
                  <Route path="/bookings" element={<BookingsPage />} />
                </Route>
                <Route path="/:city" element={<CityEventsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            </Suspense>
          </ToastProvider>
        </CityProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
