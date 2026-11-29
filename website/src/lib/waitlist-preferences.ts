export const deviceOptions = [
  { id: "ios", name: "iPhone", platform: "iOS" },
  { id: "macos", name: "Mac", platform: "macOS" },
  { id: "android", name: "Android™", platform: "Android" },
  { id: "windows", name: "Windows", platform: "Windows" },
] as const;

export const interestOptions = [
  { id: "focus", label: "Manage distractions" },
  { id: "productivity", label: "Build better routines" },
  { id: "family", label: "Support my family's screen time" },
  { id: "exploring", label: "Explore Bloom" },
] as const;

export type DeviceCode = typeof deviceOptions[number]["id"];
type Interest = typeof interestOptions[number]["id"];

export type WaitlistPreferences = {
  device_codes: DeviceCode[];
  is_parent: boolean | null;
  primary_interest: Interest | null;
  beta_interest: boolean;
  marketing_consent: boolean;
};

function isDeviceCode(value: unknown): value is DeviceCode {
  return deviceOptions.some(({ id }) => id === value);
}

function isInterest(value: unknown): value is Interest {
  return interestOptions.some(({ id }) => id === value);
}

export function parseWaitlistPreferences(input: Record<string, unknown>): WaitlistPreferences | null {
  const { device_codes, is_parent, primary_interest, beta_interest, marketing_consent } = input;
  if (!Array.isArray(device_codes) || device_codes.length < 1 || device_codes.length > deviceOptions.length ||
    !device_codes.every(isDeviceCode) || new Set(device_codes).size !== device_codes.length ||
    (is_parent !== null && typeof is_parent !== "boolean") ||
    (primary_interest !== null && !isInterest(primary_interest)) ||
    typeof beta_interest !== "boolean" || typeof marketing_consent !== "boolean" ||
    (beta_interest && !device_codes.includes("ios"))) return null;

  return { device_codes, is_parent, primary_interest, beta_interest, marketing_consent };
}

export function readWaitlistPreferences(form: FormData) {
  const isParent = form.get("is_parent");
  return {
    device_codes: form.getAll("device_codes"),
    is_parent: isParent === "yes" ? true : isParent === "no" ? false : null,
    primary_interest: form.get("primary_interest") || null,
    beta_interest: form.has("beta_interest"),
    marketing_consent: form.has("marketing_consent"),
  };
}

export function waitlistPreferenceArgs(preferences: WaitlistPreferences | null) {
  return {
    p_device_codes: preferences?.device_codes ?? null,
    p_is_parent: preferences?.is_parent ?? null,
    p_primary_interest: preferences?.primary_interest ?? null,
    p_beta_interest: preferences?.beta_interest ?? false,
    p_marketing_consent: preferences?.marketing_consent ?? false,
  };
}
