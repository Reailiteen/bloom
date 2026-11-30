import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CircleCheck,
  Dumbbell,
  Layers,
  Leaf,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import "@fontsource-variable/fraunces/wght.css";
import "./waitlist.css";
import { FAQList } from "@/components/faq-list";
import { SiteFooter } from "@/components/site-footer";
import { WaitlistMotion } from "@/components/waitlist-motion";
import { WaitlistForm } from "@/components/waitlist-form";
import { deviceOptions } from "@/lib/waitlist-preferences";
import { publishedCanonical } from "@/lib/site";

const imageRoot = "/images/bloom/waitlist";
const logo = `${imageRoot}/bloom-logo-trimmed.png`;

export const metadata: Metadata = {
  title: "Join the Bloom waitlist",
  description: "Get a launch notification when Bloom is ready for your devices. Turn screen time into real progress through study, exercise, reading, and tasks.",
  alternates: { canonical: publishedCanonical("/waitlist") },
  openGraph: {
    title: "Make time for what matters — Bloom",
    description: "Get launch updates for Bloom and build a healthier relationship with your screen.",
    url: publishedCanonical("/waitlist"),
    type: "website",
    images: [{ url: `${imageRoot}/hero-bottle.webp`, width: 768, height: 512, alt: "Sunlit desk with books, a Bloom-marked bottle, and a leafy plant." }],
  },
  twitter: {
    title: "Make time for what matters — Bloom",
    description: "Get launch updates for Bloom and build a healthier relationship with your screen.",
    images: [`${imageRoot}/hero-bottle.webp`],
  },
};

const pillars = [
  {
    id: "study",
    title: "Study",
    image: `${imageRoot}/pillar-study.webp`,
    alt: "An open notebook and pen on a softly sunlit study desk.",
    color: "#347fd1",
    Icon: BookOpen,
  },
  {
    id: "exercise",
    title: "Exercise",
    image: `${imageRoot}/pillar-exercise.webp`,
    alt: "A dumbbell and exercise mat in natural light.",
    color: "#24965a",
    Icon: Dumbbell,
  },
  {
    id: "read",
    title: "Read",
    image: `${imageRoot}/pillar-read.webp`,
    alt: "A stack of books in warm afternoon light.",
    color: "#c54b85",
    Icon: BookOpen,
  },
  {
    id: "tasks",
    title: "Tasks",
    image: `${imageRoot}/pillar-tasks.webp`,
    alt: "A checked task planner and pen on a purple surface.",
    color: "#8050d2",
    Icon: CircleCheck,
  },
] as const;

const questions = [
  {
    id: "waitlist-what-is-bloom",
    q: "What is Bloom?",
    a: "Bloom brings screen-time tools together with dedicated Study, Exercise, Read, and Tasks areas. Personal Mode can be used independently; family supervision is optional.",
  },
  {
    id: "waitlist-earned-time",
    q: "How does the earned screen time system work?",
    a: "When rewards are enabled, eligible activities can earn credits. Credits open timed access to the selected apps, and the window can continue counting down while an app is idle. There is no universal activity-to-screen-time conversion rate.",
  },
  {
    id: "waitlist-privacy",
    q: "Will my data be private and secure?",
    a: "Bloom’s public app privacy notice is still being finalized, so app data collection, storage, and retention details need confirmation before release. On this website, optional analytics stay off unless you consent. See the current privacy notice for website details.",
  },
  {
    id: "waitlist-launch",
    q: "How will I know when Bloom launches?",
    a: "After you confirm your email, we’ll send launch updates to that address. Joining the list is for notifications; it does not reserve early access, a discount, or a free subscription.",
  },
];

