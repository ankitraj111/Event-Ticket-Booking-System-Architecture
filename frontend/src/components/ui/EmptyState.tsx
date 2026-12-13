import type { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
      <svg
        width="120"
        height="88"
        viewBox="0 0 120 88"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="mb-4"
      >
        <rect
          x="16"
          y="16"
          width="88"
          height="56"
          rx="12"
          className="fill-rose-50 stroke-rose-200 dark:fill-slate-800 dark:stroke-slate-700"
          strokeWidth="2"
        />
        <path
          d="M32 38H88M32 50H66"
          className="stroke-rose-300 dark:stroke-slate-600"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <circle cx="84" cy="24" r="14" className="fill-[#f05537]/15" />
        <path
          d="M84 18V24L88 26"
          className="stroke-[#f05537]"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="24" cy="64" r="6" className="fill-violet-500/20" />
      </svg>
      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
