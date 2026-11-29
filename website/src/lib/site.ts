function configuredOrigin() {
  const value = process.env.NEXT_PUBLIC_BLOOM_SITE_URL?.trim();
  if (!value) return "";
  const url = new URL(value);
  const localDevelopment = process.env.NODE_ENV !== "production" && ["localhost", "127.0.0.1"].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/") throw new Error("NEXT_PUBLIC_BLOOM_SITE_URL must be a public site origin, without a path or credentials.");
  if (url.protocol !== "https:" && !localDevelopment) throw new Error("NEXT_PUBLIC_BLOOM_SITE_URL must use HTTPS.");
  return url.origin;
}

export const site = {
  name: "Bloom",
  description: "Build a more intentional relationship with screen time. Move, learn, read and get things done with Bloom.",
  origin: configuredOrigin(),
};

export const allowIndexing = Boolean(site.origin && process.env.NODE_ENV === "production" && process.env.VERCEL_ENV !== "preview");

export const publishedCanonical = (path: string) => site.origin ? `${site.origin}${path}` : undefined;

export const faqs = [
  { q: "How does Bloom connect activities and screen time?", a: "Bloom brings exercise, study, reading and tasks into one place. When earned screen time is available on your device, you can connect selected activities with screen time credits. Your device’s permissions and platform support affect how distraction controls work." },
  { q: "Do I have to earn every minute of screen time?", a: "No. Bloom has three approaches: earn screen time through activities, start a voluntary blocking session when you want focus, or set a recurring schedule where supported. Choose the approach that suits your routine." },
  { q: "Which platforms can I download today?", a: "Bloom does not currently have a verified public production download link. Android and macOS releases are being prepared for a public launch. You can join the waitlist for any platform. Windows is planned, with no release date announced." },
  { q: "How much does Bloom cost? Is there a free trial?", a: "Bloom is a paid product. Public pricing and subscription availability are not yet published, and there is no general free tier or public free trial. Selected beta testers may be offered complimentary access for testing, which does not promise a permanent free subscription." },
  { q: "Can I use Bloom on my own?", a: "Yes. Personal use is designed to work without family or organization supervision. Family features are optional." },
  { q: "How does the family experience work?", a: "Bloom supports separate family accounts and wallets with optional parent-child supervision. Supervision is intended to support cooperation and age-appropriate independence. Device and guardian features depend on the available build and permissions." },
  { q: "When will Bloom be available on iPhone?", a: "There is no public release date yet. Select iPhone when you join the Bloom waitlist. Beta consideration is a separate, optional choice and is not guaranteed." },
  { q: "What does beta participation mean?", a: "You can separately opt in to be considered for a selective iPhone beta. Registration does not guarantee an invitation. Selected testers may receive complimentary access during testing, subject to TestFlight availability and Apple’s requirements." },
  { q: "How do I manage my account or request deletion?", a: "Use the account deletion page to sign in and submit a request securely. Your subscription, if any, must be canceled separately with the store or billing provider that manages it." },
  { q: "Does Bloom track everything I do on my device?", a: "Bloom's app controls depend on operating-system permissions. The public site does not ask for information about children. Optional website analytics stay off until you consent." },
] as const;

export const platforms = ([
  { id: "android", name: "Android™", state: "preparing", label: "In preparation", detail: "A public Google Play listing has not been verified yet." },
  { id: "macos", name: "Mac", state: "preparing", label: "In preparation", detail: "The macOS installer is awaiting public release checks." },
  { id: "ios", name: "iPhone", state: "waitlist", label: "Launch updates", detail: "The iPhone app is not publicly available yet." },
  { id: "windows", name: "Windows", state: "planned", label: "Planned", detail: "No release date has been announced." },
] as const).map((platform) => ({
  ...platform,
  releaseVersion: null as string | null,
  downloadUrl: null as string | null,
  minimumOperatingSystem: null as string | null,
  supportedArchitectures: [] as string[],
  fileSizeBytes: null as number | null,
  releaseNotesUrl: null as string | null,
  integrityChecksumSha256: null as string | null,
  lastUpdated: null as string | null,
}));
