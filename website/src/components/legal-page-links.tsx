export function LegalPageLinks({ current }: { current: "privacy" | "terms" | "labels" }) {
  return <nav className="legal-page-links" aria-label="Legal and product information">
    <a href="/labels-and-markings" aria-current={current === "labels" ? "page" : undefined}>Labels &amp; Markings</a>
    <a href="/privacy-policy" aria-current={current === "privacy" ? "page" : undefined}>Privacy Policy</a>
    <a href="/terms-and-conditions" aria-current={current === "terms" ? "page" : undefined}>Terms &amp; Conditions</a>
    <a href="/support">Support</a>
  </nav>;
}
