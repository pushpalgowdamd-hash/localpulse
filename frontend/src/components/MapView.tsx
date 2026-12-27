"use client";

import { useEffect, useMemo } from "react";
import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import Link from "next/link";
import type { ShopSummary, StockStatus } from "@/lib/types";

const DOT_COLOR: Record<StockStatus, string> = {
  IN_STOCK: "#10B981",
  LOW_STOCK: "#F59E0B",
  UNCONFIRMED: "transparent",
  OUT_OF_STOCK: "#F43F5E",
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shortLabel(name: string): string {
  const words = name.split(" ");
  if (words.length <= 2) return name;
  return `${words[0]} ${words[1]}`;
}

function createPillIcon(shop: ShopSummary, isSelected: boolean): L.DivIcon {
  const dotColor = DOT_COLOR[shop.primary_status] || "transparent";
  const isUnconfirmed = shop.primary_status === "UNCONFIRMED";
  const bg = isSelected ? "#F4F4F5" : "#111216";
  const fg = isSelected ? "#050507" : "#F4F4F5";
  const border = isSelected
    ? "1px solid #F4F4F5"
    : "1px solid rgba(255,255,255,0.16)";
  const dotStyle = isUnconfirmed
    ? `width:7px;height:7px;border-radius:9999px;border:1.5px solid #94A3B8;background:transparent;flex-shrink:0;`
    : `width:7px;height:7px;border-radius:9999px;background:${dotColor};flex-shrink:0;`;

  const html = `
    <div style="
      display:inline-flex;
      align-items:center;
      gap:6px;
      padding:5px 10px;
      border-radius:9999px;
      background:${bg};
      color:${fg};
      border:${border};
      box-shadow:0 4px 14px rgba(0,0,0,0.5);
      font-family:Inter,-apple-system,BlinkMacSystemFont,sans-serif;
      font-size:11px;
      font-weight:600;
      letter-spacing:-0.01em;
      white-space:nowrap;
      transform:translate(-50%,-50%);
    ">
      <span style="${dotStyle}"></span>
      <span>${escapeHtml(shortLabel(shop.name))}</span>
    </div>
  `;

  return L.divIcon({
    html,
    className: "localpulse-marker-icon",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function MapViewportController({
  shops,
  selectedShopId,
  center,
}: {
  shops: ShopSummary[];
  selectedShopId: string | null;
  center: [number, number];
}) {
  const map = useMap();

  useEffect(() => {
    if (selectedShopId) {
      const target = shops.find((s) => s.id === selectedShopId);
      if (target) {
        map.panTo([target.latitude, target.longitude], { animate: true, duration: 0.4 });
      }
    }
  }, [selectedShopId, shops, map]);

  useEffect(() => {
    if (!selectedShopId && shops.length > 0) {
      const bounds = L.latLngBounds(shops.map((s) => [s.latitude, s.longitude] as [number, number]));
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 16 });
    } else if (shops.length === 0) {
      map.setView(center, 15);
    }
  }, [shops, selectedShopId, center, map]);

  return null;
}

export function MapView({
  shops,
  selectedShopId,
  onSelectShop,
  center = [13.2793, 77.6257],
}: {
  shops: ShopSummary[];
  selectedShopId: string | null;
  onSelectShop: (shopId: string) => void;
  center?: [number, number];
}) {
  const icons = useMemo(() => {
    const map = new Map<string, L.DivIcon>();
    for (const shop of shops) {
      map.set(shop.id, createPillIcon(shop, shop.id === selectedShopId));
    }
    return map;
  }, [shops, selectedShopId]);

  return (
    <div className="relative w-full h-full min-h-[420px] bg-[#0A0B0D]">
      <MapContainer
        center={center}
        zoom={16}
        scrollWheelZoom={true}
        className="w-full h-full z-10"
        zoomControl={true}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <MapViewportController
          shops={shops}
          selectedShopId={selectedShopId}
          center={center}
        />
        {shops.map((shop) => (
          <Marker
            key={shop.id}
            position={[shop.latitude, shop.longitude]}
            icon={icons.get(shop.id)}
            zIndexOffset={shop.id === selectedShopId ? 500 : 100}
            eventHandlers={{
              click: () => onSelectShop(shop.id),
            }}
          >
            <Popup closeButton={false} className="localpulse-popup">
              <div className="min-w-[205px] p-1">
                <p className="text-[11px] uppercase tracking-[0.08em] text-[#A1A1AA] font-medium">
                  {shop.category}
                </p>
                <p className="text-[13px] font-semibold text-[#F4F4F5] mt-0.5 leading-snug">
                  {shop.name}
                </p>
                <p className="text-[12px] text-[#A1A1AA] tabular-nums mt-1">
                  Reliability {shop.reliability_score.toFixed(1)} / 100
                  {shop.distance_km !== null ? ` · ${shop.distance_km.toFixed(2)} km` : ""}
                </p>
                <Link
                  href={`/shop/${shop.id}`}
                  className="mt-2.5 inline-flex items-center justify-center rounded-full bg-[#F4F4F5] !text-[#050507] text-[11px] font-semibold px-3.5 py-1.5 hover:bg-white transition-colors"
                >
                  Open Inventory
                </Link>
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  );
}
