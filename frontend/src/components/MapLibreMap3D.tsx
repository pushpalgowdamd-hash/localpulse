"use client";

import Link from "next/link";
import maplibregl from "maplibre-gl";
import { ArrowUpRight, Compass, Crosshair, MapPin } from "lucide-react";
import { useEffect, useRef } from "react";
import { formatDistance } from "@/lib/api";
import type { ShopSummary, StockStatus } from "@/lib/types";
import { StockIndicator } from "./StockIndicator";

const PIN_COLOR: Record<StockStatus, string> = {
  IN_STOCK: "#10B981",
  LOW_STOCK: "#FFCC29",
  OUT_OF_STOCK: "#FF5A36",
  UNCONFIRMED: "#E5E7EB",
};

const PIN_TEXT: Record<StockStatus, string> = {
  IN_STOCK: "#FFFFFF",
  LOW_STOCK: "#18132B",
  OUT_OF_STOCK: "#FFFFFF",
  UNCONFIRMED: "#18132B",
};

function shortShopName(name: string): string {
  const parts = name.split(" ");
  return parts.length <= 2 ? name : `${parts[0]} ${parts[1]}`;
}

export function MapLibreMap3D({
  shops,
  userLat,
  userLng,
  hasRealUserLocation,
  selectedShopId,
  onSelectShop,
  onLocateMe,
  isLocating = false,
}: {
  shops: ShopSummary[];
  userLat: number | null;
  userLng: number | null;
  hasRealUserLocation: boolean;
  selectedShopId: string | null;
  onSelectShop: (shopId: string) => void;
  onLocateMe?: () => void;
  isLocating?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const hasFittedRef = useRef(false);
  const hasFittedWithUserRef = useRef(false);

  const selectedShop =
    shops.find((s) => s.id === selectedShopId) || shops[0] || null;

  // Initialize MapLibre 3D Geo-Map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] =
      userLng !== null && userLat !== null
        ? [userLng, userLat]
        : shops.length > 0
        ? [shops[0].longitude, shops[0].latitude]
        : [77.6257, 13.2793];

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: initialCenter,
      zoom: 14.5,
      pitch: 50,
      bearing: -16,
      antialias: true,
    });

    map.addControl(
      new maplibregl.NavigationControl({ visualizePitch: true }),
      "top-right"
    );

    map.on("load", () => {
      // Warm LocalPulse tint on land / background layers if present
      const style = map.getStyle();
      for (const layer of style?.layers || []) {
        if (layer.type === "background") {
          try {
            map.setPaintProperty(layer.id, "background-color", "#FFF8EB");
          } catch {
            // ignore
          }
        }
        if (layer.id.toLowerCase().includes("park") && layer.type === "fill") {
          try {
            map.setPaintProperty(layer.id, "fill-color", "#D1FAE5");
          } catch {
            // ignore
          }
        }
        if (layer.id.toLowerCase().includes("water") && layer.type === "fill") {
          try {
            map.setPaintProperty(layer.id, "fill-color", "#BFDBFE");
          } catch {
            // ignore
          }
        }
        if (layer.type === "fill-extrusion") {
          try {
            map.setPaintProperty(layer.id, "fill-extrusion-color", "#FDE68A");
            map.setPaintProperty(layer.id, "fill-extrusion-opacity", 0.78);
          } catch {
            // ignore
          }
        }
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      hasFittedRef.current = false;
    };
  }, []);

  // Update User Human Avatar Marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }

    if (hasRealUserLocation && userLat !== null && userLng !== null) {
      const el = document.createElement("div");
      el.style.position = "relative";
      el.style.display = "flex";
      el.style.flexDirection = "column";
      el.style.alignItems = "center";
      el.style.cursor = "pointer";
      el.innerHTML = `
        <div style="
          position:relative;
          display:flex;
          align-items:center;
          justify-content:center;
          width:44px;
          height:44px;
        ">
          <span style="
            position:absolute;
            inset:0;
            border-radius:9999px;
            background:rgba(43,80,236,0.28);
            animation:ping 1.8s cubic-bezier(0,0,0.2,1) infinite;
          "></span>
          <div style="
            position:relative;
            width:34px;
            height:34px;
            border-radius:9999px;
            background:#2B50EC;
            border:2.5px solid #18132B;
            box-shadow:2px 2px 0px #18132B;
            display:flex;
            align-items:center;
            justify-content:center;
          ">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="7" r="4"></circle>
              <path d="M5.5 21a6.5 6.5 0 0 1 13 0"></path>
            </svg>
          </div>
        </div>
        <span style="
          margin-top:2px;
          padding:2px 8px;
          border-radius:9999px;
          background:#18132B;
          color:#FFFFFF;
          font-size:10px;
          font-weight:800;
          letter-spacing:0.04em;
          border:1.5px solid #FFFFFF;
          box-shadow:1.5px 1.5px 0px rgba(24,19,43,0.4);
          white-space:nowrap;
        ">YOU</span>
      `;

      userMarkerRef.current = new maplibregl.Marker({
        element: el,
        anchor: "bottom",
      })
        .setLngLat([userLng, userLat])
        .addTo(map);
    }
  }, [hasRealUserLocation, userLat, userLng]);

  // Update Shop Markers & fitBounds cleanly to all valid shop coordinates
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const m of markersRef.current) {
      m.remove();
    }
    markersRef.current = [];

    const validShops = shops
      .map((shop) => ({
        shop,
        lat: Number(shop.latitude),
        lng: Number(shop.longitude),
      }))
      .filter(
        ({ lat, lng }) =>
          Number.isFinite(lat) &&
          Number.isFinite(lng) &&
          Math.abs(lat) <= 90 &&
          Math.abs(lng) <= 180
      );

    for (const { shop, lat, lng } of validShops) {
      const isActive = shop.id === selectedShop?.id;
      const pinBg = PIN_COLOR[shop.primary_status] || "#E5E7EB";

      const el = document.createElement("button");
      el.type = "button";
      el.style.display = "flex";
      el.style.flexDirection = "column";
      el.style.alignItems = "center";
      el.style.cursor = "pointer";
      el.style.background = "transparent";
      el.style.border = "none";
      el.style.padding = "0";
      el.style.transform = isActive ? "scale(1.12)" : "scale(1)";
      el.style.transition = "transform 150ms ease";
      el.style.zIndex = isActive ? "30" : "10";

      el.innerHTML = `
        <div style="
          display:inline-flex;
          align-items:center;
          gap:5px;
          padding:5px 9px;
          border-radius:9999px;
          background:${isActive ? "#18132B" : "#FFFFFF"};
          color:${isActive ? "#FFFFFF" : "#18132B"};
          border:2px solid #18132B;
          box-shadow:${isActive ? "3px 3px 0px #FF5A36" : "2px 2px 0px #18132B"};
          font-family:var(--font-body),Inter,sans-serif;
          font-size:11px;
          font-weight:700;
          white-space:nowrap;
        ">
          <span style="
            width:9px;
            height:9px;
            border-radius:9999px;
            background:${pinBg};
            border:1.5px solid #18132B;
            flex-shrink:0;
          "></span>
          <span>${shortShopName(shop.name)}</span>
        </div>
        <div style="
          width:0;
          height:0;
          border-left:6px solid transparent;
          border-right:6px solid transparent;
          border-top:7px solid #18132B;
          margin-top:-1px;
        "></div>
      `;

      el.addEventListener("click", (e) => {
        e.stopPropagation();
        onSelectShop(shop.id);
        map.easeTo({
          center: [lng, lat],
          pitch: 52,
          duration: 500,
        });
      });

      const marker = new maplibregl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([lng, lat])
        .addTo(map);
      markersRef.current.push(marker);
    }

    // Fit cleanly to valid shop markers so all 6 pins stay separated and readable
    if (!hasFittedRef.current && validShops.length > 0) {
      const bounds = new maplibregl.LngLatBounds();
      for (const { lng, lat } of validShops) {
        bounds.extend([lng, lat]);
      }
      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, {
          padding: { top: 64, right: 64, bottom: 140, left: 64 },
          maxZoom: 16.5,
          pitch: 45,
          bearing: -12,
          duration: 650,
        });
        hasFittedRef.current = true;
      }
    }
  }, [shops, selectedShop?.id, hasRealUserLocation, userLat, userLng, onSelectShop]);

  const handleFitAllShops = () => {
    const map = mapRef.current;
    if (!map) return;
    const bounds = new maplibregl.LngLatBounds();
    for (const s of shops) {
      const lat = Number(s.latitude);
      const lng = Number(s.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        bounds.extend([lng, lat]);
      }
    }
    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, {
        padding: { top: 64, right: 64, bottom: 140, left: 64 },
        maxZoom: 16.5,
        pitch: 45,
        bearing: -12,
        duration: 600,
      });
    }
  };

  return (
    <div className="relative w-full h-full min-h-[420px] rounded-[28px] overflow-hidden border-[2.5px] border-[#18132B] shadow-[6px_6px_0px_#18132B] bg-[#FFF8EB]">
      <div ref={containerRef} className="w-full h-full min-h-[420px]" />

      {/* Top-Left Hint + Locate Me */}
      <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border-2 border-[#18132B] shadow-[2px_2px_0px_#18132B] text-[11px] font-bold text-[#18132B]">
          <Compass className="w-3.5 h-3.5 text-[#2B50EC]" strokeWidth={2.4} />
          Drag to rotate 3D
        </span>

        {shops.length > 0 && (
          <button
            type="button"
            onClick={handleFitAllShops}
            className="nb-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white text-[11px] font-extrabold text-[#18132B] hover:bg-[#FFCC29]"
          >
            <MapPin className="w-3.5 h-3.5 text-[#FF5A36]" strokeWidth={2.4} />
            View all shops
          </button>
        )}

        {onLocateMe && (
          <button
            type="button"
            onClick={() => {
              hasFittedRef.current = false;
              hasFittedWithUserRef.current = false;
              onLocateMe();
            }}
            className="nb-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFCC29] text-[11px] font-extrabold text-[#18132B]"
          >
            <Crosshair className="w-3.5 h-3.5" strokeWidth={2.4} />
            {isLocating ? "Locating..." : "Locate Me"}
          </button>
        )}
      </div>

      {/* Floating Selected Shop Preview Card */}
      {selectedShop && (
        <div className="absolute bottom-3 left-3 right-3 z-20 rounded-2xl bg-white border-2 border-[#18132B] shadow-[4px_4px_0px_#18132B] p-3.5 flex items-center justify-between gap-3">
          {selectedShop.photo_url && (
            <div className="w-14 h-14 rounded-xl border-[1.5px] border-[#18132B] overflow-hidden shrink-0 bg-[#FFF8EB]">
              <img
                src={selectedShop.photo_url}
                alt={selectedShop.name}
                className="w-full h-full object-cover"
              />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[10px] font-extrabold uppercase tracking-[0.08em] text-[#2B50EC]">
                {selectedShop.category}
              </span>
              <StockIndicator status={selectedShop.primary_status} compact />
            </div>
            <p className="font-display text-[15px] font-extrabold text-[#18132B] truncate mt-0.5">
              {selectedShop.name}
            </p>
            <p className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#18132B]/70 tabular-nums">
              <MapPin className="w-3 h-3 text-[#FF5A36]" strokeWidth={2.4} />
              <span>{formatDistance(selectedShop.distance_km)}</span>
              <span>·</span>
              <span>{selectedShop.products_count} items</span>
            </p>
          </div>

          <Link
            href={`/shop/${selectedShop.id}`}
            className="nb-btn shrink-0 inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#18132B] text-white text-[12px] font-bold hover:bg-[#FF5A36]"
          >
            See shop
            <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2.4} />
          </Link>
        </div>
      )}
    </div>
  );
}
