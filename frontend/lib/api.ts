const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export async function identifyDishFromFile(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("photo", file);
  const res = await fetch(`${API_BASE}/api/identify-dish`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(
      `identify-dish failed (${res.status}): ${body || res.statusText}`,
    );
  }
  const json = (await res.json()) as { dish?: string };
  return json.dish ?? "unknown";
}

export type TourRequest = {
  dish: string;
  location: string;
  budget?: number;
};

export const API_BASE_URL = API_BASE;
