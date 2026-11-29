import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronRight } from "lucide-react";
import { BloomMark } from "@/components/brand";
import { PlatformList } from "@/components/platform-list";
import { TrackedLink } from "@/components/tracked-link";
import { WaitlistForm } from "@/components/waitlist-form";
import { faqs, site } from "@/lib/site";

const schema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Bloom",
  applicationCategory: "LifestyleApplication",
  description: "A digital wellbeing and productivity app connecting exercise, study, reading and tasks with intentional screen time.",
  operatingSystem: "Android, macOS",
  url: site.origin || undefined,
};

const steps = [
  { label: "Activity", title: "Do something worthwhile.", detail: "Finish a workout, study session, reading session or task." },
  { label: "Credits", title: "Add to your balance.", detail: "Eligible activities earn screen time when the feature is enabled." },
  { label: "Screen time", title: "Decide when to use it.", detail: "Spend credits when you want to open a selected app." },
];

const pillars = [
  { id: "exercise", name: "Exercise", detail: "Plan workouts, follow a session and track your progress." },
  { id: "study", name: "Study", detail: "Organize courses and lessons, then make time to practise and revise." },
  { id: "read", name: "Read", detail: "Keep a reading list and see how far you get, one session at a time." },
  { id: "tasks", name: "Tasks", detail: "Give everyday responsibilities a place in your plans and follow through." },
];

const modes = [
  { id: "earned", timing: "By default", title: "Earned screen time", detail: "Keep selected apps restricted until you choose to spend time you’ve earned.", example: "Read first, scroll later." },
  { id: "now", timing: "On demand", title: "Block now", detail: "Start a voluntary blocking session whenever you want uninterrupted time.", example: "Clear the next hour for study." },
  { id: "scheduled", timing: "On a schedule", title: "Scheduled blocking", detail: "Set recurring blocks that match the routine you want to keep.", example: "Put distractions away at bedtime." },
];

