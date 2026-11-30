import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../", import.meta.url));
const destination = resolve(process.argv[2] ?? join(source, "out"));
if (existsSync(destination)) throw new Error(`Choose a new output directory. ${destination} already exists.`);

const staging = mkdtempSync(join(tmpdir(), "bloom-showcase-"));
const notice = "This showcase copy cannot send forms. Please use Bloom’s main website for this service.";
const redirects = [
  ["/download", "/downloads/", 301],
  ["/privacy", "/privacy-policy/", 302],
  ["/terms", "/terms-and-conditions/", 302],
];

function replace(file, before, after) {
  const path = join(staging, file);
  const content = readFileSync(path, "utf8");
  if (!content.includes(before)) throw new Error(`Update the showcase export for ${file}.`);
  writeFileSync(path, content.replace(before, after));
}

function run(command, args) {
  const env = Object.fromEntries(["PATH", "HOME", "TMPDIR", "SystemRoot"].filter(key => process.env[key]).map(key => [key, process.env[key]]));
  const result = spawnSync(command, args, { cwd: staging, env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} failed with status ${result.status}.`);
}

try {
  for (const entry of ["app", "src", "public", "package.json", "package-lock.json", "postcss.config.mjs", "tsconfig.json"]) {
    cpSync(join(source, entry), join(staging, entry), { recursive: true });
  }
  const headers = (await (await import("../next.config.ts")).default.headers())[0].headers;
  const staticHeaders = headers.map(({ key, value }) => `  ${key}: ${value}`).join("\n");
  writeFileSync(join(staging, "public/_headers"), `/*\n${staticHeaders}\n  X-Robots-Tag: noindex\n/og\n  Content-Type: image/png\n`);
  writeFileSync(join(staging, "public/_redirects"), redirects.map(route => route.join(" ")).join("\n") + "\n");
  writeFileSync(join(staging, "next.config.ts"), `export default { output: "export", trailingSlash: true, images: { unoptimized: true }, turbopack: { root: process.cwd() } };\n`);
  rmSync(join(staging, "app/api"), { recursive: true });
  replace("app/og/route.tsx", 'export const runtime = "nodejs";', 'export const dynamic = "force-static";');
  for (const file of ["app/sitemap.ts", "app/robots.ts"]) {
    replace(file, "export default function", 'export const dynamic = "force-static";\n\nexport default function');
  }

  replace("app/waitlist/page.tsx", 'import { deviceOptions } from "@/lib/waitlist-preferences";', 'import { Suspense } from "react";');
  replace("app/waitlist/page.tsx", 'import { WaitlistForm } from "@/components/waitlist-form";', 'import { ShowcaseWaitlistForm } from "@/components/showcase-waitlist-form";');
  replace("app/waitlist/page.tsx", `export default async function WaitlistPage({ searchParams }: { searchParams: Promise<{ device?: string | string[] }> }) {
  const { device } = await searchParams;
  const initialDevice = deviceOptions.find((option) => option.id === device)?.id;`, "export default function WaitlistPage() {");
  replace("app/waitlist/page.tsx", '<WaitlistForm variant="waitlist-hero" initialDevice={initialDevice} />', '<Suspense><ShowcaseWaitlistForm /></Suspense>');
  writeFileSync(join(staging, "src/components/showcase-waitlist-form.tsx"), `"use client";
import { useSearchParams } from "next/navigation";
import { WaitlistForm } from "./waitlist-form";
import { deviceOptions } from "@/lib/waitlist-preferences";

export function ShowcaseWaitlistForm() {
  const device = useSearchParams().get("device");
  const initialDevice = deviceOptions.find(option => option.id === device)?.id;
  return <WaitlistForm key={initialDevice} variant="waitlist-hero" initialDevice={initialDevice} />;
}
`);

  for (const file of ["src/components/waitlist-form.tsx", "src/components/contact-form.tsx"]) {
    replace(file, " onSubmit={submit}", ' method="post" onSubmit={event => event.preventDefault()}');
  }
  replace("src/components/waitlist-form.tsx", 'disabled={state.kind === "sending"}', "disabled");
  replace("src/components/waitlist-form.tsx", 'disabled={state.kind === "sending"}', "disabled");
  replace("src/components/waitlist-form.tsx", '<p className="consent-note">', `<p className="consent-note">${notice}</p><p className="consent-note">`);
  replace("src/components/contact-form.tsx", '<p className="field-help">', `<p className="field-help">${notice}</p><p className="field-help">`);
  replace("src/components/contact-form.tsx", "disabled={busy}", "disabled");
  replace("src/components/waitlist-management.tsx", '{token ? <ManageWithToken token={token}/> : <RequestLink/>}', `<p className="notice-card">${notice}</p>`);
  replace("app/ios/verify/page.tsx", '{message ? <div role="status"', `<p className="form-result">${notice}</p>{message ? <div role="status"`);
  replace("app/ios/verify/page.tsx", 'disabled={!token || busy}', "disabled");

  run("npm", ["ci", "--no-audit", "--no-fund"]);
  run("npm", ["run", "build"]);
  for (const [from, to] of redirects) {
    writeFileSync(join(staging, "out", from, "index.html"), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="robots" content="noindex"><meta http-equiv="refresh" content="0;url=${to}"><title>Bloom</title><p><a href="${to}">Continue to Bloom</a></p></html>`);
  }
  cpSync(join(staging, "out"), destination, { recursive: true });
  console.log(`Static showcase ready at ${destination}`);
} finally {
  rmSync(staging, { recursive: true, force: true });
}
