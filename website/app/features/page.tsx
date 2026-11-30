import type { CSSProperties } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  Check,
  CircleCheck,
  Coins,
  Dumbbell,
  GraduationCap,
  Layers,
  LockKeyhole,
  MonitorSmartphone,
  Play,
  Smartphone,
  Users,
} from "lucide-react";
import "@fontsource-variable/fraunces/wght.css";
import "./features.css";
import { FAQList } from "@/components/faq-list";
import { FeaturesMotion } from "@/components/features-motion";
import { SiteFooter } from "@/components/site-footer";
import { platforms, publishedCanonical } from "@/lib/site";

const imageRoot = "/images/bloom/features";
const brandMark = "/images/bloom-v3/bloom-logo-trimmed.png";

export const metadata: Metadata = {
  title: "Features",
  description: "Explore Bloom’s earned screen-time rewards, flexible blocking modes, four growth pillars, progress tools, and family features.",
  alternates: { canonical: publishedCanonical("/features") },
  openGraph: {
    title: "More than screen time",
    description: "Tools to focus, build better habits, and make real progress with Bloom.",
    url: publishedCanonical("/features"),
    type: "website",
  },
  twitter: {
    title: "More than screen time",
    description: "Tools to focus, build better habits, and make real progress with Bloom.",
  },
};

const pillars = [
  {
    id: "exercise",
    name: "Exercise",
    icon: Dumbbell,
    image: `${imageRoot}/pillar-exercise.webp`,
    alt: "Black dumbbells on an exercise mat beside a water bottle in warm natural light.",
    description: "Build strength, stay active, and track your progress.",
  },
  {
    id: "study",
    name: "Study",
    icon: GraduationCap,
    image: `${imageRoot}/pillar-study.webp`,
    alt: "An open study notebook and pen on a sunlit desk.",
    description: "Plan, learn, practice, and reach your goals.",
  },
  {
    id: "read",
    name: "Read",
    icon: BookOpen,
    image: `${imageRoot}/pillar-read.webp`,
    alt: "An open book resting on a soft blanket in warm light.",
    description: "Build a reading habit and explore new ideas.",
  },
  {
    id: "tasks",
    name: "Tasks",
    icon: CircleCheck,
    image: `${imageRoot}/pillar-tasks.webp`,
    alt: "A spiral-bound planner with checked tasks and a pen on a wooden desk.",
    description: "Organize your work, manage your time, and get things done.",
  },
] as const;

const modes = [
  {
    id: "rewards",
    title: "Screen-Time Rewards",
    icon: Coins,
    description: "With rewards on, selected apps stay blocked by default; credits open a timed window.",
  },
  {
    id: "now",
    title: "Block Now",
    icon: Play,
    description: "Start a focus block whenever you want fewer distractions.",
  },
  {
    id: "schedules",
    title: "Routine Schedules",
    icon: CalendarDays,
    description: "Set recurring blocks for study, sleep, or your daily routines.",
  },
] as const;

const platformSummary = platforms.map(({ name, label }) => `${name}: ${label.toLowerCase()}`).join("; ");

const questions = [
  {
    id: "features-earned-time",
    q: "How does earned screen time work?",
    a: "When rewards are enabled, eligible activities can earn credits after Bloom accepts the activity. Credits open timed access to the apps you choose. That window can continue counting down while an app is idle. You can keep using Bloom’s activity areas without spending credits.",
  },
  {
    id: "features-no-blocking",
    q: "Can I use Bloom without blocking apps?",
    a: "Yes. Personal Mode works without family supervision, and the activity pillars can be used independently. Screen-Time Rewards is optional; when it is enabled, selected apps are blocked by default and credits open access windows for them.",
  },
  {
    id: "features-privacy",
    q: "Is my data private and secure?",
    a: "Bloom’s public app privacy notice is still a draft, so app collection, storage, and retention details need confirmation before release. On this website, optional analytics stay off unless you consent. The privacy page describes what remains to be reviewed.",
  },
  {
    id: "features-family",
    q: "Can I use Bloom for my family?",
    a: "Family tools are optional. Each family member keeps a separate account and wallet; supervision shares only information that is explicitly permitted.",
  },
  {
    id: "features-devices",
    q: "Which devices does Bloom support?",
    a: `Current release status: ${platformSummary}. There are no verified public download links or release dates yet. App choices and operating-system permissions remain specific to each device where required.`,
  },
];

