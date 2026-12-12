import { useEffect, useState } from "react";
import { CreditCard, Landmark, Lock, ShieldCheck, Smartphone } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { ErrorAlert } from "../../components/ui/ErrorAlert";
import { Modal } from "../../components/ui/Modal";
import type { RazorpayOrderResponse } from "../../lib/api/types";

interface RazorpayCheckoutModalProps {
  order: RazorpayOrderResponse | null;
  isSubmitting: boolean;
  error: string | null;
  onConfirmPay: (order: RazorpayOrderResponse) => void;
  onCancelCheckout: (order: RazorpayOrderResponse) => void;
}

type PaymentMethod = "UPI" | "CARD" | "NETBANKING";

export function RazorpayCheckoutModal({
  order,
  isSubmitting,
  error,
  onConfirmPay,
  onCancelCheckout,
}: RazorpayCheckoutModalProps) {
  const [method, setMethod] = useState<PaymentMethod>("UPI");
  const [secondsLeft, setSecondsLeft] = useState(600);

  useEffect(() => {
    if (!order) return;
    const updateRemaining = () => {
      const diff = Math.max(
        0,
        Math.floor((Date.parse(order.hold_expires_at) - Date.now()) / 1000)
      );
      setSecondsLeft(diff);
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [order]);

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const secs = String(secondsLeft % 60).padStart(2, "0");
  const displayAmount = order ? (order.amount_minor / 100).toFixed(2) : "0.00";

  return (
    <Modal
      open={order !== null}
      onClose={() => {
        if (order && !isSubmitting) onCancelCheckout(order);
      }}
      title="Razorpay Checkout"
    >
      {order ? (
        <div className="space-y-5">
          <div className="rounded-2xl bg-gradient-to-r from-[#072654] to-[#1e40af] p-4 text-white">
            <div className="flex items-center justify-between text-xs text-blue-100">
              <span className="inline-flex items-center gap-1 font-semibold">
                <ShieldCheck className="h-4 w-4 text-emerald-300" />
                Razorpay Test Sandbox
              </span>
              <span className="rounded bg-white/15 px-2 py-0.5 font-mono">
                Hold {mins}:{secs}
              </span>
            </div>
            <p className="mt-2 text-sm font-medium text-blue-100">{order.event_name}</p>
            <div className="mt-1 flex items-baseline justify-between">
              <p className="text-2xl font-extrabold">
                {order.currency} {displayAmount}
              </p>
              <span className="font-mono text-[11px] text-blue-200">{order.order_id}</span>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Select Payment Method
            </p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "UPI", label: "UPI / QR", icon: Smartphone },
                  { id: "CARD", label: "Card", icon: CreditCard },
                  { id: "NETBANKING", label: "Netbanking", icon: Landmark },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMethod(id)}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-xs font-semibold transition-all ${
                    method === id
                      ? "border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-200"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
            {method === "UPI"
              ? "Simulated UPI ID: success@razorpay (HMAC-SHA256 verified on server)"
              : method === "CARD"
                ? "Simulated Test Card: 4111 •••• •••• 1111 (HMAC-SHA256 verified on server)"
                : "Simulated Bank: HDFC Netbanking Test (HMAC-SHA256 verified on server)"}
          </div>

          {error ? <ErrorAlert message={error} /> : null}

          <div className="flex flex-col gap-2">
            <Button
              size="lg"
              className="w-full bg-[#3395ff] hover:bg-[#2280e8]"
              isLoading={isSubmitting}
              onClick={() => onConfirmPay(order)}
            >
              <Lock className="h-4 w-4" />
              Pay {order.currency} {displayAmount} Now
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={isSubmitting}
              onClick={() => onCancelCheckout(order)}
            >
              Cancel &amp; Release Seats
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