function ConceptArrow() {
  return (
    <svg className="waitlist-concept-arrow" viewBox="0 0 42 18" aria-hidden="true">
      <path pathLength="1" d="M1 9h37m-7-7 7 7-7 7" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default async function WaitlistPage({ searchParams }: { searchParams: Promise<{ device?: string | string[] }> }) {
  const { device } = await searchParams;
  const initialDevice = deviceOptions.find((option) => option.id === device)?.id;

  return (
    <div className="waitlist-page">
      <WaitlistMotion />

      <section className="waitlist-hero" aria-labelledby="waitlist-hero-title" data-waitlist-reveal="">
        <div className="waitlist-hero-photo">
          <Image
            src={`${imageRoot}/hero-bottle.webp`}
            alt="A Bloom-marked bottle, books, and a notebook on a sunlit desk beside a leafy plant."
            fill
            sizes="(max-width: 760px) 100vw, 78vw"
            preload
          />
        </div>
        <div className="waitlist-hero-shade" aria-hidden="true" />
        <div className="waitlist-shell waitlist-hero-shell">
          <div className="waitlist-hero-copy">
            <p className="waitlist-eyebrow waitlist-hero-eyebrow"><span aria-hidden="true" />Launching soon</p>
            <h1 id="waitlist-hero-title"><span>Make time for</span><span>what matters.</span></h1>
            <p className="waitlist-hero-lede">Bloom helps you turn screen time into real progress — through studying, exercising, reading, and getting things done.</p>
            <div className="waitlist-hero-signup" id="join" tabIndex={-1} aria-label="Join the Bloom launch notification list">
              <WaitlistForm variant="waitlist-hero" initialDevice={initialDevice} />
            </div>
            <p className="waitlist-hero-note">Be the first to know when Bloom launches.</p>
          </div>
        </div>
        <Image className="waitlist-hero-wave" src={`${imageRoot}/hero-wave.svg`} alt="" aria-hidden="true" width={440} height={120} unoptimized />
      </section>

      <section className="waitlist-idea" aria-labelledby="waitlist-idea-title" data-waitlist-reveal="">
        <div className="waitlist-shell waitlist-idea-grid">
          <header className="waitlist-idea-copy">
            <p className="waitlist-eyebrow"><span aria-hidden="true" />The idea</p>
            <h2 id="waitlist-idea-title">A healthier relationship with your screen.</h2>
            <p>Bloom limits distractions and rewards you with screen time as you make real progress in your life.</p>
          </header>
          <ol className="waitlist-concept" aria-label="Limit distractions, use Bloom, and make real progress">
            <li className="waitlist-concept-card waitlist-concept-limit" style={{ "--waitlist-stage-delay": "0ms" } as CSSProperties}>
              <Smartphone aria-hidden="true" />
              <span><strong>Limit</strong><br />distractions</span>
            </li>
            <li className="waitlist-concept-connector" aria-hidden="true"><ConceptArrow /></li>
            <li className="waitlist-concept-card waitlist-concept-brand" style={{ "--waitlist-stage-delay": "300ms" } as CSSProperties}>
              <Image src={logo} alt="" width={400} height={400} sizes="104px" />
            </li>
            <li className="waitlist-concept-connector" aria-hidden="true"><ConceptArrow /></li>
            <li className="waitlist-concept-card waitlist-concept-grow" style={{ "--waitlist-stage-delay": "600ms" } as CSSProperties}>
              <Image src={`${imageRoot}/sprout.svg`} alt="" width={80} height={80} unoptimized />
              <span><strong>Make</strong><br />real progress</span>
            </li>
          </ol>
        </div>
        <Image className="waitlist-idea-foliage" src={`${imageRoot}/decorative-foliage.webp`} alt="" aria-hidden="true" width={384} height={240} sizes="180px" />
      </section>

      <section className="waitlist-activities" aria-labelledby="waitlist-activities-title" data-waitlist-reveal="">
        <div className="waitlist-shell waitlist-activities-grid">
          <header className="waitlist-activities-copy">
            <p className="waitlist-eyebrow"><span aria-hidden="true" />Real-world activities</p>
            <h2 id="waitlist-activities-title"><span>Progress through</span><span>meaningful activities.</span></h2>
            <p>Earn screen time by investing in yourself through four connected pillars.</p>
          </header>
          <div className="waitlist-pillar-grid" aria-label="Bloom's four activity pillars">
            {pillars.map(({ id, title, image, alt, color, Icon }, index) => (
              <article className={`waitlist-pillar waitlist-pillar-${id}`} key={id} style={{ "--waitlist-pillar-color": color, "--waitlist-stage-delay": `${index * 90}ms` } as CSSProperties}>
                <div className="waitlist-pillar-photo">
                  <Image src={image} alt={alt} fill sizes="(max-width: 760px) 44vw, (max-width: 1080px) 17vw, 14vw" />
                </div>
                <div className="waitlist-pillar-label"><Icon aria-hidden="true" /><h3>{title}</h3></div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="waitlist-bigger" aria-labelledby="waitlist-bigger-title" data-waitlist-reveal="">
        <div className="waitlist-bigger-photo">
          <Image
            src={`${imageRoot}/bigger-picture.webp`}
            alt="Sunlight falls across a leafy houseplant, stacked books, and a ceramic mug beside a window."
            fill
            sizes="(max-width: 760px) 100vw, 34vw"
          />
        </div>
        <div className="waitlist-bigger-content">
          <div className="waitlist-bigger-intro">
            <p className="waitlist-eyebrow"><span aria-hidden="true" />Built for the bigger picture</p>
            <h2 id="waitlist-bigger-title">Focus. Build. Grow.</h2>
            <p>A single, intentional system that helps you stay focused, build lasting habits, and make steady progress in the areas that truly matter.</p>
          </div>
          <div className="waitlist-benefits">
            <article className="waitlist-benefit" style={{ "--waitlist-stage-delay": "0ms" } as CSSProperties}>
              <ShieldCheck aria-hidden="true" />
              <h3>Your data, your control</h3>
              <p>Website analytics are optional. Bloom’s app privacy details are still being finalized.</p>
            </article>
            <article className="waitlist-benefit" style={{ "--waitlist-stage-delay": "110ms" } as CSSProperties}>
              <Layers aria-hidden="true" />
              <h3>A focused, calm space</h3>
              <p>Designed to make room for meaningful activities and intentional screen time.</p>
            </article>
            <article className="waitlist-benefit" style={{ "--waitlist-stage-delay": "220ms" } as CSSProperties}>
              <Leaf aria-hidden="true" />
              <h3>A more balanced life</h3>
              <p>Use technology with intention while building habits beyond the screen.</p>
            </article>
          </div>
          <Link className="waitlist-privacy-link" href="/privacy-policy">Read the current Privacy Policy draft <ArrowRight aria-hidden="true" /></Link>
        </div>
      </section>

      <section className="waitlist-faq" aria-labelledby="waitlist-faq-title" data-waitlist-reveal="">
        <div className="waitlist-shell waitlist-faq-grid">
          <header className="waitlist-faq-intro">
            <p className="waitlist-eyebrow"><span aria-hidden="true" />FAQ</p>
            <h2 id="waitlist-faq-title">Common questions.</h2>
            <p>Quick answers about Bloom and the waitlist.</p>
          </header>
          <div className="waitlist-faq-list"><FAQList items={questions} indicator="chevron" /></div>
          <Image className="waitlist-faq-foliage" src={`${imageRoot}/faq-botanical.webp`} alt="" aria-hidden="true" width={550} height={270} sizes="160px" />
        </div>
      </section>

      <SiteFooter variant="waitlist" />
    </div>
  );
}
