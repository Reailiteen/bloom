import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight, BookOpen, CalendarDays, CircleCheck, Coins, Dumbbell,
  Layers, LockKeyhole, Play, ShieldCheck, Smartphone, User, Users,
} from "lucide-react";
import "@fontsource-variable/fraunces/wght.css";
import "./how-it-works.css";
import { FAQList } from "@/components/faq-list";
import { HowItWorksMotion } from "@/components/how-it-works-motion";
import { publishedCanonical } from "@/lib/site";

const imagePath = "/images/bloom/how-it-works";
const logo = "/images/bloom-v3/bloom-logo-trimmed.png";
const description = "Learn how Bloom links study, exercise, reading and tasks to optional screen-time rewards, flexible blocking and healthier routines.";

export const metadata: Metadata = {
  title: "How It Works",
  description,
  alternates: { canonical: publishedCanonical("/how-it-works") },
  openGraph: { title: "How Bloom Works", description, url: publishedCanonical("/how-it-works"), type: "website" },
  twitter: { title: "How Bloom Works", description },
};

const pillars = [
  { id: "study", name: "Study", icon: BookOpen, image: `${imagePath}/study-notebook.webp` },
  { id: "exercise", name: "Exercise", icon: Dumbbell, image: `${imagePath}/exercise-dumbbells.webp` },
  { id: "read", name: "Read", icon: BookOpen, image: "/images/bloom-v3/pillar-read-hd.webp" },
  { id: "tasks", name: "Tasks", icon: CircleCheck, image: "/images/bloom-v3/pillar-tasks-hd.webp" },
];

const stages = [
  { tone: "blue", name: "Plan", icon: CalendarDays, detail: "Set your routines and goals." },
  { tone: "purple", name: "Focus", icon: Play, detail: "Block distractions and do the work." },
  { tone: "green", name: "Earn", icon: Coins, detail: "Earn credits from eligible activities." },
  { tone: "pink", name: "Use", icon: Smartphone, detail: "Spend them on time for the apps you choose." },
];

const questions = [
  { id: "earned-time", q: "How does earned screen time work?", a: "Enable rewards and complete an eligible activity to earn credits once Bloom accepts it. Spending credits starts a timed access window for the apps you chose. The window can keep counting down while those apps are idle. You can keep using the four activity areas with rewards turned off." },
  { id: "choose-apps", q: "Can I choose which apps to block?", a: "Yes, on supported devices. Choose which apps Bloom manages and grant the permissions your operating system needs. App selections, permissions and available controls can differ by device." },
  { id: "individual-family", q: "What’s the difference between individual and family mode?", a: "Individual Mode works on its own. Family Mode adds optional guardian tools on supported devices. Each family member keeps a separate account and wallet, and sharing follows the permissions you set." },
  { id: "combined-modes", q: "Can I use different blocking modes at the same time?", a: "Bloom offers rewards, manual blocking and recurring schedules. What happens when two modes overlap hasn’t been confirmed across devices. Check which mode is active on your device before relying on it." },
];

function RewardCycle() {
  return (
    <div className="hiw-cycle" data-hiw-reveal="">
      <svg className="hiw-cycle-arrows" viewBox="0 0 620 332" preserveAspectRatio="none" aria-hidden="true">
        <path className="hiw-cycle-arrow hiw-cycle-arrow-one" pathLength="1" d="M202 48C266 3 350 3 418 48M407 47l11 1-3-11" />
        <path className="hiw-cycle-arrow hiw-cycle-arrow-two" pathLength="1" d="M535 208c-8 27-33 51-61 57m6-11-6 11 12 4" />
        <path className="hiw-cycle-arrow hiw-cycle-arrow-three" pathLength="1" d="M145 266c-31-8-58-30-65-57m-5 12 5-12 11 6" />
      </svg>
      <Image className="hiw-cycle-brand" src={logo} width={400} height={400} sizes="120px" alt="" />
      <ol className="hiw-cycle-cards">
        <li className="hiw-cycle-card hiw-cycle-activity">
          <CircleCheck aria-hidden="true" />
          <div><h3>Do meaningful activities</h3><p>Study, exercise, read, or complete your tasks.</p></div>
        </li>
        <li className="hiw-cycle-card hiw-cycle-earn">
          <Coins aria-hidden="true" />
          <div><h3>Earn screen time</h3><p>Earn credits for eligible activities when rewards are on.</p></div>
        </li>
        <li className="hiw-cycle-card hiw-cycle-use">
          <Smartphone aria-hidden="true" />
          <div><h3>Use your time</h3><p>Spend credits to open a timed window for the apps you choose.</p></div>
        </li>
      </ol>
    </div>
  );
}

