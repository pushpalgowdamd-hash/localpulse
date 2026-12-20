"use client";

import maplibregl from "maplibre-gl";
import { Crosshair } from "lucide-react";
import { useEffect, useRef } from "react";

export function LocationPickerMap({
  latitude,
  longitude,
  onChange,
}: {
  latitude: number;
  longitude: number;
  onChange: (lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: [longitude, latitude],
      zoom: 15,
      antialias: true,
    });

    map.addControl(new maplibregl.NavigationControl(), "top-right");

    const el = document.createElement("div");
    el.style.width = "28px";
    el.style.height = "28px";
    el.style.borderRadius = "9999px";
    el.style.backgroundColor = "#FF5A36";
    el.style.border = "3px solid #18132B";
    el.style.boxShadow = "2px 3px 0px #18132B";
    el.style.cursor = "grab";

    const marker = new maplibregl.Marker({ element: el, draggable: true })
      .setLngLat([longitude, latitude])
      .addTo(map);

    marker.on("dragend", () => {
      const pos = marker.getLngLat();
      onChangeRef.current(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
    });

    map.on("click", (e) => {
      marker.setLngLat([e.lngLat.lng, e.lngLat.lat]);
      onChangeRef.current(
        Number(e.lngLat.lat.toFixed(6)),
        Number(e.lngLat.lng.toFixed(6))
      );
    });

    mapRef.current = map;
    markerRef.current = marker;

    return () => {
      marker.remove();
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (markerRef.current) {
      const current = markerRef.current.getLngLat();
      if (
        Math.abs(current.lat - latitude) > 0.00001 ||
        Math.abs(current.lng - longitude) > 0.00001
      ) {
        markerRef.current.setLngLat([longitude, latitude]);
        mapRef.current?.easeTo({ center: [longitude, latitude], duration: 500 });
      }
    }
  }, [latitude, longitude]);

  const handleLocate = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChangeRef.current(
          Number(pos.coords.latitude.toFixed(6)),
          Number(pos.coords.longitude.toFixed(6))
        );
      },
      () => {},
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="relative w-full h-[300px] sm:h-[340px] rounded-2xl overflow-hidden border-[2px] border-[#18132B] shadow-[4px_4px_0px_#18132B]">
      <div ref={containerRef} className="w-full h-full" />
      <button
        type="button"
        onClick={handleLocate}
        className="nb-btn absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFCC29] text-[#18132B] text-[12px] font-extrabold hover:bg-white"
      >
        <Crosshair className="w-3.5 h-3.5" strokeWidth={2.4} />
        Use my GPS
      </button>
      <div className="absolute bottom-3 left-3 z-10 px-3 py-1 rounded-full bg-white border-[2px] border-[#18132B] shadow-[2px_2px_0px_#18132B] text-[11px] font-extrabold text-[#18132B]">
        Click map or drag pin to exact storefront
      </div>
    </div>
  );
}