function ProcessArrow({ className = "" }: { className?: string }) {
  return (
    <svg className={`features-process-arrow ${className}`} viewBox="0 0 34 16" aria-hidden="true">
      <path pathLength="1" d="M1 8h30m-6-6 6 6-6 6" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function FeaturesPage() {
  return (
    <div className="features-page">
      <FeaturesMotion />

      <section className="features-hero" aria-labelledby="features-title" data-features-reveal="">
        <div className="features-hero-photo">
          <Image
            src={`${imageRoot}/hero-hourglass.webp`}
            alt="A glass hourglass, books, and a pencil holder on a sunlit desk beside a leafy plant."
            fill
            sizes="100vw"
            preload
          />
        </div>
        <div className="features-shell features-hero-shell">
          <div className="features-hero-copy">
            <p className="features-eyebrow features-reveal-item">Features</p>
            <h1 id="features-title" className="features-reveal-item"><span>More than</span><span>screen time.</span></h1>
            <p className="features-hero-lede features-reveal-item">A complete set of tools to focus, build better habits, and make real progress in your life.</p>
          </div>
        </div>
      </section>

      <section className="features-core" id="earned-screen-time" aria-labelledby="features-core-title" data-features-reveal="">
        <div className="features-core-banner">
          <div className="features-core-photo">
            <Image
              src={`${imageRoot}/reward-phone-illustrative.webp`}
              alt="Illustrative Bloom phone screen showing an example credit balance and activity rewards on a knitted blanket."
              fill
              sizes="(max-width: 760px) 100vw, 68vw"
            />
          </div>
          <div className="features-core-shade" aria-hidden="true" />
          <div className="features-core-copy">
            <p className="features-eyebrow features-reveal-item">The core idea</p>
            <h2 id="features-core-title" className="features-reveal-item">Earn your screen time.<br />Make real progress.</h2>
            <p className="features-core-description features-reveal-item">With rewards enabled, eligible exercise, study, reading, and task activities can earn credits that open the apps you choose.</p>
            <ol className="features-process" aria-label="How earned screen time works">
              <li className="features-process-stage" style={{ "--feature-delay": "0ms" } as CSSProperties}>
                <span className="features-process-icon"><Layers aria-hidden="true" /></span>
                <span>Do meaningful<br />activities</span>
              </li>
              <li className="features-process-connector" aria-hidden="true"><ProcessArrow /></li>
              <li className="features-process-stage features-process-brand" style={{ "--feature-delay": "420ms" } as CSSProperties}>
                <Image src={brandMark} alt="" width={400} height={400} sizes="46px" />
                <span>Earn screen<br />time</span>
              </li>
              <li className="features-process-connector" aria-hidden="true"><ProcessArrow /></li>
              <li className="features-process-stage" style={{ "--feature-delay": "840ms" } as CSSProperties}>
                <span className="features-process-icon"><Smartphone aria-hidden="true" /></span>
                <span>Use it on<br />your terms</span>
              </li>
            </ol>
            <p className="features-illustrative-note features-reveal-item">Screen amounts shown are illustrative examples, not fixed reward rates.</p>
          </div>
        </div>
      </section>

      <section className="features-modes" id="blocking-modes" aria-labelledby="features-modes-title" data-features-reveal="">
        <div className="features-shell features-modes-grid">
          <header className="features-modes-intro features-reveal-item">
            <h2 id="features-modes-title">Take control<br />of distractions.</h2>
            <p>Flexible blocking tools that fit your day and goals.</p>
          </header>
          <div className="features-mode-grid">
            {modes.map(({ id, title, icon: Icon, description }, index) => (
              <article className={`features-mode features-mode-${id}`} key={id} style={{ "--feature-delay": `${index * 120}ms` } as CSSProperties}>
                <Icon aria-hidden="true" className={`features-mode-icon features-mode-icon-${id}`}>
                  {id === "schedules" && <path className="features-calendar-check" pathLength="1" d="m8 15 2.5 2.5L16 12" />}
                </Icon>
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="features-pillars" id="pillars" aria-labelledby="features-pillars-title" data-features-reveal="">
        <div className="features-pillar-shell">
          <header className="features-pillar-heading">
            <div className="features-reveal-item">
              <h2 id="features-pillars-title">Four pillars for a more balanced life.</h2>
              <p>Integrated, focused ecosystems for the core areas of your growth.</p>
            </div>
            <Link className="features-explore-link features-reveal-item" href="#supporting-capabilities">Explore all features <ArrowRight aria-hidden="true" /></Link>
          </header>
          <ul className="features-pillar-grid">
            {pillars.map(({ id, name, icon: Icon, image, alt, description }, index) => (
              <li className={`features-pillar-card features-pillar-${id}`} key={id} style={{ "--feature-delay": `${index * 90}ms` } as CSSProperties}>
                <Image src={image} alt={alt} fill sizes="(max-width: 760px) 46vw, (max-width: 1100px) 45vw, 23vw" />
                <div className="features-pillar-overlay" aria-hidden="true" />
                <div className="features-pillar-copy">
                  <h3><Icon aria-hidden="true" />{name}</h3>
                  <p>{description}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="features-capabilities" id="supporting-capabilities" aria-label="More Bloom capabilities" data-features-reveal="">
        <div className="features-shell features-capability-grid">
          <article className="features-capability features-reveal-item">
            <BarChart3 aria-hidden="true" />
            <div><h2>Track your progress.</h2><p>See your activities, earned credits, and habits come together over time.</p></div>
          </article>
          <article className="features-capability features-reveal-item">
            <Users aria-hidden="true" />
            <div><h2>For you, or for your family.</h2><p>Use Personal Mode on your own, or add optional family guidance with separate accounts and wallets.</p></div>
          </article>
          <article className="features-capability features-reveal-item">
            <MonitorSmartphone aria-hidden="true" />
            <div><h2>Across supported devices.</h2><p>Your account balance is shared; app choices and permissions stay device-specific where needed.</p></div>
          </article>
        </div>
      </section>

      <section className="features-privacy" aria-labelledby="features-privacy-title" data-features-reveal="">
        <div className="features-privacy-photo">
          <Image src={`${imageRoot}/privacy-leaves.webp`} alt="" fill sizes="(max-width: 760px) 100vw, 32vw" />
        </div>
        <div className="features-privacy-shade" aria-hidden="true" />
        <div className="features-privacy-message features-reveal-item">
          <LockKeyhole aria-hidden="true" />
          <div>
            <p className="features-eyebrow">Privacy &amp; trust</p>
            <h2 id="features-privacy-title">Your data, your control.</h2>
            <p className="features-privacy-copy">Bloom’s app privacy notice is still being finalized. Here, optional website analytics stay off until you consent, and family members keep separate accounts and wallets.</p>
          </div>
        </div>
        <ul className="features-privacy-points">
          <li className="features-reveal-item"><Check aria-hidden="true" />Separate family accounts</li>
          <li className="features-reveal-item"><Check aria-hidden="true" />Optional website analytics</li>
          <li className="features-reveal-item"><Check aria-hidden="true" /><Link href="/delete-account">Account deletion requests</Link></li>
        </ul>
      </section>

      <section className="features-faq" aria-labelledby="features-faq-title" data-features-reveal="">
        <div className="features-shell features-faq-shell">
          <header className="features-faq-intro features-reveal-item">
            <p className="features-eyebrow">FAQ</p>
            <h2 id="features-faq-title"><span>Common</span><span>questions.</span></h2>
            <p>Quick answers to the most important things about Bloom.</p>
            <Link href="/faq" className="features-faq-more">More questions <ArrowRight aria-hidden="true" /></Link>
          </header>
          <div className="features-faq-content features-reveal-item">
            <FAQList items={questions} indicator="chevron" />
          </div>
          <div className="features-faq-botanical" aria-hidden="true">
            <Image src={`${imageRoot}/faq-botanical.webp`} alt="" fill sizes="180px" />
          </div>
        </div>
      </section>

      <SiteFooter variant="features" />
    </div>
  );
}
