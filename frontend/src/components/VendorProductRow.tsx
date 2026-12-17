"use client";

import { motion } from "framer-motion";
import { formatINR, formatMinutesAgo } from "@/lib/api";
import type { Product } from "@/lib/types";
import { StockIndicator } from "./StockIndicator";

type SegmentedStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";

const SEGMENTS: {
  value: SegmentedStatus;
  label: string;
  activeText: string;
  activeBg: string;
}[] = [
  {
    value: "IN_STOCK",
    label: "In",
    activeText: "text-emerald-300",
    activeBg: "bg-emerald-500/15 border border-emerald-500/30",
  },
  {
    value: "LOW_STOCK",
    label: "Low",
    activeText: "text-amber-300",
    activeBg: "bg-amber-500/15 border border-amber-500/30",
  },
  {
    value: "OUT_OF_STOCK",
    label: "Out",
    activeText: "text-rose-300",
    activeBg: "bg-rose-500/15 border border-rose-500/30",
  },
];

export function VendorProductRow({
  product,
  onToggleStatus,
  isUpdating = false,
}: {
  product: Product;
  onToggleStatus: (productId: string, status: SegmentedStatus) => void;
  isUpdating?: boolean;
}) {
  const isUnconfirmed = product.effective_status === "UNCONFIRMED";

  return (
    <div className="py-4 px-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.025] transition-colors duration-150">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
            {product.category}
          </span>
          {product.is_festival_special && (
            <span className="text-[10px] font-medium uppercase tracking-[0.08em] px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-300">
              Festival Offer
            </span>
          )}
          {isUnconfirmed && (
            <StockIndicator status="UNCONFIRMED" compact />
          )}
        </div>

        <p className="text-[15px] font-medium text-[#F4F4F5] mt-1 truncate">
          {product.name}
        </p>

        <div className="flex items-center gap-3 mt-1 text-[12px] text-[#A1A1AA] tabular-nums">
          <span>
            {product.offer_price !== null ? (
              <>
                <span className="text-emerald-300 font-semibold">
                  {formatINR(product.offer_price)}
                </span>{" "}
                <span className="line-through text-[#71717A]">
                  {formatINR(product.mrp)}
                </span>
              </>
            ) : (
              <span className="text-[#F4F4F5] font-medium">
                {formatINR(product.mrp)}
              </span>
            )}
          </span>
          <span className="text-white/10">|</span>
          <span>Updated {formatMinutesAgo(product.minutes_since_update)}</span>
          <span className="text-white/10">|</span>
          <span className="text-[#71717A]">TTL {product.ttl_hours}h</span>
        </div>
      </div>

      <div
        className="inline-flex items-center bg-[#0A0B0D]/90 p-1 rounded-full border border-white/[0.10] self-start sm:self-center shrink-0"
        role="group"
        aria-label={`Stock status for ${product.name}`}
      >
        {SEGMENTS.map((seg) => {
          const isActive =
            !isUnconfirmed && product.effective_status === seg.value;
          return (
            <motion.button
              key={seg.value}
              type="button"
              aria-pressed={isActive}
              whileTap={{ scale: 0.96 }}
              disabled={isUpdating}
              onClick={() => onToggleStatus(product.id, seg.value)}
              className={`relative px-4 py-1.5 rounded-full text-[12px] font-medium transition-colors duration-150 ${
                isActive
                  ? seg.activeText
                  : "text-[#A1A1AA] hover:text-[#F4F4F5]"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId={`seg-${product.id}`}
                  transition={{ type: "spring", stiffness: 450, damping: 32 }}
                  className={`absolute inset-0 rounded-full ${seg.activeBg}`}
                />
              )}
              <span className="relative z-10">{seg.label}</span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