export default function HomePage() {
  return (
    <div className="bloom-home">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />
      <section className="campaign-hero" aria-labelledby="campaign-title">
        <div className="page-width campaign-masthead">
          <h1 id="campaign-title">Make screen<br /><em>time worth it.</em></h1>
          <div className="campaign-pitch">
            <p>Exercise, study, read, or finish a task. Earn time in the apps you’d usually open by habit, then choose when to use it.</p>
            <div className="campaign-actions">
              <TrackedLink className="button button-dark" href="#join" event="homepage_cta_clicked" properties={{ destination: "waitlist", placement: "hero" }}>
                Join the waitlist <ArrowRight aria-hidden="true" />
              </TrackedLink>
              <TrackedLink className="campaign-link" href="/download" event="homepage_cta_clicked" properties={{ destination: "download", placement: "hero" }}>
                See platforms <ArrowUpRight aria-hidden="true" />
              </TrackedLink>
            </div>
          </div>
        </div>
      </section>

      <section className="page-width campaign-waitlist" id="join" tabIndex={-1} aria-labelledby="campaign-waitlist-title">
        <div className="campaign-waitlist-copy">
          <h2 id="campaign-waitlist-title">Join the Bloom <em>waitlist.</em></h2>
          <p>Choose your devices and get an email when Bloom launches for them.</p>
        </div>
        <WaitlistForm />
      </section>

      <div className="page-width campaign-showcase">
        <figure className="campaign-stage">
          <div className="campaign-device">
            <Image
              src="/images/bloom-home-preview.webp"
              alt="Bloom’s home screen with a shared screen time balance and shortcuts to Exercise, Study, Read and Tasks."
              width={800}
              height={1640}
              sizes="(max-width: 760px) 64vw, 365px"
            />
          </div>
          <figcaption>Bloom home screen · App preview</figcaption>
        </figure>
      </div>

      <section className="campaign-intro campaign-section" id="why-bloom">
        <div className="page-width campaign-split">
          <h2>More room for<br /><em>what matters.</em></h2>
          <p>Opening an app takes a second. Finding time to exercise, finish a chapter, or sit down to study takes a little more intention. Bloom helps you give those things a place in your day, then decide when you want to go back online.</p>
        </div>
      </section>

      <section className="campaign-loop campaign-section" id="how-it-works">
        <div className="page-width">
          <div className="campaign-split campaign-heading">
            <div>
              <p className="campaign-label">How it works</p>
              <h2>Progress <em>earns time.</em></h2>
            </div>
            <p>Turn on earned screen time, choose which apps to limit, and build up credits through eligible activities.</p>
          </div>
          <ol className="campaign-flow">
            {steps.map((step) => (
              <li key={step.label}>
                <span className="campaign-label">{step.label}</span>
                <h3>{step.title}</h3>
                <p>{step.detail}</p>
              </li>
            ))}
          </ol>
          <p className="campaign-fine">Availability depends on your device and permissions. <Link href="/download">See platform details</Link>.</p>
        </div>
      </section>

      <section className="campaign-pillars campaign-section" id="pillars">
        <div className="page-width">
          <div className="campaign-heading">
            <p className="campaign-label">The four pillars</p>
            <h2>Make time to <em>move forward.</em></h2>
          </div>
          <div className="campaign-pillar-grid">
            <dl className="campaign-pillar-list">
              {pillars.map((pillar) => (
                <div className={`campaign-pillar campaign-pillar-${pillar.id}`} key={pillar.id} id={`pillar-${pillar.id}`}>
                  <dt>{pillar.name}</dt>
                  <dd>{pillar.detail}</dd>
                </div>
              ))}
            </dl>
            <figure className="campaign-activity">
              <Image
                src="/images/bloom-activity-preview.webp"
                alt="Detail of the four activity shortcuts on the Bloom home screen."
                width={920}
                height={621}
                sizes="(max-width: 760px) 85vw, 500px"
              />
              <figcaption>Four activity areas share one screen time balance.</figcaption>
            </figure>
          </div>
        </div>
      </section>

      <section className="campaign-control campaign-section" id="control-modes">
        <div className="page-width">
          <div className="campaign-split campaign-heading">
            <div>
              <p className="campaign-label">App blocking</p>
              <h2>Your day.<br /><em>Your kind of focus.</em></h2>
            </div>
            <p>Choose how and when Bloom limits distracting apps.</p>
          </div>
          <div className="campaign-mode-list">
            {modes.map((mode) => (
              <article className="campaign-mode" key={mode.id}>
                <div className="campaign-mode-timing">
                  <span className="campaign-label">{mode.timing}</span>
                  <span className={`campaign-track campaign-track-${mode.id}`} aria-hidden="true"><i /><i /><i /></span>
                </div>
                <h3>{mode.title}</h3>
                <div><p>{mode.detail}</p><p className="campaign-example">{mode.example}</p></div>
              </article>
            ))}
          </div>
          <p className="campaign-fine">Blocking modes vary by operating system and require device permissions.</p>
        </div>
      </section>

      <section className="campaign-family campaign-section" id="families">
        <div className="page-width campaign-family-grid">
          <div className="campaign-family-copy">
            <p className="campaign-label">For individuals and families</p>
            <h2>Build habits<br /><em>together.</em></h2>
          </div>
          <div className="campaign-family-details">
            <div>
              <h3>On your own</h3>
              <p>Give exercise, study, reading and daily tasks a place in your routine. You can use Bloom without an organization or a family group.</p>
            </div>
            <div>
              <h3>With your family</h3>
              <p>Each person keeps their own account and balance. Optional guardian tools help parents take part where the device and app support it.</p>
            </div>
            <p className="campaign-fine">Family features vary by app version, device and permissions.</p>
          </div>
        </div>
      </section>

      <section className="campaign-platforms campaign-section" id="platforms">
        <div className="page-width">
          <div className="campaign-split campaign-heading">
            <div>
              <p className="campaign-label">Availability</p>
              <h2>Bloom on <em>your device.</em></h2>
            </div>
            <div><p>Bloom is a paid app. Public downloads are being prepared.</p><Link className="campaign-link" href="/download">Platform details <ArrowUpRight aria-hidden="true" /></Link></div>
          </div>
          <PlatformList />
        </div>
      </section>

      <section className="campaign-faq campaign-section">
        <div className="page-width campaign-split">
          <div>
            <h2>Common<br /><em>questions.</em></h2>
            <Link className="campaign-link" href="/faq">Read the full FAQ <ArrowRight aria-hidden="true" /></Link>
          </div>
          <div className="faq-teaser-list">
            {faqs.slice(0, 4).map((item) => (
              <details key={item.q}>
                <summary>{item.q}<ChevronRight aria-hidden="true" /></summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="campaign-close">
        <div className="page-width campaign-close-inner">
          <div>
            <h2>Make room for a<br /><em>different routine.</em></h2>
            <div className="campaign-actions">
              <Link className="button button-white" href="#join">Join the waitlist <ArrowRight aria-hidden="true" /></Link>
              <Link className="campaign-link" href="/download">See platform availability <ArrowUpRight aria-hidden="true" /></Link>
            </div>
          </div>
          <BloomMark decorative />
        </div>
      </section>
    </div>
  );
}
