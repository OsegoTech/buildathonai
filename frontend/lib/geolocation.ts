"use client";

import { useEffect, useState } from "react";

export type LocationStatus =
  | "idle"
  | "requesting"
  | "granted"
  | "denied"
  | "unavailable";

export type GeolocationState = {
  status: LocationStatus;
  coords: { lat: number; lng: number } | null;
  error?: string;
};

/**
 * Asks the browser for the user's coordinates once on mount.
 * Returns idle/requesting/granted/denied state.
 */
export function useGeolocation(): GeolocationState {
  const [state, setState] = useState<GeolocationState>({
    status: "idle",
    coords: null,
  });

  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setState({
        status: "unavailable",
        coords: null,
        error: "Browser does not expose geolocation.",
      });
      return;
    }

    setState({ status: "requesting", coords: null });
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setState({
          status: "granted",
          coords: { lat: pos.coords.latitude, lng: pos.coords.longitude },
        });
      },
      (err) => {
        setState({
          status: err.code === err.PERMISSION_DENIED ? "denied" : "unavailable",
          coords: null,
          error: err.message,
        });
      },
      { enableHighAccuracy: false, timeout: 8_000, maximumAge: 5 * 60_000 },
    );
  }, []);

  return state;
}
