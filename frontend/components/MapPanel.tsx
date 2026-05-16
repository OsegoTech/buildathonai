"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  APIProvider,
  Map,
  AdvancedMarker,
  InfoWindow,
  useMap,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import { decodePolyline, type LatLng } from "@/lib/polyline";

export type Stop = {
  name: string;
  description?: string;
  lat: number;
  lng: number;
};

type MapPanelProps = {
  stops?: Stop[];
  encodedPolyline?: string;
  userLocation?: { lat: number; lng: number } | null;
  onAreaResolved?: (area: string | null) => void;
};

const NAIROBI = { lat: -1.286, lng: 36.817 };

export function MapPanel({
  stops = [],
  encodedPolyline,
  userLocation,
  onAreaResolved,
}: MapPanelProps) {
  const apiKey = process.env.NEXT_PUBLIC_MAPS_API_KEY;
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  const center = useMemo(() => {
    if (stops.length === 0) return userLocation ?? NAIROBI;
    const lat = stops.reduce((s, x) => s + x.lat, 0) / stops.length;
    const lng = stops.reduce((s, x) => s + x.lng, 0) / stops.length;
    return { lat, lng };
  }, [stops, userLocation]);

  const path = useMemo<LatLng[]>(
    () => (encodedPolyline ? decodePolyline(encodedPolyline) : []),
    [encodedPolyline],
  );

  if (!apiKey) {
    return (
      <div className="flex h-full w-full items-center justify-center p-8">
        <div className="max-w-md text-center text-sm text-zinc-500 border border-zinc-800 rounded-lg p-6 bg-zinc-900/50">
          <div className="text-zinc-300 font-medium mb-2">
            Google Maps key missing
          </div>
          <p>
            Set{" "}
            <code className="text-xs px-1 py-0.5 bg-zinc-800 rounded">
              NEXT_PUBLIC_MAPS_API_KEY
            </code>{" "}
            in{" "}
            <code className="text-xs px-1 py-0.5 bg-zinc-800 rounded">
              frontend/.env.local
            </code>{" "}
            and restart{" "}
            <code className="text-xs px-1 py-0.5 bg-zinc-800 rounded">
              npm run dev
            </code>
            .
          </p>
          <p className="mt-2 text-xs text-zinc-600">
            See <code>docs/SETUP.md</code> step 2.3.
          </p>
        </div>
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey}>
      <Map
        defaultCenter={center}
        defaultZoom={userLocation ? 14 : 13}
        mapId="food-tour-agent-map"
        gestureHandling="greedy"
        colorScheme="DARK"
        style={{ width: "100%", height: "100%" }}
      >
        {userLocation && (
          <>
            <AdvancedMarker position={userLocation} zIndex={500}>
              <UserLocationDot />
            </AdvancedMarker>
            <ReverseGeocoder
              coords={userLocation}
              onResolved={onAreaResolved ?? (() => {})}
            />
          </>
        )}

        {stops.map((s, i) => (
          <AdvancedMarker
            key={`${i}-${s.lat}-${s.lng}`}
            position={{ lat: s.lat, lng: s.lng }}
            onClick={() => setOpenIndex(i)}
          >
            <NumberedPin n={i + 1} />
          </AdvancedMarker>
        ))}

        {openIndex !== null && stops[openIndex] && (
          <InfoWindow
            position={{ lat: stops[openIndex].lat, lng: stops[openIndex].lng }}
            onCloseClick={() => setOpenIndex(null)}
          >
            <div className="text-zinc-900 max-w-xs">
              <div className="font-semibold text-sm">
                {openIndex + 1}. {stops[openIndex].name}
              </div>
              {stops[openIndex].description && (
                <div className="text-xs text-zinc-600 mt-1">
                  {stops[openIndex].description}
                </div>
              )}
            </div>
          </InfoWindow>
        )}

        {path.length > 1 && <RoutePolyline path={path} />}
        {path.length > 1 && (
          <AnimatedWalker path={path} paused={openIndex !== null} />
        )}
      </Map>
    </APIProvider>
  );
}

function UserLocationDot() {
  return (
    <div className="relative flex items-center justify-center">
      <div className="absolute w-7 h-7 rounded-full bg-sky-500/30 animate-ping" />
      <div className="relative w-4 h-4 rounded-full bg-sky-500 border-2 border-white shadow-md" />
    </div>
  );
}

function ReverseGeocoder({
  coords,
  onResolved,
}: {
  coords: { lat: number; lng: number };
  onResolved: (area: string | null) => void;
}) {
  const geocodingLib = useMapsLibrary("geocoding");

  useEffect(() => {
    if (!geocodingLib) return;
    const geocoder = new geocodingLib.Geocoder();
    let cancelled = false;
    geocoder
      .geocode({ location: coords })
      .then((res) => {
        if (cancelled) return;
        const results = res.results || [];
        const area = pickAreaName(results);
        onResolved(area);
      })
      .catch(() => {
        if (!cancelled) onResolved(null);
      });
    return () => {
      cancelled = true;
    };
  }, [geocodingLib, coords.lat, coords.lng, onResolved]);

  return null;
}

