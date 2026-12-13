import { MotionConfig } from "framer-motion";
import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { ToastProvider } from "./components/ui/Toast";
import { AdminEventsPage } from "./features/admin/AdminEventsPage";
import { AdminLayout } from "./features/admin/AdminLayout";
import { AdminLoginPage } from "./features/admin/AdminLoginPage";
import { AuthProvider } from "./features/auth/AuthContext";
import { LoginPage } from "./features/auth/LoginPage";
import { AdminRoute, ProtectedRoute } from "./features/auth/ProtectedRoute";
import { RegisterPage } from "./features/auth/RegisterPage";
import { BookingsPage } from "./features/bookings/BookingsPage";
import { CityProvider } from "./features/events/CityContext";
import { CityEventsPage } from "./features/events/CityEventsPage";
import { EventDetailPage } from "./features/events/EventDetailPage";
import { EventsPage } from "./features/events/EventsPage";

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
                <Route element={<ProtectedRoute />}>
                  <Route path="/bookings" element={<BookingsPage />} />
                </Route>
                <Route path="/:city" element={<CityEventsPage />} />
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </ToastProvider>
        </CityProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
