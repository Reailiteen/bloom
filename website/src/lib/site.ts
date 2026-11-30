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
  description: "Grow through exercise, education, reading and tasks. Make more intentional choices about screen time with Bloom.",
  origin: configuredOrigin(),
};

export const allowIndexing = Boolean(
  site.origin && process.env.NODE_ENV === "production" && process.env.VERCEL_ENV !== "preview" && process.env.BLOOM_NO_INDEX !== "true",
);

export const publishedCanonical = (path: string) => site.origin ? `${site.origin}${path}` : undefined;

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

const platformSummary = platforms.map(({ name, label }) => `${name}: ${label.toLowerCase()}`).join("; ");

export const faqs = [
  {
    id: "what-is-bloom",
    q: "What is Bloom?",
    a: "Bloom is a personal growth and screen-time app built around Exercise, Education, Reading, and Tasks. You can use it on your own, and choose how screen time fits around the activities that matter to you.",
  },
  {
    id: "earned-time",
    q: "How does earned screen time work?",
    a: "When rewards are enabled, eligible activities can add credits to your shared Bloom account balance after the server accepts them. A timed access window can continue counting down while a selected app is idle. Your app selections and blocking permissions remain specific to each device where the operating system requires it. Offline activity stays pending until accepted, and a cached balance cannot authorize spending.",
  },
  {
    id: "personal-use",
    q: "Can I use Bloom without family features?",
    a: "Yes. Personal Mode works without a family or organization supervising your account. Family features are optional, and family members keep separate accounts and wallets.",
  },
  {
    id: "device-availability",
    q: "Will Bloom be available on my device?",
    a: `Current release status: ${platformSummary}. Public download links will appear when a release has been verified. You can join the waitlist to get launch updates for your devices.`,
  },
  {
    id: "exercise",
    q: "What can I do in Exercise?",
    a: "Exercise supports workout planning, sessions, recovery, and progression. Eligible sessions can earn credits if you enable rewards; recording an activity does not require rewards to be on.",
  },
  {
    id: "study",
    q: "How does Study work?",
    a: "Education brings study plans, lessons, practice, documents, and exam preparation into one place. Rewards are optional, and only eligible activities can add credits when rewards are enabled.",
  },
  {
    id: "read",
    q: "How does Reading work?",
    a: "Reading helps you keep a library, make time for reading sessions, and follow your progress. Reading can be used with or without screen-time rewards.",
  },
  {
    id: "tasks",
    q: "What can I organize with Tasks?",
    a: "Tasks gives routines, responsibilities, projects, and milestones a place in your plans. Eligible tasks can earn credits only when rewards are enabled.",
  },
  {
    id: "blocking",
    q: "Can I block apps without earning credits?",
    a: "Yes. You can start a voluntary blocking session or set recurring schedules on supported devices. Blocking and enforcement depend on the operating system, selected apps, and permissions you grant.",
  },
  {
    id: "pricing",
    q: "How much does Bloom cost?",
    a: "Bloom is planned as a paid app, but public pricing and subscription details have not been announced. There is no general free tier or public free trial. Selected beta testers may receive complimentary access during testing; that does not promise a permanent free subscription.",
  },
  {
    id: "family",
    q: "How do family features work?",
    a: "Family features are optional. Each family member has a separate account and wallet, and guardians can share only the information permitted by the family settings and supported build.",
  },
  {
    id: "privacy",
    q: "Does Bloom track everything I do on my device?",
    a: "Bloom’s app controls depend on operating-system permissions. The public website does not ask for information about children, and optional website analytics stay off until you consent.",
  },
  {
    id: "deletion",
    q: "How do I request account deletion?",
    a: "Use the secure account deletion page to sign in and submit a request. Any subscription must be canceled separately with the store or billing provider that manages it.",
  },
  {
    id: "iphone-beta",
    q: "When will Bloom be available on iPhone?",
    a: "There is no public iPhone release date yet. Join the waitlist and select iPhone for launch updates. Beta consideration is a separate, optional choice and is not guaranteed.",
  },
] as const;

export const homeFaqs = faqs.slice(0, 4);