export default function HowItWorksPage() {
  return (
    <div className="hiw-page">
      <HowItWorksMotion />
      <section className="hiw-hero" aria-labelledby="hiw-title" data-hiw-reveal="">
        <div className="hiw-shell hiw-hero-shell">
          <div className="hiw-hero-copy">
            <p className="hiw-eyebrow">How it works</p>
            <h1 id="hiw-title"><span>Reclaim your time</span><span>and grow with it.</span></h1>
            <p>Bloom connects access to digital distractions with meaningful real-world activities, so your time moves you forward.</p>
            <div className="hiw-actions">
              <Link className="button button-dark hiw-button" href="/download">Get Bloom <ArrowRight aria-hidden="true" /></Link>
              <Link className="button hiw-button hiw-button-outline" href="#core-mechanism"><ArrowRight aria-hidden="true" /> See how it works</Link>
            </div>
          </div>
        </div>
        <div className="hiw-hero-photo">
          <Image src={`${imagePath}/hero-workspace.webp`} alt="A sunlit desk with books, a ceramic mug, a plant, and a laptop." fill sizes="(max-width: 767px) 100vw, 68vw" preload />
        </div>
      </section>

      <section className="hiw-core hiw-dark" id="core-mechanism" aria-labelledby="hiw-core-title">
        <div className="hiw-shell hiw-core-grid">
          <div className="hiw-core-copy">
            <p className="hiw-eyebrow">The core mechanism</p>
            <h2 id="hiw-core-title">Turn your effort into time freedom.</h2>
            <p>With rewards enabled, real-world progress can earn time in the apps you choose. You can also study, exercise, read, and complete tasks without using rewards.</p>
          </div>
          <RewardCycle />
        </div>
      </section>

      <section className="hiw-pillars" aria-labelledby="hiw-pillars-title">
        <div className="hiw-shell hiw-pillars-grid">
          <div>
            <h2 id="hiw-pillars-title">Four pillars for real progress.</h2>
            <p>Meaningful activities that build a healthier, more focused, and more organized life.</p>
          </div>
          <ul className="hiw-pillar-cards">
            {pillars.map(({ id, name, icon: Icon, image }) => (
              <li key={id}>
                <Link href={`/faq#${id}`} className={`hiw-pillar hiw-pillar-${id}`}>
                  <span className="hiw-pillar-photo"><Image src={image} alt="" fill sizes="(max-width: 767px) 46vw, 17vw" /></span>
                  <span className="hiw-pillar-label"><Icon aria-hidden="true" />{name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="hiw-blocking" aria-labelledby="hiw-blocking-title">
        <figure className="hiw-blocking-photo">
          <div className="hiw-blocking-shot">
            <Image src={`${imagePath}/blocking-phone.webp`} alt="A phone showing the Bloom logo on a knitted blanket." fill sizes="(max-width: 767px) 100vw, 46vw" />
            <div className="hiw-phone-brand" aria-hidden="true">
              <Image src={logo} alt="" width={400} height={400} sizes="58px" />
              <span>Bloom</span>
            </div>
          </div>
        </figure>
        <div className="hiw-shell hiw-blocking-grid">
          <div className="hiw-blocking-copy">
            <p className="hiw-eyebrow">Three ways to stay focused</p>
            <h2 id="hiw-blocking-title">Flexible control, your way.</h2>
            <p>Choose the blocking approach that fits your day and style.</p>
            <div className="hiw-modes">
              <article className="hiw-mode hiw-mode-rewards">
                <Layers aria-hidden="true" />
                <h3>Screen-Time Rewards</h3>
                <p>On supported devices, spend earned credits to give selected apps a timed access window.</p>
              </article>
              <article className="hiw-mode hiw-mode-now">
                <Play aria-hidden="true" />
                <h3>Start Blocking Now</h3>
                <p>Start a focus block when you need fewer distractions.</p>
              </article>
              <article className="hiw-mode hiw-mode-schedule">
                <CalendarDays aria-hidden="true"><path className="hiw-calendar-check" pathLength="1" d="m8 15 2.5 2.5L16 12" /></CalendarDays>
                <h3>Routine Schedules</h3>
                <p>Set recurring blocks for study, sleep, or any part of your routine.</p>
              </article>
            </div>
          </div>
        </div>
      </section>

      <section className="hiw-routine hiw-dark" aria-labelledby="hiw-routine-title">
        <div className="hiw-shell hiw-routine-grid">
          <div>
            <p className="hiw-eyebrow">A simple daily flow</p>
            <h2 id="hiw-routine-title">Make it part of your routine.</h2>
            <p>Plan your day, focus on what matters, earn time, and stay consistent.</p>
          </div>
          <ol className="hiw-stages" data-hiw-reveal="">
            {stages.map(({ tone, name, icon: Icon, detail }, index) => (
              <li key={name} className={`hiw-stage hiw-stage-${tone}`}>
                <div className="hiw-stage-badge"><Icon aria-hidden="true" /><h3>{name}</h3></div>
                <p>{detail}</p>
                {index < stages.length - 1 && (
                  <svg className="hiw-stage-arrow" viewBox="0 0 40 24" aria-hidden="true">
                    <path pathLength="1" d="M2 12h35m-7-5 7 5-7 5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="hiw-family" aria-labelledby="hiw-family-title">
        <div className="hiw-shell hiw-family-grid">
          <div>
            <h2 id="hiw-family-title">For you, or for your family.</h2>
            <p>Bloom works for individuals who want to grow, and for families who want a healthier digital balance together.</p>
          </div>
          <div className="hiw-family-cards" data-hiw-reveal="">
            <article>
              <User aria-hidden="true" />
              <h3>Individual Mode</h3>
              <p>A personal experience to build focus, habits, and real progress.</p>
            </article>
            <article>
              <Users aria-hidden="true" />
              <h3>Family / Guardian Mode</h3>
              <p>Set healthy boundaries on supported devices. Everyone keeps their own account and wallet.</p>
            </article>
          </div>
          <figure className="hiw-family-photo">
            <Image src={`${imagePath}/family-workspace.webp`} alt="Books stacked beside a sunny window and trailing plant." fill sizes="(max-width: 767px) 100vw, 34vw" />
          </figure>
        </div>
      </section>

      <section className="hiw-privacy" aria-labelledby="hiw-privacy-title">
        <figure className="hiw-privacy-photo">
          <Image src={`${imagePath}/privacy-leaves.webp`} alt="" fill sizes="(max-width: 767px) 100vw, 30vw" />
        </figure>
        <div className="hiw-shell hiw-privacy-grid">
          <div className="hiw-privacy-copy">
            <p className="hiw-eyebrow">Your data, yours</p>
            <h2 id="hiw-privacy-title">Designed with privacy in mind.</h2>
            <p>Optional website analytics stay off until you consent. Linked family accounts share information according to your permissions.</p>
          </div>
          <div className="hiw-trust" data-hiw-reveal="">
            <article><LockKeyhole aria-hidden="true" /><h3>Account controls</h3><p>Export app data or <Link href="/delete-account">request deletion</Link>.</p></article>
            <article><Layers aria-hidden="true" /><h3>Separate accounts</h3><p>Family members keep their own data and wallets.</p></article>
            <article><ShieldCheck aria-hidden="true" /><h3>Optional analytics</h3><p>Manage your choice in <Link href="/cookies">cookie settings</Link>.</p></article>
          </div>
        </div>
      </section>

      <section className="hiw-faq" aria-labelledby="hiw-faq-title">
        <div className="hiw-shell hiw-faq-grid">
          <div>
            <p className="hiw-eyebrow">FAQ</p>
            <h2 id="hiw-faq-title">Common questions.</h2>
            <p>Quick answers to the most common questions about how Bloom works.</p>
          </div>
          <FAQList items={questions} indicator="chevron" />
        </div>
      </section>
    </div>
  );
}
