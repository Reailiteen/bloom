import { readJson, responseJson } from "@/lib/http";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { verifyToken } from "@/lib/server-security";
import { isRecord } from "@/lib/validation";

import { parseWaitlistPreferences } from "@/lib/waitlist-preferences";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    const input = await readJson(request);
    if (!isRecord(input)) return responseJson(400, { error: "This management link is invalid or expired." });
    const token = verifyToken(input.token, "manage");
    if (!token) return responseJson(400, { error: "This management link is invalid or expired." });
    const { data, error } = await supabaseAdmin().rpc("bloom_website_get_preferences_v2", { p_id: token.id, p_generation: token.generation });
    if (error) return responseJson(503, { error: "Bloom couldn’t load these preferences right now." });
    const preferences = isRecord(data) ? parseWaitlistPreferences(data) : null;
    if (!preferences) return responseJson(400, { error: "This management link is invalid or expired. Request a new one." });
    return responseJson(200, preferences);
  } catch { return responseJson(503, { error: "Bloom couldn’t load these preferences right now." }); }
}
