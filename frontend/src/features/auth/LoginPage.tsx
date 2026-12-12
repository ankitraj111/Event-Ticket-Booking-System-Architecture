import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "framer-motion";
import { CalendarCheck2, Eye, EyeOff, LockKeyhole, Sparkles, Ticket } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { ErrorAlert } from "../../components/ui/ErrorAlert";
import { useToast } from "../../components/ui/useToast";
import { ApiError } from "../../lib/api/client";
import { loginUser } from "./api";
import { useAuth } from "./useAuth";

const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const { showToast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const response = await loginUser(values);
      setSession(response);
      showToast(`Welcome back, ${response.user.name}`);
      navigate("/");
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else {
        setServerError("Unable to sign in right now. Please try again.");
      }
    }
  };

  return (
    <main className="grid min-h-screen bg-slate-50 lg:grid-cols-2 dark:bg-slate-950">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-700 via-violet-700 to-slate-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-indigo-400/20 blur-3xl" />

        <div className="relative flex items-center gap-2.5 text-xl font-bold tracking-tight">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
            <Ticket className="h-5 w-5 text-white" />
          </div>
          <span>StagePass</span>
        </div>

        <div className="relative max-w-md space-y-6">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium backdrop-blur">
            <Sparkles className="h-3.5 w-3.5" />
            Instant, zero-oversell reservations
          </span>
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight">
            Unforgettable live moments, booked in seconds.
          </h2>
          <p className="text-base text-indigo-100/90">
            Browse curated concerts, conferences, sports finals, and theatre shows with live seat
            availability and instant digital passes.
          </p>

          <div className="grid gap-3 pt-2 text-sm text-indigo-100">
            <div className="flex items-center gap-3 rounded-xl bg-white/10 p-3 backdrop-blur-sm">
              <LockKeyhole className="h-5 w-5 shrink-0 text-indigo-200" />
              <span>Atomic seat locking guarantees your tickets are never double-booked.</span>
            </div>
            <div className="flex items-center gap-3 rounded-xl bg-white/10 p-3 backdrop-blur-sm">
              <CalendarCheck2 className="h-5 w-5 shrink-0 text-indigo-200" />
              <span>One-click cancellation anytime before the event starts.</span>
            </div>
          </div>
        </div>

        <p className="relative text-xs text-indigo-200/80">
          StagePass Ticketing Platform · Secured with Argon2 &amp; JWT
        </p>
      </section>

      <section className="flex items-center justify-center p-6 sm:p-10">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-lg shadow-slate-200/50 dark:border-slate-800 dark:bg-slate-900 dark:shadow-none"
        >
          <div className="flex items-center gap-2 text-indigo-600 lg:hidden">
            <Ticket className="h-6 w-6" />
            <span className="font-bold text-slate-900 dark:text-white">StagePass</span>
          </div>

          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Sign in to your account
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Discover upcoming events and manage your bookings.
          </p>

          <div className="mt-4 space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/70 p-3 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/40">
            <p className="font-semibold uppercase tracking-wide text-indigo-800 dark:text-indigo-200">
              Demo Credentials
            </p>
            <div className="flex items-center justify-between gap-2 rounded-lg bg-white/80 px-2.5 py-2 dark:bg-slate-900/70">
              <div className="min-w-0">
                <p className="font-medium text-slate-800 dark:text-slate-100">User Account</p>
                <p className="truncate font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  demo@example.com / Password123!
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setValue("email", "demo@example.com", { shouldValidate: true });
                  setValue("password", "Password123!", { shouldValidate: true });
                }}
              >
                Fill User
              </Button>
            </div>
            <div className="flex items-center justify-between gap-2 rounded-lg bg-white/80 px-2.5 py-2 dark:bg-slate-900/70">
              <div className="min-w-0">
                <p className="font-medium text-slate-800 dark:text-slate-100">Admin Account</p>
                <p className="truncate font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  admin@example.com / ChangeMe123!
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setValue("email", "admin@example.com", { shouldValidate: true });
                  setValue("password", "ChangeMe123!", { shouldValidate: true });
                }}
              >
                Fill Admin
              </Button>
            </div>
          </div>

          {serverError ? (
            <div className="mt-4">
              <ErrorAlert message={serverError} />
            </div>
          ) : null}

          <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="login-email"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Email address
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                {...register("email")}
                aria-invalid={Boolean(errors.email)}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 transition-colors focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              {errors.email ? (
                <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  {...register("password")}
                  aria-invalid={Boolean(errors.password)}
                  className="block w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-3.5 pr-10 text-sm text-slate-900 transition-colors focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide secret" : "Show secret"}
                  className="absolute right-2.5 top-2.5 rounded-md p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password ? (
                <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>
              ) : null}
            </div>

            <Button type="submit" size="lg" className="w-full" isLoading={isSubmitting}>
              Sign in
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-600 dark:text-slate-400">
            Don&apos;t have an account?{" "}
            <Link to="/register" className="font-semibold text-indigo-600 hover:text-indigo-500">
              Create one
            </Link>
          </p>

          <div className="mt-5 border-t border-slate-100 pt-4 text-center dark:border-slate-800">
            <Link
              to="/admin/login"
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              Event Organizer / Admin? Go to Admin Portal &rarr;
            </Link>
          </div>
        </motion.div>
      </section>
    </main>
  );
}
