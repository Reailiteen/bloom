"use client";

import { FormEvent, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

import { WaitlistFields } from "@/components/waitlist-fields";
import { readWaitlistPreferences, type WaitlistPreferences } from "@/lib/waitlist-preferences";

function RequestLink() {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    const response = await fetch("/api/waitlist/manage-link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }).catch(() => null);
    const body = response ? await response.json().catch(() => ({})) : {};
    setMessage(response?.ok ? body.message : body.error ?? "The request could not be sent. Try again later."); setBusy(false);
  }
  return <form className="contact-form" onSubmit={submit}><p>Enter the address you used for Bloom launch updates. We’ll email a secure link if it has a confirmed request. The form doesn’t reveal whether an address is registered.</p><label htmlFor="manage-email">Email address</label><input id="manage-email" type="email" required maxLength={254} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)}/><button className="button button-dark" disabled={busy}>{busy ? "Sending…" : "Email me a secure link"}</button><p className="form-result" aria-live="polite">{message}</p></form>;
}

function ManageWithToken({ token }: { token: string }) {
  const [preferences, setPreferences] = useState<WaitlistPreferences | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    void fetch("/api/waitlist/manage/preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
      signal: request.signal,
    }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.error);
      setPreferences(body as WaitlistPreferences);
    }).catch((error: unknown) => {
      if (!request.signal.aborted) setStatus(error instanceof Error ? error.message : "This link is invalid or expired.");
    });
    return () => request.abort();
  }, [token]);

  async function perform(action: "update" | "unsubscribe" | "delete", fields?: FormData) {
    if (busy) return;
    const updated = fields ? readWaitlistPreferences(fields) : null;
    if (updated && updated.device_codes.length === 0) {
      setStatus("Choose at least one device for launch updates.");
      return;
    }
    setBusy(true);
    setStatus("");
    const response = await fetch("/api/waitlist/manage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, action, ...updated, confirm_delete: confirmDelete }),
    }).catch(() => null);
    const body = response ? await response.json().catch(() => ({})) : {};
    setStatus(response?.ok ? body.message : body.error ?? "Could not update these preferences.");
    if (response?.ok) setPreferences(null);
    setBusy(false);
  }

  if (!preferences) return <div className="notice-card" role="status">{status || "Checking this private link…"}</div>;

  return (
    <div className="manage-form">
      <form className="waitlist-form" onSubmit={event => {
        event.preventDefault();
        void perform("update", new FormData(event.currentTarget));
      }}>
        <WaitlistFields initial={preferences} />
        <div className="manage-actions">
          <button className="button button-dark" type="submit" disabled={busy}>Save preferences</button>
          <button className="text-link" type="button" onClick={() => perform("unsubscribe")} disabled={busy}>Stop all Bloom emails</button>
        </div>
      </form>
      <div className="delete-waitlist">
        <label className="consent-option">
          <input type="checkbox" checked={confirmDelete} onChange={event => setConfirmDelete(event.target.checked)} />
          <span>Delete my Bloom waitlist information.</span>
        </label>
        <button className="button button-danger" onClick={() => perform("delete")} disabled={!confirmDelete || busy}>Delete my waitlist details</button>
      </div>
      <p className="form-result" role="status">{status}</p>
    </div>
  );
}

export function WaitlistManagement() {
  const params = useSearchParams();
  const token = params.get("token");
  return <div className="manage-layout page-width"><section className="page-hero"><p className="eyebrow">Your list, your choice</p><h1>Manage Bloom<br/><em>updates.</em></h1><p className="page-lede">Change your devices and email preferences, stop all emails, or delete your launch-list details.</p></section><section className="manage-content">{token ? <ManageWithToken token={token}/> : <RequestLink/>}</section></div>;
}
