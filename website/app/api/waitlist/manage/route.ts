import { readJson, responseJson } from "@/lib/http";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { verifyToken } from "@/lib/server-security";
import { isRecord, CONSENT_POLICY_VERSION } from "@/lib/validation";

import { parseWaitlistPreferences, waitlistPreferenceArgs } from "@/lib/waitlist-preferences";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const input = await readJson(request);
    if (!isRecord(input) || typeof input.action !== "string") return responseJson(400, { error: "Choose a valid preference update." });
    const token = verifyToken(input.token, "manage");
    if (!token) return responseJson(400, { error: "This management link is invalid or expired. Request a new one." });
    const action = input.action;
    if (!(["update", "unsubscribe", "delete"] as const).includes(action as "update" | "unsubscribe" | "delete")) return responseJson(400, { error: "Choose a valid preference update." });
    const preferences = action === "update" ? parseWaitlistPreferences(input) : null;
    if (action === "update" && !preferences) return responseJson(400, { error: "Choose at least one device and check your preferences." });
    if (action === "delete" && input.confirm_delete !== true) return responseJson(400, { error: "Confirm deletion of the waitlist details." });
    const { data, error } = await supabaseAdmin().rpc("bloom_website_manage_v2", {
      p_id: token.id,
      p_generation: token.generation,
      p_action: action,
      ...waitlistPreferenceArgs(preferences),
      p_policy_version: CONSENT_POLICY_VERSION,
    });
    if (error) return responseJson(503, { error: "Bloom couldn’t update those details right now. Please try again." });
    if (data !== true) return responseJson(400, { error: "This management link is no longer valid. Request a new one." });
    const message = action === "delete" ? "Your Bloom waitlist details have been deleted." : action === "unsubscribe" ? "Your Bloom emails have been stopped." : "Your Bloom preferences have been updated.";
    return responseJson(200, { message });
  } catch { return responseJson(503, { error: "Bloom couldn’t update those details right now. Please try again." }); }
}
