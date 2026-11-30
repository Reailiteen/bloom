"use client";

import { useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, LoaderCircle, Mail, UserRound } from "lucide-react";
import { WaitlistFields } from "@/components/waitlist-fields";
import { readWaitlistPreferences, type DeviceCode } from "@/lib/waitlist-preferences";
import { track } from "@/lib/analytics";

type FormState = { kind: "idle" | "sending" | "success" | "error"; message?: string };

export function WaitlistForm({ initialDevice, variant = "standard" }: { initialDevice?: DeviceCode; variant?: "standard" | "launch-banner" | "features-footer" | "waitlist-hero" }) {
  const id = useId();
  const compact = variant !== "standard";
  const featuresFooter = variant === "features-footer";
  const waitlistHero = variant === "waitlist-hero";
  const showPreferences = waitlistHero || variant === "standard";
  const nameInput = <input id={`${id}-name`} name="name" autoComplete="name" maxLength={100} required placeholder="Your full name" />;
  const [state, setState] = useState<FormState>({ kind: "idle" });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state.kind === "sending") return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const preferences = readWaitlistPreferences(values);
    if (featuresFooter) {
      const name = form.querySelector<HTMLInputElement>('input[name="name"]');
      const email = form.querySelector<HTMLInputElement>('input[name="email"]');
      if (!name?.reportValidity() || !email?.reportValidity()) return;
      if (!values.has("adult")) {
        const adult = form.querySelector<HTMLInputElement>('input[name="adult"]');
        adult?.closest("details")?.setAttribute("open", "");
        setState({ kind: "error", message: "Confirm you’re at least 18 and using your own email address." });
        adult?.focus();
        return;
      }
    }
    if (preferences.device_codes.length === 0) {
      setState({ kind: "error", message: "Choose at least one device for launch updates." });
      const firstDevice = form.querySelector<HTMLInputElement>('input[name="device_codes"]');
      const deviceDisclosure = firstDevice?.closest("details.waitlist-device-disclosure, details.features-footer-required");
      if (deviceDisclosure instanceof HTMLDetailsElement) deviceDisclosure.open = true;
      firstDevice?.focus();
      return;
    }
    track("waitlist_submission_attempted");
    if (preferences.beta_interest) track("waitlist_beta_interest_selected");
    setState({ kind: "sending" });
    try {
      const response = await fetch("/api/waitlist", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...preferences, name: values.get("name"), email: values.get("email"), adult: values.has("adult"), website: values.get("website") }) });
      const body = await response.json() as { message?: string; error?: string };
      if (!response.ok) {
        track("waitlist_form_error", { reason: response.status === 429 ? "rate_limited" : response.status === 400 ? "validation" : "service" });
        setState({ kind: "error", message: body.error ?? "We couldn’t submit your request. Please try again in a moment." });
        return;
      }
      track("waitlist_submission_succeeded");
      setState({ kind: "success", message: body.message ?? "Thanks for joining the Bloom waitlist." });
      form.reset();
    } catch {
      track("waitlist_form_error", { reason: "network" });
      setState({ kind: "error", message: "The connection didn’t go through. Please try again." });
    }
  }

  if (state.kind === "success") return <div className={`form-result form-success${compact ? " downloads-success" : ""}`} role="status"><strong>Request received.</strong><p>{state.message}</p><button className="text-link" type="button" onClick={() => setState({ kind: "idle" })}>Add another signup</button></div>;

  return (
    <form className={`waitlist-form${compact ? " downloads-form" : ""}${featuresFooter ? " features-footer-form" : ""}${waitlistHero ? " waitlist-hero-form" : ""}`} onSubmit={submit} aria-busy={state.kind === "sending"} noValidate={featuresFooter}>
      {compact ? (
        <div className="downloads-email-row">
          <UserRound aria-hidden="true" />
          <label className="downloads-email-label" htmlFor={`${id}-name`}>Full name</label>
          {nameInput}
        </div>
      ) : <><label className="field-label" htmlFor={`${id}-name`}>Full name</label>{nameInput}</>}
      {compact ? (
        <div className="downloads-email-row">
          <Mail aria-hidden="true" />
          <label className="downloads-email-label" htmlFor={`${id}-email`}>Email address</label>
          <input id={`${id}-email`} name="email" type="email" autoComplete="email" maxLength={254} required placeholder="Your email address" />
          <button
            className={`button waitlist-submit${waitlistHero ? " button-white" : " button-dark"}`}
            type="submit"
            disabled={state.kind === "sending"}
            aria-label={state.kind === "sending" ? "Submitting launch notification request" : "Join the Bloom launch notification list"}
          >
            {state.kind === "sending" ? "Sending…" : waitlistHero ? "Join Waitlist" : "Notify me"}
            {state.kind === "sending" ? <LoaderCircle className="waitlist-submit-spinner" aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
          </button>
        </div>
      ) : (
        <>
          <label className="field-label" htmlFor={`${id}-email`}>Email address</label>
          <input id={`${id}-email`} name="email" type="email" autoComplete="email" maxLength={254} required placeholder="you@example.com" />
        </>
      )}
      {featuresFooter ? (
        <details className="features-footer-required">
          <summary>Required sign-up details <span>Age and devices</span><ChevronDown aria-hidden="true" /></summary>
          <label className="consent-option">
            <input type="checkbox" name="adult" required />
            <span>I’m at least 18 and using my own email address.</span>
          </label>
          <WaitlistFields initialDevice={initialDevice} compact deviceDisclosure={false} showNewsletter={false} showOptionalDetails={false} />
        </details>
      ) : (
        <>
          <label className="consent-option">
            <input type="checkbox" name="adult" required />
            <span>I’m at least 18 and using my own email address.</span>
          </label>
          <WaitlistFields initialDevice={initialDevice} compact={compact} deviceDisclosure={waitlistHero || variant === "launch-banner"} showNewsletter={showPreferences} showOptionalDetails={showPreferences} />
        </>
      )}
      <div className="honeypot" aria-hidden="true">
        <label htmlFor={`${id}-website`}>Leave this blank</label>
        <input id={`${id}-website`} name="website" type="text" tabIndex={-1} autoComplete="off" />
      </div>
      {!compact && <button className="button button-dark waitlist-submit" type="submit" disabled={state.kind === "sending"}>{state.kind === "sending" ? "Sending…" : "Join the waitlist"}</button>}
      <div className={`form-result ${state.kind === "error" ? "form-error" : ""}`} aria-live="polite">
        {state.kind === "error" ? state.message : ""}
      </div>
      <p className="consent-note">We’ll save your details for Bloom launch updates. <Link href="/privacy-policy">Privacy Policy (draft)</Link></p>
    </form>
  );
}
