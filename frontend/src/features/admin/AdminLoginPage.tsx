import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { ErrorAlert } from "../../components/ui/ErrorAlert";
import { useToast } from "../../components/ui/useToast";
import { ApiError } from "../../lib/api/client";
import { loginUser } from "../auth/api";
import { useAuth } from "../auth/useAuth";

const adminLoginSchema = z.object({
  email: z.string().email("Please enter a valid admin email"),
  password: z.string().min(1, "Password is required"),
});

type AdminLoginFormValues = z.infer<typeof adminLoginSchema>;

export function AdminLoginPage() {
  const navigate = useNavigate();
  const { setSession } = useAuth();
  const { showToast } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<AdminLoginFormValues>({
    resolver: zodResolver(adminLoginSchema),
  });

  const onSubmit = async (values: AdminLoginFormValues) => {
    setServerError(null);
    try {
      const response = await loginUser(values);
      if (response.user.role !== "ADMIN") {
        setServerError(
          "This portal is restricted to Administrators. Please sign in on the User Portal."
        );
        return;
      }
      setSession(response);
      showToast(`Signed in to Admin Portal as ${response.user.name}`);
      navigate("/admin/events");
    } catch (err) {
      if (err instanceof ApiError) {
        setServerError(err.message);
      } else {
        setServerError("Unable to sign in right now. Please try again.");
      }
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 p-4 text-slate-100">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-8 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-indigo-400">
            <ShieldCheck className="h-6 w-6" />
            <span className="font-bold text-white">StagePass Admin Portal</span>
          </div>
          <Link
            to="/login"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            User Login
          </Link>
        </div>

        <h1 className="mt-5 text-2xl font-bold tracking-tight text-white">
          Administrator Sign In
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Manage event catalogue, pricing, and seat capacity.
        </p>

        {import.meta.env.DEV ? (
          <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-indigo-900/60 bg-indigo-950/40 px-3 py-2.5 text-xs text-indigo-200">
            <div>
              <p className="font-semibold">Local Dev Admin</p>
              <p className="font-mono text-indigo-300">admin@example.com / ChangeMe123!</p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setValue("email", "admin@example.com");
                setValue("password", "ChangeMe123!");
              }}
            >
              Fill
            </Button>
          </div>
        ) : null}

        {serverError ? (
          <div className="mt-4">
            <ErrorAlert message={serverError} />
          </div>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-email" className="block text-sm font-medium text-slate-200">
              Admin email
            </label>
            <input
              id="admin-email"
              type="email"
              autoComplete="email"
              {...register("email")}
              aria-invalid={Boolean(errors.email)}
              className="mt-1 block w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
            {errors.email ? (
              <p className="mt-1 text-xs text-rose-400">{errors.email.message}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-sm font-medium text-slate-200">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              {...register("password")}
              aria-invalid={Boolean(errors.password)}
              className="mt-1 block w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
            {errors.password ? (
              <p className="mt-1 text-xs text-rose-400">{errors.password.message}</p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" isLoading={isSubmitting}>
            Sign in to Admin Portal
          </Button>
        </form>
      </div>
    </main>
  );
}
