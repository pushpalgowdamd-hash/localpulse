"use client";

import "maplibre-gl/dist/maplibre-gl.css";

import Link from "next/link";
import maplibregl from "maplibre-gl";
import { Compass, Layers, Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ShopSummary, StockStatus } from "@/lib/types";

const OPENFREEMAP_LIBERTY = "https://tiles.openfreemap.org/styles/liberty";
const OPENFREEMAP_BRIGHT = "https://tiles.openfreemap.org/styles/bright";

const FALLBACK_CENTER: [number, number] = [77.6257, 13.249]; // [lng, lat] Chapparakallu
const DEFAULT_PITCH = 58;
const DEFAULT_BEARING = -15;

const CATEGORY_STYLE: Record<string, { color: string; emoji: string }> = {
  kirana: { color: "#10B981", emoji: "🛒" },
  "sweet shop": { color: "#F59E0B", emoji: "🍬" },
  sweets: { color: "#F59E0B", emoji: "🍬" },
  vegetables: { color: "#84CC16", emoji: "🥬" },
  bakery: { color: "#F43F5E", emoji: "🥐" },
  "chats & snacks": { color: "#F97316", emoji: "🍛" },
  chats: { color: "#F97316", emoji: "🍛" },
  "fancy & general": { color: "#8B5CF6", emoji: "🎁" },
  dairy: { color: "#0EA5E9", emoji: "🥛" },
};

const STOCK_BADGE: Record<StockStatus, { color: string; label: string }> = {
  IN_STOCK: { color: "#10B981", label: "In Stock" },
  LOW_STOCK: { color: "#F59E0B", label: "Low Stock" },
  OUT_OF_STOCK: { color: "#F43F5E", label: "Out of Stock" },
  UNCONFIRMED: { color: "#94A3B8", label: "Unconfirmed" },
};

