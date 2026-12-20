"use client";

import { useCallback, useEffect, useState } from "react";

export interface UserLocationState {
  lat: number | null;
  lng: number | null;
  accuracyMeters: number | null;
  localityLabel: string;
  subLabel: string | null;
  status: "idle" | "locating" | "granted" | "denied" | "error";
  hasRealLocation: boolean;
  locateMe: () => void;
  setManualLocation: (lat: number, lng: number, label: string) => void;
}

const CACHE_PREFIX = "lp_revgeo_v1_";

function cacheKey(lat: number, lng: number): string {
  return `${CACHE_PREFIX}${lat.toFixed(3)}_${lng.toFixed(3)}`;
}

async function reverseGeocode(
  lat: number,
  lng: number
): Promise<{ locality: string; subLabel: string | null }> {
  const key = cacheKey(lat, lng);
  if (typeof window !== "undefined") {
    try {
      const cached = window.sessionStorage.getItem(key);
      if (cached) {
        return JSON.parse(cached) as { locality: string; subLabel: string | null };
      }
    } catch {
      // ignore
    }
  }

  // Primary: BigDataCloud free client-side reverse geocode (no API key, CORS friendly)
  try {
    const r = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lng}&localityLanguage=en`
    );
    if (r.ok) {
      const d = await r.json();
      const locality =
        d.locality ||
        d.city ||
        d.principalSubdivision ||
        "Current location";
      const subParts = [d.city, d.principalSubdivision]
        .filter((v): v is string => Boolean(v) && v !== locality);
      const result = {
        locality,
        subLabel: subParts.length > 0 ? subParts.join(", ") : null,
      };
      try {
        window.sessionStorage.setItem(key, JSON.stringify(result));
      } catch {
        // ignore
      }
      return result;
    }
  } catch {
    // fallback below
  }

  // Fallback: OpenStreetMap Nominatim
  try {
    const r = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=16`
    );
    if (r.ok) {
      const d = await r.json();
      const addr = d.address || {};
      const locality =
        addr.amenity ||
        addr.neighbourhood ||
        addr.suburb ||
        addr.village ||
        addr.town ||
        addr.city ||
        "Current location";
      const city = addr.city || addr.town || addr.county || null;
      const result = {
        locality,
        subLabel: city && city !== locality ? city : null,
      };
      try {
        window.sessionStorage.setItem(key, JSON.stringify(result));
      } catch {
        // ignore
      }
      return result;
    }
  } catch {
    // ignore
  }

  return { locality: "Current location", subLabel: `${lat.toFixed(3)}, ${lng.toFixed(3)}` };
}

export function useUserLocation(): UserLocationState {
  const [lat, setLat] = useState<number | null>(null);
  const [lng, setLng] = useState<number | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [localityLabel, setLocalityLabel] = useState<string>("Detecting location");
  const [subLabel, setSubLabel] = useState<string | null>(null);
  const [status, setStatus] = useState<UserLocationState["status"]>("idle");
  const [hasRealLocation, setHasRealLocation] = useState(false);

  const locateMe = useCallback(() => {
    if (typeof window === "undefined" || !("geolocation" in navigator)) {
      setStatus("denied");
      setLocalityLabel("Nearest registered shops");
      setSubLabel("Location unavailable in browser");
      setHasRealLocation(false);
      return;
    }

    setStatus("locating");
    setLocalityLabel("Locating you...");

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const nextLat = pos.coords.latitude;
        const nextLng = pos.coords.longitude;
        setLat(nextLat);
        setLng(nextLng);
        setAccuracyMeters(Math.round(pos.coords.accuracy || 0));
        setHasRealLocation(true);
        setStatus("granted");

        const geo = await reverseGeocode(nextLat, nextLng);
        setLocalityLabel(geo.locality);
        setSubLabel(geo.subLabel);
      },
      () => {
        setStatus("denied");
        setHasRealLocation(false);
        setLocalityLabel("Nearest registered shops");
        setSubLabel("Enable GPS to sort from your spot");
      },
      {
        enableHighAccuracy: true,
        timeout: 8000,
        maximumAge: 60_000,
      }
    );
  }, []);

  const setManualLocation = useCallback((nextLat: number, nextLng: number, label: string) => {
    setLat(nextLat);
    setLng(nextLng);
    setAccuracyMeters(null);
    setHasRealLocation(true);
    setStatus("granted");
    setLocalityLabel(label);
    setSubLabel(null);
  }, []);

  useEffect(() => {
    locateMe();
  }, [locateMe]);

  return {
    lat,
    lng,
    accuracyMeters,
    localityLabel,
    subLabel,
    status,
    hasRealLocation,
    locateMe,
    setManualLocation,
  };
}
