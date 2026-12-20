import type { StockStatus } from "@/lib/types";

const STATUS_CONFIG: Record<
  StockStatus,
  { label: string; bg: string; dot: string; text: string }
> = {
  IN_STOCK: {
    label: "In Stock",
    bg: "bg-[#ECFDF5]",
    dot: "bg-[#10B981]",
    text: "text-[#065F46]",
  },
  LOW_STOCK: {
    label: "Low Stock",
    bg: "bg-[#FFFBEB]",
    dot: "bg-[#F59E0B]",
    text: "text-[#92400E]",
  },
  OUT_OF_STOCK: {
    label: "Out",
    bg: "bg-[#FFF1EE]",
    dot: "bg-[#FF5A36]",
    text: "text-[#9A2710]",
  },
  UNCONFIRMED: {
    label: "Unconfirmed",
    bg: "bg-[#F3F4F6]",
    dot: "bg-[#9CA3AF]",
    text: "text-[#374151]",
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
      className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#18132B] shadow-[2px_2px_0px_#18132B] font-bold whitespace-nowrap ${
        cfg.bg
      } ${cfg.text} ${compact ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-0.5 text-[11px]"}`}
    >
      <span
        className={`w-2 h-2 rounded-full border border-[#18132B] shrink-0 ${cfg.dot}`}
        aria-hidden="true"
      />
      <span>{cfg.label}</span>
    </span>
  );
}
