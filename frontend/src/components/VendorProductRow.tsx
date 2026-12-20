"use client";

import { formatINR, formatMinutesAgo } from "@/lib/api";
import type { Product } from "@/lib/types";
import { StockIndicator } from "./StockIndicator";

type SegmentedStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";

const SEGMENTS: {
  value: SegmentedStatus;
  label: string;
  activeClass: string;
}[] = [
  {
    value: "IN_STOCK",
    label: "In",
    activeClass: "bg-[#10B981] text-[#18132B] border-[#18132B]",
  },
  {
    value: "LOW_STOCK",
    label: "Low",
    activeClass: "bg-[#FFCC29] text-[#18132B] border-[#18132B]",
  },
  {
    value: "OUT_OF_STOCK",
    label: "Out",
    activeClass: "bg-[#FF5A36] text-white border-[#18132B]",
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
  const ttlMinutes = Math.max(60, (product.ttl_hours || 24) * 60);
  const freshnessPct = Math.max(
    0,
    Math.min(100, Math.round((1 - product.minutes_since_update / ttlMinutes) * 100))
  );
  const barColor =
    isUnconfirmed || freshnessPct <= 15
      ? "bg-[#FF5A36]"
      : freshnessPct <= 40
      ? "bg-[#FFCC29]"
      : "bg-[#10B981]";

  return (
    <div className="py-4 px-5 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#FFF8EB]/60 transition-colors">
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/55">
            {product.category}
          </span>
          {product.brand && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#FFF8EB] border border-[#18132B]/40 text-[#18132B]/75">
              {product.brand}
            </span>
          )}
          {product.is_festival_special && (
            <span className="text-[10px] font-bold uppercase tracking-[0.05em] px-2 py-0.5 rounded bg-[#FFCC29] border border-[#18132B] text-[#18132B]">
              Festival Offer
            </span>
          )}
          {isUnconfirmed && <StockIndicator status="UNCONFIRMED" compact />}
        </div>

        <p className="text-[15px] font-bold text-[#18132B] truncate">
          {product.name}
        </p>

        <div className="flex items-center gap-3 text-[12px] font-medium text-[#18132B]/65 tabular-nums flex-wrap">
          <span>
            {product.offer_price !== null ? (
              <>
                <span className="text-[#047857] font-bold">
                  {formatINR(product.offer_price)}
                </span>{" "}
                <span className="line-through text-[#18132B]/40">
                  {formatINR(product.mrp)}
                </span>
              </>
            ) : (
              <span className="text-[#18132B] font-bold">
                {formatINR(product.mrp)}
              </span>
            )}
          </span>
          {product.quantity !== null && product.quantity !== undefined && (
            <span>Qty: {product.quantity}</span>
          )}
          <span>Updated {formatMinutesAgo(product.minutes_since_update)}</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-16 h-1.5 rounded-full bg-[#18132B]/10 overflow-hidden inline-block">
              <span
                className={`block h-full rounded-full ${barColor}`}
                style={{ width: `${freshnessPct}%` }}
              />
            </span>
            <span className="text-[11px] font-semibold">
              TTL {product.ttl_hours}h
            </span>
          </span>
        </div>
      </div>

      <div
        className="inline-flex items-center gap-1 bg-[#FFF8EB] p-1 rounded-lg border-[1.5px] border-[#18132B] self-start md:self-center shrink-0"
        role="group"
        aria-label={`Stock status for ${product.name}`}
      >
        {SEGMENTS.map((seg) => {
          const isActive =
            !isUnconfirmed && product.effective_status === seg.value;
          return (
            <button
              key={seg.value}
              type="button"
              aria-pressed={isActive}
              disabled={isUpdating}
              onClick={() => onToggleStatus(product.id, seg.value)}
              className={`px-3.5 py-1.5 rounded-md text-[12px] font-bold border transition-colors ${
                isActive
                  ? seg.activeClass
                  : "border-transparent text-[#18132B]/65 hover:text-[#18132B] hover:bg-white"
              }`}
            >
              {seg.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
