import type { StockStatus } from "@/lib/types";

const STATUS_CONFIG: Record<
  StockStatus,
  { label: string; dotClass: string; pillClass: string; pulse?: boolean }
> = {
  IN_STOCK: {
    label: "In Stock",
    dotClass: "bg-emerald-400",
    pillClass: "text-emerald-300 bg-emerald-500/10 border-emerald-500/25",
    pulse: true,
  },
  LOW_STOCK: {
    label: "Low Stock",
    dotClass: "bg-amber-400",
    pillClass: "text-amber-300 bg-amber-500/10 border-amber-500/25",
  },
  UNCONFIRMED: {
    label: "Unconfirmed",
    dotClass: "bg-transparent border-[1.5px] border-zinc-400",
    pillClass: "text-zinc-300 bg-zinc-500/10 border-zinc-500/25",
  },
  OUT_OF_STOCK: {
    label: "Out of Stock",
    dotClass: "bg-rose-400",
    pillClass: "text-rose-300 bg-rose-500/10 border-rose-500/25",
  },
};

export function StockIndicator({
  status,
  compact = false,
}: {
  status: StockStatus;
  compact?: boolean;
}) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.UNCONFIRMED;

  return (
    <span
      className={`inline-flex items-center gap-1.5 border rounded-full whitespace-nowrap font-medium ${
        cfg.pillClass
      } ${compact ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-[12px]"}`}
    >
      {cfg.pulse ? (
        <span className="relative flex h-[7px] w-[7px] shrink-0" aria-hidden="true">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-50" />
          <span className="relative inline-flex rounded-full h-[7px] w-[7px] bg-emerald-400" />
        </span>
      ) : (
        <span
          className={`w-[7px] h-[7px] rounded-full shrink-0 ${cfg.dotClass}`}
          aria-hidden="true"
        />
      )}
      <span>{cfg.label}</span>
    </span>
  );
}
