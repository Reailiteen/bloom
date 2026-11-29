import Image from "next/image";
import { Activity, ArrowRight, Bell, BookOpen, CalendarDays, Check, Goal, ListChecks, LockKeyhole, Play, ShieldCheck, Smartphone, Timer, User, Users } from "lucide-react";
import { TrackedLink } from "@/components/tracked-link";
import { FAQList } from "@/components/faq-list";
import { HomeDeviceMotion } from "@/components/home-device-motion";
import { HomeMotion } from "@/components/home-motion";
import { PillarCarousel } from "@/components/pillar-carousel";
import { homeFaqs, site } from "@/lib/site";

const schema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Bloom",
  applicationCategory: "LifestyleApplication",
  description: "A personal growth app for exercise, education, reading, tasks, and intentional screen time.",
  operatingSystem: "Android, macOS",
  url: site.origin || undefined,
};

const processSteps = [
  { icon: Goal, title: "Do meaningful things.", detail: "Exercise, study, read, or get a task done." },
  { icon: null, title: "Build your balance.", detail: "Eligible activities can earn credits when rewards are enabled." },
  { icon: Smartphone, title: "Use time intentionally.", detail: "Spend credits to open the apps you selected." },
];

const pillars = [
  { id: "exercise", name: "Exercise", detail: "Build physical health and energy.", photo: "pillar-exercise.webp", icon: Activity },
  { id: "study", name: "Study", detail: "Deepen focus and make progress.", photo: "pillar-study.webp", icon: BookOpen },
  { id: "read", name: "Read", detail: "Grow your knowledge and perspective.", photo: "pillar-read-hd.webp", icon: BookOpen },
  { id: "tasks", name: "Tasks", detail: "Plan, organize, and get things done.", photo: "pillar-tasks-hd.webp", icon: ListChecks },
];

const controlModes = [
  { icon: Timer, title: "Earned Screen Time", detail: "Earn credits from eligible activities when rewards are on, then spend them on access to selected apps." },
  { icon: Play, title: "Start Blocking Now", detail: "Start a focus session to block selected apps when you need fewer distractions." },
  { icon: CalendarDays, title: "Routine Schedules", detail: "Set repeating blocks for study, sleep, or your own routine." },
];

const familyFeatures = [
  { icon: User, title: "Individual Mode", detail: "A personal space for your own goals." },
  { icon: Users, title: "Family Mode", detail: "Grow together while keeping separate accounts and wallets." },
  { icon: ShieldCheck, title: "Guardian Controls", detail: "Set boundaries and stay informed where supported." },
];