function getCategoryStyle(category: string): { color: string; emoji: string } {
  const lower = (category || "").trim().toLowerCase();
  if (CATEGORY_STYLE[lower]) return CATEGORY_STYLE[lower];
  for (const [key, val] of Object.entries(CATEGORY_STYLE)) {
    if (lower.includes(key)) return val;
  }
  return { color: "#10B981", emoji: "🏪" };
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function shortLabel(name: string): string {
  const words = name.split(" ");
  return words.length <= 2 ? name : `${words[0]} ${words[1]}`;
}

function formatDist(km: number | null | undefined): string {
  if (km === null || km === undefined || Number.isNaN(km)) return "Nearby";
  if (km < 1) return `${Math.max(10, Math.round(km * 1000))} m away`;
  return `${km.toFixed(1)} km away`;
}

function ensure3DBuildingsLayer(map: maplibregl.Map) {
  const style = map.getStyle();
  if (!style || !style.layers) return;

  // Check if a fill-extrusion building layer already exists
  const hasExtrusion = style.layers.some(
    (l) => l.type === "fill-extrusion" && l.id.toLowerCase().includes("building")
  );
  if (hasExtrusion) {
    try {
      const existing = style.layers.find(
        (l) => l.type === "fill-extrusion" && l.id.toLowerCase().includes("building")
      );
      if (existing) {
        map.setPaintProperty(existing.id, "fill-extrusion-opacity", 0.88);
        map.setPaintProperty(existing.id, "fill-extrusion-color", [
          "interpolate",
          ["linear"],
          ["coalesce", ["get", "render_height"], ["get", "height"], 8],
          0,
          "#F3EEE3",
          12,
          "#E6DFD2",
          30,
          "#D6CEC0",
        ]);
      }
    } catch {
      // ignore if style expression differs
    }
    return;
  }

  // Find a vector source containing buildings
  const sourceId = Object.keys(style.sources || {}).find(
    (id) =>
      id.toLowerCase().includes("openmaptiles") ||
      id.toLowerCase().includes("composite") ||
      id.toLowerCase().includes("building")
  );
  if (!sourceId) return;

  const firstSymbolLayer = style.layers.find((l) => l.type === "symbol")?.id;

  try {
    map.addLayer(
      {
        id: "snap-3d-buildings",
        source: sourceId,
        "source-layer": "building",
        type: "fill-extrusion",
        minzoom: 13.5,
        paint: {
          "fill-extrusion-color": [
            "interpolate",
            ["linear"],
            ["coalesce", ["get", "render_height"], ["get", "height"], 10],
            0,
            "#F5F0E6",
            15,
            "#E5DDCF",
            40,
            "#CFC5B4",
          ],
          "fill-extrusion-height": [
            "interpolate",
            ["linear"],
            ["zoom"],
            13.5,
            0,
            14.5,
            ["coalesce", ["get", "render_height"], ["get", "height"], 10],
          ],
          "fill-extrusion-base": [
            "coalesce",
            ["get", "render_min_height"],
            ["get", "min_height"],
            0,
          ],
          "fill-extrusion-opacity": 0.88,
        },
      },
      firstSymbolLayer
    );
  } catch {
    // ignore if layer already added or source-layer absent
  }
}

export function MapView({
  shops,
  selectedShopId,
  onSelectShop,
  userLat,
  userLng,
  hasRealUserLocation,
  onLocateMe,
  isLocating = false,
  center,
}: {
  shops: ShopSummary[];
  selectedShopId: string | null;
  onSelectShop: (shopId: string) => void;
  userLat?: number | null;
  userLng?: number | null;
  hasRealUserLocation?: boolean;
  onLocateMe?: () => void;
  isLocating?: boolean;
  center?: [number, number]; // optional [lat, lng] legacy compat
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const shopMarkersRef = useRef<maplibregl.Marker[]>([]);
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const didFallbackStyleRef = useRef(false);
  const didFitInitialRef = useRef(false);
  const didFitWithGpsRef = useRef(false);

  const [is3D, setIs3D] = useState(true);
  const [internalCoords, setInternalCoords] = useState<{
    lat: number;
    lng: number;
    isReal: boolean;
  } | null>(null);
  const [activeShopId, setActiveShopId] = useState<string | null>(selectedShopId);

  useEffect(() => {
    setActiveShopId(selectedShopId);
  }, [selectedShopId]);

  // Self-managed geolocation only when parent doesn't supply coordinates
  useEffect(() => {
    if (userLat !== undefined || typeof window === "undefined" || !("geolocation" in navigator)) {
      return;
    }

    const onSuccess = (pos: GeolocationPosition) => {
      setInternalCoords({
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        isReal: true,
      });
    };

    const onError = () => {
      setInternalCoords((prev) =>
        prev ?? {
          lat: center ? center[0] : FALLBACK_CENTER[1],
          lng: center ? center[1] : FALLBACK_CENTER[0],
          isReal: false,
        }
      );
    };

    navigator.geolocation.getCurrentPosition(onSuccess, onError, {
      enableHighAccuracy: true,
      timeout: 8000,
      maximumAge: 60_000,
    });

    const watchId = navigator.geolocation.watchPosition(onSuccess, () => {}, {
      enableHighAccuracy: false,
      timeout: 15000,
      maximumAge: 60_000,
    });

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [userLat, center]);

  const effectiveLat =
    userLat !== null && userLat !== undefined
      ? userLat
      : internalCoords?.lat ?? (center ? center[0] : FALLBACK_CENTER[1]);
  const effectiveLng =
    userLng !== null && userLng !== undefined
      ? userLng
      : internalCoords?.lng ?? (center ? center[1] : FALLBACK_CENTER[0]);
  const effectiveIsReal =
    hasRealUserLocation !== undefined
      ? Boolean(hasRealUserLocation)
      : Boolean(internalCoords?.isReal);

  const selectedShop =
    shops.find((s) => s.id === (activeShopId ?? selectedShopId)) || null;

  // Initialize MapLibre 3D Map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialLngLat: [number, number] =
      shops.length > 0
        ? [shops[0].longitude, shops[0].latitude]
        : [effectiveLng, effectiveLat];

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: OPENFREEMAP_LIBERTY,
      center: initialLngLat,
      zoom: 15.6,
      pitch: DEFAULT_PITCH,
      bearing: DEFAULT_BEARING,
      maxPitch: 75,
      antialias: true,
      attributionControl: false,
    });

    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      "bottom-right"
    );

    map.on("style.load", () => {
      ensure3DBuildingsLayer(map);
    });

    map.on("error", (evt) => {
      if (!didFallbackStyleRef.current && evt?.error && String(evt.error).includes("style")) {
        didFallbackStyleRef.current = true;
        map.setStyle(OPENFREEMAP_BRIGHT);
      }
    });

    map.on("pitchend", () => {
      setIs3D(map.getPitch() >= 20);
    });

    mapRef.current = map;

    return () => {
      for (const m of shopMarkersRef.current) m.remove();
      shopMarkersRef.current = [];
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update User / Chapparakallu Live Location Marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const labelText = effectiveIsReal ? "YOU" : "Chapparakallu";
    const el = document.createElement("div");
    el.style.cssText =
      "display:flex;flex-direction:column;align-items:center;pointer-events:none;transform:translateY(-6px);";
    el.innerHTML = `
      <div style="
        margin-bottom:4px;
        padding:2px 9px;
        border-radius:9999px;
        background:#18132B;
        color:#FFFFFF;
        font-family:Inter,-apple-system,BlinkMacSystemFont,sans-serif;
        font-size:10px;
        font-weight:800;
        letter-spacing:0.05em;
        border:1.5px solid #FFFFFF;
        box-shadow:0 4px 12px rgba(24,19,43,0.3);
        white-space:nowrap;
      ">${escapeHtml(labelText)}</div>
      <div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;">
        <span style="
          position:absolute;
          left:50%;
          top:50%;
          width:44px;
          height:44px;
          border-radius:9999px;
          background:rgba(14,165,233,0.42);
          animation:snap-radar-pulse 2s ease-out infinite;
        "></span>
        <div style="
          position:relative;
          width:40px;
          height:40px;
          border-radius:9999px;
          background:linear-gradient(135deg,#0EA5E9,#2B50EC);
          border:3px solid #FFFFFF;
          box-shadow:0 8px 20px rgba(43,80,236,0.45);
          display:flex;
          align-items:center;
          justify-content:center;
          font-size:20px;
          line-height:1;
        ">🧑</div>
      </div>
    `;

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
    }
    userMarkerRef.current = new maplibregl.Marker({
      element: el,
      anchor: "center",
    })
      .setLngLat([effectiveLng, effectiveLat])
      .addTo(map);
  }, [effectiveLat, effectiveLng, effectiveIsReal]);

  // Update Floating 3D Sticker Shop Pins + Auto-Fit Camera
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const m of shopMarkersRef.current) {
      m.remove();
    }
    shopMarkersRef.current = [];

    for (const shop of shops) {
      const cat = getCategoryStyle(shop.category);
      const isSelected = shop.id === (activeShopId ?? selectedShopId);
      const isActive = shop.primary_status === "IN_STOCK";

      const el = document.createElement("button");
      el.type = "button";
      el.setAttribute("aria-label", `${shop.name} (${shop.category})`);
      el.style.cssText =
        "position:relative;display:flex;flex-direction:column;align-items:center;background:transparent;border:none;padding:0;cursor:pointer;";
      el.style.zIndex = isSelected ? "40" : "15";

      const pulseRing = isActive
        ? `<span style="
            position:absolute;
            left:50%;
            top:62%;
            width:56px;
            height:56px;
            border-radius:9999px;
            background:radial-gradient(circle, ${cat.color}66 0%, ${cat.color}00 72%);
            animation:snap-hotspot-pulse 2.3s ease-out infinite;
            pointer-events:none;
          "></span>`
        : "";

      el.innerHTML = `
        ${pulseRing}
        <div class="snap-pin-wrap ${isSelected ? "is-selected" : ""}" style="position:relative;display:flex;flex-direction:column;align-items:center;">
          <div style="
            margin-bottom:4px;
            padding:3px 9px;
            border-radius:9999px;
            background:${isSelected ? "#18132B" : "rgba(255,255,255,0.96)"};
            color:${isSelected ? "#FFFFFF" : "#18132B"};
            font-family:Inter,-apple-system,BlinkMacSystemFont,sans-serif;
            font-size:11px;
            font-weight:700;
            white-space:nowrap;
            box-shadow:0 4px 12px rgba(24,19,43,0.22);
            border:1.5px solid ${isSelected ? "#FFCC29" : "rgba(24,19,43,0.12)"};
          ">${escapeHtml(shortLabel(shop.name))}</div>

          <div style="
            width:46px;
            height:46px;
            border-radius:9999px;
            background:#FFFFFF;
            padding:3px;
            box-shadow:0 10px 22px rgba(24,19,43,0.28);
            display:flex;
            align-items:center;
            justify-content:center;
          ">
            <div style="
              width:100%;
              height:100%;
              border-radius:9999px;
              border:3.5px solid ${cat.color};
              background:${cat.color}1C;
              display:flex;
              align-items:center;
              justify-content:center;
              font-size:20px;
              line-height:1;
            ">${cat.emoji}</div>
          </div>

          <div style="
            width:0;
            height:0;
            border-left:7px solid transparent;
            border-right:7px solid transparent;
            border-top:10px solid #FFFFFF;
            margin-top:-2px;
            filter:drop-shadow(0 3px 3px rgba(24,19,43,0.22));
          "></div>

          <div style="
            width:22px;
            height:7px;
            border-radius:9999px;
            background:rgba(24,19,43,0.26);
            filter:blur(2.5px);
            margin-top:-1px;
          "></div>
        </div>
      `;

      el.addEventListener("click", (e) => {
        e.stopPropagation();
        setActiveShopId(shop.id);
        onSelectShop(shop.id);
        map.flyTo({
          center: [shop.longitude, shop.latitude],
          zoom: 16.8,
          pitch: is3D ? DEFAULT_PITCH : 0,
          bearing: map.getBearing(),
          duration: 750,
          essential: true,
        });
      });

      const marker = new maplibregl.Marker({ element: el, anchor: "bottom" })
        .setLngLat([shop.longitude, shop.latitude])
        .addTo(map);
      shopMarkersRef.current.push(marker);
    }

    const shouldFit =
      (!didFitInitialRef.current && shops.length > 0) ||
      (!didFitWithGpsRef.current && effectiveIsReal && shops.length > 0);

    if (shouldFit) {
      const bounds = new maplibregl.LngLatBounds();
      for (const s of shops) {
        bounds.extend([s.longitude, s.latitude]);
      }
      if (effectiveIsReal) {
        bounds.extend([effectiveLng, effectiveLat]);
      }
      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, {
          padding: { top: 68, right: 68, bottom: 138, left: 68 },
          maxZoom: 16.2,
          pitch: DEFAULT_PITCH,
          bearing: DEFAULT_BEARING,
          duration: 850,
        });
        didFitInitialRef.current = true;
        if (effectiveIsReal) {
          didFitWithGpsRef.current = true;
        }
      }
    }
  }, [shops, activeShopId, selectedShopId, effectiveIsReal, effectiveLat, effectiveLng, is3D, onSelectShop]);

  const handleLocateMe = useCallback(() => {
    const map = mapRef.current;
    if (onLocateMe) onLocateMe();

    if (typeof window !== "undefined" && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setInternalCoords({ lat, lng, isReal: true });
          map?.flyTo({
            center: [lng, lat],
            zoom: 16.5,
            pitch: DEFAULT_PITCH,
            bearing: DEFAULT_BEARING,
            duration: 900,
            essential: true,
          });
          setIs3D(true);
        },
        () => {
          map?.flyTo({
            center: [effectiveLng, effectiveLat],
            zoom: 16.5,
            pitch: DEFAULT_PITCH,
            bearing: DEFAULT_BEARING,
            duration: 800,
          });
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    } else {
      map?.flyTo({
        center: [effectiveLng, effectiveLat],
        zoom: 16.5,
        pitch: DEFAULT_PITCH,
        bearing: DEFAULT_BEARING,
        duration: 800,
      });
    }
  }, [onLocateMe, effectiveLat, effectiveLng]);

  const handleToggle3D = () => {
    const map = mapRef.current;
    if (!map) return;
    const nextPitch = is3D ? 0 : DEFAULT_PITCH;
    setIs3D(!is3D);
    map.easeTo({
      pitch: nextPitch,
      bearing: nextPitch === 0 ? 0 : DEFAULT_BEARING,
      duration: 600,
    });
  };

  const handleResetNorth = () => {
    mapRef.current?.easeTo({
      bearing: 0,
      duration: 500,
    });
  };

  return (
    <div className="snap-map-container relative w-full h-full min-h-[420px] rounded-[28px] overflow-hidden border-[2.5px] border-[#18132B] shadow-[6px_6px_0px_#18132B] bg-[#E8F4E5]">
      <div ref={containerRef} className="w-full h-full min-h-[420px]" />

      {/* Top-Left Live Hint Pill */}
      <div className="absolute top-3 left-3 z-20 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 backdrop-blur-md border-[1.5px] border-[#18132B] shadow-[2px_2px_0px_#18132B] text-[11px] font-bold text-[#18132B]">
          <span>{is3D ? "3D Snap Map" : "2D Map"}</span>
          <span className="text-[#18132B]/40">·</span>
          <span className="text-[#2B50EC]">Drag to spin</span>
        </span>
      </div>

      {/* Top-Right Floating Rounded Pill Controls */}
      <div className="absolute top-3 right-3 z-20 flex flex-col gap-2 items-center">
        {/* Zoom +/- */}
        <div className="flex flex-col bg-white/95 backdrop-blur-md rounded-full border-[1.5px] border-[#18132B] shadow-[2px_2px_0px_#18132B] overflow-hidden">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn({ duration: 250 })}
            aria-label="Zoom in"
            className="w-9 h-9 flex items-center justify-center text-[#18132B] hover:bg-[#FFCC29] transition-colors"
          >
            <Plus className="w-4 h-4" strokeWidth={2.5} />
          </button>
          <div className="h-[1px] bg-[#18132B]/15" />
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut({ duration: 250 })}
            aria-label="Zoom out"
            className="w-9 h-9 flex items-center justify-center text-[#18132B] hover:bg-[#FFCC29] transition-colors"
          >
            <Minus className="w-4 h-4" strokeWidth={2.5} />
          </button>
        </div>

        {/* 3D / 2D Tilt Toggle */}
        <button
          type="button"
          onClick={handleToggle3D}
          aria-label="Toggle 3D or 2D tilt"
          title={is3D ? "Switch to 2D" : "Switch to 3D"}
          className={`w-9 h-9 rounded-full border-[1.5px] border-[#18132B] shadow-[2px_2px_0px_#18132B] flex items-center justify-center text-[11px] font-extrabold transition-colors ${
            is3D ? "bg-[#18132B] text-[#FFCC29]" : "bg-white text-[#18132B] hover:bg-[#FFCC29]"
          }`}
        >
          {is3D ? "3D" : "2D"}
        </button>

        {/* Reset North / Rotate */}
        <button
          type="button"
          onClick={handleResetNorth}
          aria-label="Reset north orientation"
          title="Reset north"
          className="w-9 h-9 rounded-full bg-white/95 backdrop-blur-md border-[1.5px] border-[#18132B] shadow-[2px_2px_0px_#18132B] flex items-center justify-center text-[#18132B] hover:bg-[#FFCC29] transition-colors"
        >
          <Compass className="w-4 h-4" strokeWidth={2.3} />
        </button>

        {/* Locate Me */}
        <button
          type="button"
          onClick={handleLocateMe}
          aria-label="Locate me"
          title="Fly to my location"
          className="w-9 h-9 rounded-full bg-[#FFCC29] border-[1.5px] border-[#18132B] shadow-[2px_2px_0px_#18132B] flex items-center justify-center text-[16px] hover:bg-white transition-colors"
        >
          {isLocating ? (
            <Layers className="w-4 h-4 text-[#18132B] animate-pulse" strokeWidth={2.3} />
          ) : (
            <span role="img" aria-hidden="true">🎯</span>
          )}
        </button>
      </div>

      {/* Floating Snap Map Mini-Card Popup */}
      {selectedShop && (() => {
        const cat = getCategoryStyle(selectedShop.category);
        const stock = STOCK_BADGE[selectedShop.primary_status] || STOCK_BADGE.UNCONFIRMED;
        return (
          <div className="absolute bottom-8 left-3 right-3 sm:right-auto sm:min-w-[300px] sm:max-w-[360px] z-20 rounded-2xl bg-white/96 backdrop-blur-md border-[1.5px] border-[#18132B] shadow-[4px_4px_0px_#18132B] p-3.5 flex items-center gap-3">
            {selectedShop.photo_url ? (
              <img
                src={selectedShop.photo_url}
                alt={selectedShop.name}
                className="w-14 h-14 rounded-xl object-cover border-[1.5px] border-[#18132B] shrink-0"
              />
            ) : (
              <div
                className="w-12 h-12 rounded-xl border-[2px] flex items-center justify-center text-[22px] shrink-0"
                style={{
                  borderColor: cat.color,
                  backgroundColor: `${cat.color}20`,
                }}
              >
                {cat.emoji}
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold text-[#18132B]"
                  style={{ backgroundColor: `${cat.color}24` }}
                >
                  {selectedShop.category}
                </span>
                <span className="px-1.5 py-0.5 rounded-full bg-[#FFF8EB] border border-[#18132B]/20 text-[10px] font-bold text-[#18132B] tabular-nums">
                  {selectedShop.reliability_score.toFixed(0)}/100
                </span>
              </div>

              <p className="font-display text-[15px] font-extrabold text-[#18132B] truncate mt-0.5">
                {selectedShop.name}
              </p>

              <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#18132B]/70 tabular-nums">
                <span
                  className="w-2 h-2 rounded-full inline-block shrink-0"
                  style={{ backgroundColor: stock.color }}
                />
                <span>{stock.label}</span>
                <span>·</span>
                <span>{formatDist(selectedShop.distance_km)}</span>
              </p>
            </div>

            <Link
              href={`/shop/${selectedShop.id}`}
              className="shrink-0 inline-flex items-center justify-center rounded-xl bg-[#2B50EC] !text-white text-[12px] font-bold px-3.5 py-2 border-[1.5px] border-[#18132B] shadow-[2px_2px_0px_#18132B] hover:bg-[#18132B] transition-colors whitespace-nowrap"
            >
              Visit Shop
            </Link>
          </div>
        );
      })()}
    </div>
  );
}
