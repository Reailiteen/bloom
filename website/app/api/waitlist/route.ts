import { consumeLimit, readJson, responseJson } from "@/lib/http";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { hmacHex, trustedClientAddress } from "@/lib/server-security";
import { boundedText, isRecord, normalizeEmail } from "@/lib/validation";

import { parseWaitlistPreferences, waitlistPreferenceArgs } from "@/lib/waitlist-preferences";

export const runtime = "nodejs";
const saved = { message: "Thanks for joining the Bloom waitlist." };

export async function POST(request: Request) {
  try {
    const input = await readJson(request);
    if (!isRecord(input)) return responseJson(400, { error: "Check the form and try again." });
    if (typeof input.website === "string" && input.website.trim()) return responseJson(200, saved);
    const email = normalizeEmail(input.email);
    const name = boundedText(input.name, 100);
    if (!name || /\p{Cc}/u.test(name) || !email || input.adult !== true) return responseJson(400, { error: "Enter your name and a valid email, and confirm that you are at least 18." });
    const preferences = parseWaitlistPreferences(input);
    if (!preferences) return responseJson(400, { error: "Choose at least one device and check your preferences." });

    const address = trustedClientAddress(request);
    const [ipAllowed, emailAllowed] = await Promise.all([
      consumeLimit(hmacHex(`ip:${address}`), 15, 3600),
      consumeLimit(hmacHex(`waitlist:${email}`), 5, 3600),
    ]);
    if (!ipAllowed || !emailAllowed) return responseJson(429, { error: "Please wait a little before trying again." });

    const { error } = await supabaseAdmin().rpc("bloom_website_register_waitlist", {
      p_email: email,
      p_full_name: name,
      ...waitlistPreferenceArgs(preferences),
      p_policy_version: "2026-11-30-v3",
    });
    if (error) return responseJson(503, { error: "Bloom couldn’t save the request right now. Please try again later." });
    return responseJson(200, saved);
  } catch {
    return responseJson(503, { error: "The waitlist is temporarily unavailable. Please try again later." });
  }
}
