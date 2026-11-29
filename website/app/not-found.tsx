import Link from "next/link";

export default function NotFound() { return <section className="centered-message page-width"><p className="eyebrow">A little detour</p><h1>This page<br/><em>isn’t here.</em></h1><p className="page-lede">The link may have changed. Let’s get you back to somewhere useful.</p><Link className="button button-dark" href="/">Back to Bloom</Link></section>; }
