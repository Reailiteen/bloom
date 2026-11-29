"use client";

const apiKey = process.env.NEXT_PUBLIC_AMPLITUDE_API_KEY;

function browserDeviceId() {
  const key = "bloom-site-analytics-device";
  const existing = localStorage.getItem(key);
  if (existing) return existing;
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((part) => part.toString(16).padStart(2, "0"));
  const value = `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
  localStorage.setItem(key, value);
  return value;
}

export function track(eventType: string, props?: Record<string, string | boolean>) {
  if (typeof window === "undefined" || localStorage.getItem("bloom-site-analytics-consent") !== "accepted" || !apiKey) return;
  const allowed = new Set(["homepage_cta_clicked", "download_cta_clicked", "platform_selected", "ios_waitlist_viewed", "waitlist_submission_attempted", "waitlist_submission_succeeded", "waitlist_beta_interest_selected", "waitlist_form_error", "faq_opened"]);
  if (!allowed.has(eventType)) return;
  const now = Date.now();
  const payload = { api_key: apiKey, events: [{ event_type: eventType, event_properties: props ?? {}, device_id: browserDeviceId(), session_id: now, time: now }] };
  void fetch("https://api2.amplitude.com/2/httpapi", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), keepalive: true }).catch(() => undefined);
}
