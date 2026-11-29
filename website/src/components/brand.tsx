import Image from "next/image";
import Link from "next/link";

export function BloomMark({ className = "", decorative = false }: { className?: string; decorative?: boolean }) {
  return (
    <Image
      src="/images/bloom-petals.webp"
      className={`bloom-mark ${className}`}
      alt={decorative ? "" : "Bloom mark"}
      width={384}
      height={384}
      unoptimized
    />
  );
}

export function Wordmark({ inverse = false, onClick }: { inverse?: boolean; onClick?: () => void }) {
  return (
    <Link className={`wordmark${inverse ? " wordmark-inverse" : ""}`} href="/" aria-label="Bloom home" onClick={onClick}>
      <BloomMark decorative />
      <span>bloom</span>
    </Link>
  );
}