export default function HomePage() {
  return (
    <div className="bloom-home">
      <HomeMotion />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }} />

      <section className="home-hero" aria-labelledby="home-title" data-bloom-reveal="">
        <div className="home-hero-inner bloom:grid bloom:grid-cols-12 bloom:gap-x-8">
          <div className="home-hero-copy bloom:col-span-6">
            <h1 id="home-title"><span className="home-hero-line">Reclaim your time.</span><br /><span className="home-hero-line">Build something</span><br /><span className="home-hero-line"><em>better</em> with it.</span></h1>
            <p className="home-hero-lede">Bloom brings exercise, study, reading and everyday tasks together, so you can choose how screen time fits into your day.</p>
            <div className="home-actions">
              <TrackedLink
                className="button button-dark home-button"
                href="/download"
                event="homepage_cta_clicked"
                properties={{ destination: "download", placement: "hero" }}
              >
                Get Bloom <ArrowRight aria-hidden="true" />
              </TrackedLink>
              <TrackedLink
                className="button home-button home-hero-secondary"
                href="#how-it-works"
                event="homepage_cta_clicked"
                properties={{ destination: "how_it_works", placement: "hero" }}
              >
                See how it works
              </TrackedLink>
            </div>
          </div>

          <figure className="home-hero-media">
            <div className="home-hero-shot">
              <Image
                className="home-hero-photo"
                src="/images/bloom-v3/hero-desk-branded.webp"
                alt="A sunlit desk with a laptop, a mug and a stack of books."
                width={768}
                height={512}
                sizes="(max-width: 960px) 100vw, 70vw"
                preload
              />
            </div>
          </figure>
        </div>
      </section>

      <section className="home-problem" aria-labelledby="problem-title">
        <Image className="home-leaf-shadow" src="/images/bloom-v3/leaf-shadow.svg" alt="" width={520} height={640} aria-hidden="true" />
        <div className="home-problem-grid bloom:grid bloom:grid-cols-12 bloom:gap-x-8">
          <figure className="home-problem-photo bloom:col-span-6" data-bloom-reveal="">
            <Image
              src="/images/bloom-v3/distraction-phone.webp"
              alt="A phone displaying social apps rests on a soft blanket in dappled light."
              width={768}
              height={512}
              sizes="(max-width: 820px) calc(100vw - 40px), 50vw"
              loading="eager"
            />
          </figure>
          <div className="home-problem-copy bloom:col-span-6">
            <p className="home-section-tag home-tag-lilac">The problem</p>
            <h2 id="problem-title">Where does your<br className="desktop-break" /> time go?</h2>
            <p>Digital distractions are designed to keep you coming back. It’s easy to lose hours to apps that don’t add much to your day.</p>
          </div>
        </div>
      </section>

      <section className="home-solution" id="how-it-works" aria-labelledby="solution-title" data-bloom-reveal="">
        <div className="home-solution-grid bloom:grid bloom:grid-cols-12 bloom:gap-x-6">
          <div className="home-solution-copy bloom:col-span-3">
            <p className="home-section-tag home-tag-blue">The solution</p>
            <h2 id="solution-title">Meet Bloom.</h2>
            <p>A focused growth platform that makes room for meaningful activities and more intentional screen time.</p>
          </div>
          <ol className="home-process bloom:col-span-7">
            {processSteps.map(({ icon: Icon, title, detail }, index) => (
              <li className="home-process-card" key={title}>
                {Icon ? <Icon className="home-process-icon" aria-hidden="true" /> : (
                  <Image className="home-process-icon" src="/images/bloom-v3/bloom-logo-trimmed.png" alt="" width={44} height={44} />
                )}
                <h3>{title}</h3>
                <p>{detail}</p>
                {index < processSteps.length - 1 && <ArrowRight className="home-process-connector" aria-hidden="true" />}
              </li>
            ))}
          </ol>
          <figure className="home-solution-device bloom:col-span-2">
            <Image
              src="/images/bloom-v3/solution-phone.svg"
              alt="A phone mockup with Bloom’s name and abstract screen artwork."
              width={500}
              height={900}
              sizes="(max-width: 820px) 160px, 18vw"
            />
            <span className="home-phone-brand" aria-hidden="true"><strong>Bloom</strong><small>Focus. Progress. Balance.</small></span>
          </figure>
        </div>
      </section>

      <section className="home-pillars" id="pillars" aria-labelledby="pillars-title">
        <div className="home-pillars-inner">
          <div className="home-section-heading">
            <div>
              <p className="home-section-tag home-tag-blue">The pillars</p>
              <h2 id="pillars-title">Four dimensions of a balanced life.</h2>
            </div>
            <p>Build strength, focus, knowledge, and organization — all in one place.</p>
          </div>
          <PillarCarousel slides={pillars.map(({ id, name, detail, photo, icon: Icon }) => ({
            id,
            title: name,
            content: (
              <article className={`home-pillar-card home-pillar-${id}`} data-bloom-reveal="">
                <Image
                  className="home-pillar-photo"
                  src={`/images/bloom-v3/${photo}`}
                  alt=""
                  fill
                  sizes="(max-width: 680px) 86vw, (max-width: 960px) 46vw, (max-width: 1500px) 48vw, 680px"
                />
                <div className="home-pillar-overlay" aria-hidden="true" />
                <div className="home-pillar-content">
                  <Icon aria-hidden="true" />
                  <div>
                    <h3>{name}</h3>
                    <p>{detail}</p>
                  </div>
                  <TrackedLink
                    className="home-pillar-arrow"
                    href={`/faq#${id}`}
                    event="homepage_cta_clicked"
                    properties={{ destination: "faq", placement: `pillar_${id}` }}
                    aria-label={`Read the ${name} details in the FAQ`}
                  >
                    <ArrowRight aria-hidden="true" />
                  </TrackedLink>
                </div>
              </article>
            ),
          }))} />
        </div>
      </section>

      <section className="home-control" id="control-modes" aria-labelledby="control-title">
        <div className="home-control-inner">
          <div className="home-control-heading">
            <div>
              <p className="home-section-tag home-tag-lilac">The control</p>
              <h2 id="control-title">Earned screen time<br className="desktop-break" /> &amp; flexible blocking.</h2>
            </div>
            <p>Choose a way to create room for focus, then use it to fit your day.</p>
          </div>
          <div className="home-control-grid" data-bloom-reveal="">
            {controlModes.map(({ icon: Icon, title, detail }, index) => (
              <article className={`home-control-card home-control-card-${index + 1}`} key={title}>
                <Icon aria-hidden="true">
                  {index === 0 && (
                    <g className="home-control-coins" strokeWidth="1.5">
                      <ellipse cx="12" cy="17" rx="7" ry="3" />
                      <ellipse cx="12" cy="12" rx="7" ry="3" />
                      <ellipse cx="12" cy="7" rx="7" ry="3" />
                    </g>
                  )}
                  {index === 2 && <path className="home-control-check" d="m8 15 2.5 2.5L16 12" pathLength="1" />}
                </Icon>
                <div>
                  <h3>{title}</h3>
                  <p>{detail}</p>
                </div>
              </article>
            ))}
          </div>
          <p className="home-fine-print">App blocking varies by operating system, device, and permissions.</p>
        </div>
      </section>

      <section className="home-family" id="families" aria-labelledby="family-title">
        <div className="home-family-grid">
          <figure className="home-family-photo" data-bloom-reveal="">
            <Image
              src="/images/bloom-v3/family-backpack-hd.webp"
              alt="A backpack and books set out for a day of learning."
              fill
              sizes="(max-width: 960px) calc(100vw - 40px), 34vw"
            />
          </figure>
          <div className="home-family-copy">
            <p className="home-section-tag home-tag-lilac">For families</p>
            <h2 id="family-title">Grow together.</h2>
            <p>Bloom works on your own, with optional family features when you want them.</p>
          </div>
          <div className="home-family-features" data-bloom-reveal="">
            {familyFeatures.map(({ icon: Icon, title, detail }) => (
              <article key={title}>
                <Icon aria-hidden="true" />
                <div><h3>{title}</h3><p>{detail}</p></div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="home-devices" id="platforms" aria-label="Bloom across devices and launch pricing">
        <div className="home-device-grid">
          <div className="home-device-copy">
            <p className="home-section-tag home-tag-blue">Across your devices</p>
            <h2>One Bloom.<br />Across your devices.</h2>
            <p>Your activity and shared account balance stay in sync across supported devices. App selections and permissions stay device-specific where a platform requires it.</p>
          </div>
          <figure className="home-device-art" data-bloom-reveal="">
            <Image
              src="/images/bloom-v3/cross-device.svg"
              alt="Bloom shown on a laptop, tablet, and phone."
              width={1000}
              height={530}
              sizes="(max-width: 960px) 100vw, 42vw"
            />
            <HomeDeviceMotion />
          </figure>
          <div className="home-pricing">
            <p className="home-section-tag home-tag-lilac">Pricing</p>
            <h2>Pricing at launch.</h2>
            <p>Bloom will be a paid app. Join the waitlist for pricing, subscription details, and launch updates.</p>
            <TrackedLink
              className="home-launch-link"
              href="/waitlist#join"
              event="homepage_cta_clicked"
              properties={{ destination: "waitlist", placement: "pricing" }}
            >
              <Bell aria-hidden="true" /> Coming at launch <ArrowRight aria-hidden="true" />
            </TrackedLink>
          </div>
        </div>
      </section>

      <section className="home-privacy" aria-label="Bloom privacy commitments">
        <div className="home-privacy-inner" data-bloom-reveal="">
          <div className="home-privacy-title"><LockKeyhole aria-hidden="true" /><h2>Your data stays yours.</h2></div>
          <p><Check aria-hidden="true" /> Optional website analytics stay off until you consent.</p>
          <p><Check aria-hidden="true" /> Family members have separate accounts and wallets.</p>
          <p><Check aria-hidden="true" /> <TrackedLink href="/delete-account" event="homepage_cta_clicked" properties={{ destination: "account_deletion", placement: "privacy_strip" }}>Request account deletion securely.</TrackedLink></p>
        </div>
      </section>

      <section className="home-faq" id="questions" aria-labelledby="home-faq-title">
        <div className="home-faq-grid">
          <div className="home-faq-heading">
            <p className="home-section-tag home-tag-lilac">FAQ</p>
            <h2 id="home-faq-title">Common questions.</h2>
            <p>Quick answers to the things people usually ask about Bloom.</p>
            <TrackedLink className="home-text-link" href="/faq" event="homepage_cta_clicked" properties={{ destination: "faq", placement: "homepage_faq" }}>
              Read the full FAQ <ArrowRight aria-hidden="true" />
            </TrackedLink>
          </div>
          <FAQList items={homeFaqs} />
        </div>
      </section>

      <section className="home-cta" id="join" aria-labelledby="home-cta-title">
        <Image
          className="home-cta-photo"
          src="/images/bloom-v3/mountain-sunrise-hd.webp"
          alt=""
          aria-hidden="true"
          fill
          sizes="100vw"
        />
        <div className="home-cta-overlay" aria-hidden="true" />
        <div className="home-cta-inner">
          <div className="home-cta-copy">
            <h2 id="home-cta-title">Make time for<br />what matters.</h2>
            <p>Turn your time, effort, and habits into real progress with Bloom.</p>
          </div>
          <div className="home-cta-actions">
            <TrackedLink
              className="button button-white home-button"
              href="/download"
              event="homepage_cta_clicked"
              properties={{ destination: "download", placement: "closing_cta" }}
            >
              Get Bloom <ArrowRight aria-hidden="true" />
            </TrackedLink>
            <TrackedLink
              className="home-cta-link"
              href="/waitlist#join"
              event="homepage_cta_clicked"
              properties={{ destination: "waitlist", placement: "closing_cta" }}
            >
              <Bell aria-hidden="true" /> Get launch updates
            </TrackedLink>
          </div>
        </div>
      </section>
    </div>
  );
}