function pickAreaName(
  results: google.maps.GeocoderResult[],
): string | null {
  // Prefer sublocality (neighborhood), then locality (city), then admin area.
  const preferredTypes = [
    "sublocality_level_1",
    "sublocality",
    "neighborhood",
    "locality",
    "administrative_area_level_2",
    "administrative_area_level_1",
  ];
  for (const type of preferredTypes) {
    for (const r of results) {
      if (r.types.includes(type)) {
        // Build a short "Neighborhood, City" if both available
        const components = r.address_components || [];
        const neighborhood = components.find((c) =>
          c.types.some((t) => preferredTypes.slice(0, 3).includes(t)),
        )?.long_name;
        const locality = components.find((c) =>
          c.types.includes("locality"),
        )?.long_name;
        if (neighborhood && locality && neighborhood !== locality) {
          return `${neighborhood}, ${locality}`;
        }
        return r.formatted_address.split(",").slice(0, 2).join(",").trim();
      }
    }
  }
  if (results[0]) return results[0].formatted_address;
  return null;
}

function NumberedPin({ n }: { n: number }) {
  return (
    <div className="relative">
      <div className="w-9 h-9 rounded-full bg-indigo-600 border-2 border-white shadow-lg flex items-center justify-center text-white font-bold text-sm">
        {n}
      </div>
      <div className="absolute left-1/2 -translate-x-1/2 -bottom-1 w-2 h-2 bg-indigo-600 rotate-45" />
    </div>
  );
}

function RoutePolyline({ path }: { path: LatLng[] }) {
  const map = useMap();

  useEffect(() => {
    if (!map || path.length < 2) return;
    const polyline = new google.maps.Polyline({
      path,
      geodesic: true,
      strokeColor: "#6366f1",
      strokeOpacity: 0.9,
      strokeWeight: 4,
      map,
    });
    const bounds = new google.maps.LatLngBounds();
    path.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, 80);
    return () => polyline.setMap(null);
  }, [map, path]);

  return null;
}

// Haversine distance in meters between two LatLng.
function haversine(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

const LOOP_DURATION_MS = 18_000; // one full traversal

function AnimatedWalker({
  path,
  paused,
}: {
  path: LatLng[];
  paused: boolean;
}) {
  const [position, setPosition] = useState<LatLng | null>(null);
  const pausedRef = useRef(paused);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    if (path.length < 2) return;

    const segLengths: number[] = [];
    let total = 0;
    for (let i = 1; i < path.length; i++) {
      const d = haversine(path[i - 1], path[i]);
      segLengths.push(d);
      total += d;
    }
    if (total <= 0) return;

    let start: number | null = null;
    let pausedAt: number | null = null;
    let pausedAccumMs = 0;
    let rafId = 0;

    const tick = (now: number) => {
      if (start === null) start = now;
      if (pausedRef.current) {
        if (pausedAt === null) pausedAt = now;
      } else if (pausedAt !== null) {
        pausedAccumMs += now - pausedAt;
        pausedAt = null;
      }
      const effective = (now - start - pausedAccumMs) % LOOP_DURATION_MS;
      const t = effective / LOOP_DURATION_MS;
      const targetDist = t * total;

      let acc = 0;
      for (let i = 0; i < segLengths.length; i++) {
        const segLen = segLengths[i];
        if (acc + segLen >= targetDist) {
          const segT = segLen > 0 ? (targetDist - acc) / segLen : 0;
          const a = path[i];
          const b = path[i + 1];
          setPosition({
            lat: a.lat + (b.lat - a.lat) * segT,
            lng: a.lng + (b.lng - a.lng) * segT,
          });
          break;
        }
        acc += segLen;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [path]);

  if (!position) return null;

  return (
    <AdvancedMarker position={position} zIndex={1000}>
      <WalkingPersonIcon />
    </AdvancedMarker>
  );
}

function WalkingPersonIcon() {
  return (
    <div className="w-8 h-8 rounded-full bg-emerald-500 border-2 border-white shadow-lg shadow-emerald-500/40 flex items-center justify-center animate-pulse">
      {/* Material Design "directions_walk" glyph, simplified */}
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="white"
        aria-hidden="true"
      >
        <circle cx="13" cy="4" r="2" />
        <path d="M9.8 8.9 7 23h2.1l1.8-8 2.1 2v6h2v-7.5l-2.1-2 .6-3C14.8 12 16.8 13 19 13v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1L6 8.3V13h2V9.6l1.8-.7Z" />
      </svg>
    </div>
  );
}
