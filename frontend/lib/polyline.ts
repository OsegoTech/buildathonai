// Google encoded polyline algorithm
// https://developers.google.com/maps/documentation/utilities/polylinealgorithm
// We provide a pure-JS encoder for test data, and rely on google.maps.geometry
// for runtime decoding (loaded via the "geometry" library in APIProvider).

export type LatLng = { lat: number; lng: number };

function encodeNumber(num: number): string {
  let n = num < 0 ? ~(num << 1) : num << 1;
  let result = "";
  while (n >= 0x20) {
    result += String.fromCharCode((0x20 | (n & 0x1f)) + 63);
    n >>= 5;
  }
  result += String.fromCharCode(n + 63);
  return result;
}

export function encodePolyline(coords: LatLng[]): string {
  let result = "";
  let prevLat = 0;
  let prevLng = 0;
  for (const c of coords) {
    const lat = Math.round(c.lat * 1e5);
    const lng = Math.round(c.lng * 1e5);
    result += encodeNumber(lat - prevLat) + encodeNumber(lng - prevLng);
    prevLat = lat;
    prevLng = lng;
  }
  return result;
}

// Pure-JS decoder, used when google.maps.geometry isn't loaded yet.
export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let b: number;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dLat = result & 1 ? ~(result >> 1) : result >> 1;
    lat += dLat;

    result = 0;
    shift = 0;
    do {
      b = encoded.charCodeAt(index++) - 63;
      result |= (b & 0x1f) << shift;
      shift += 5;
    } while (b >= 0x20);
    const dLng = result & 1 ? ~(result >> 1) : result >> 1;
    lng += dLng;

    points.push({ lat: lat * 1e-5, lng: lng * 1e-5 });
  }
  return points;
}
