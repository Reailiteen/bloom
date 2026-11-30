"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { PlatformMark } from "@/components/platform-mark";
import { deviceOptions, interestOptions, type DeviceCode, type WaitlistPreferences } from "@/lib/waitlist-preferences";

export function WaitlistFields({ initial, initialDevice, compact = false, deviceDisclosure = false, showNewsletter = true, showOptionalDetails = true }: { initial?: WaitlistPreferences; initialDevice?: DeviceCode; compact?: boolean; deviceDisclosure?: boolean; showNewsletter?: boolean; showOptionalDetails?: boolean }) {
  const interestId = useId();
  const [devices, setDevices] = useState<DeviceCode[]>(initial?.device_codes ?? (initialDevice ? [initialDevice] : []));
  const [beta, setBeta] = useState(initial?.beta_interest ?? false);
  const usesIPhone = devices.includes("ios");

  function toggleDevice(device: DeviceCode, selected: boolean) {
    setDevices(previous => selected ? [...previous, device] : previous.filter(value => value !== device));
    if (device === "ios" && !selected) setBeta(false);
  }

  const moreFields = (
    <details className="waitlist-options" open={Boolean(initial?.primary_interest || initial?.beta_interest) || undefined}>
      <summary>Tell us more <span>Optional</span><ChevronDown aria-hidden="true" /></summary>
      {compact && (
        <fieldset className="waitlist-choice">
          <legend>Are you a parent or guardian? <span>Optional</span></legend>
          <div className="waitlist-parent-options">
            <label><input type="radio" name="is_parent" value="yes" defaultChecked={initial?.is_parent === true} />Yes</label>
            <label><input type="radio" name="is_parent" value="no" defaultChecked={initial?.is_parent === false} />No</label>
            <label><input type="radio" name="is_parent" value="undisclosed" defaultChecked={initial?.is_parent == null} />Prefer not to say</label>
          </div>
        </fieldset>
      )}
      <label className="field-label" htmlFor={interestId}>What would you like help with?</label>
      <select id={interestId} name="primary_interest" defaultValue={initial?.primary_interest ?? ""}>
        <option value="">Choose an interest</option>
        {interestOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
      </select>
      {usesIPhone && (
        <label className="consent-option">
          <input type="checkbox" name="beta_interest" checked={beta} onChange={event => setBeta(event.target.checked)} />
          <span>Consider me for the iPhone beta. <small>Places are limited and depend on TestFlight availability.</small></span>
        </label>
      )}
    </details>
  );

  const devicesFieldset = (
    <fieldset className="waitlist-choice">
      <legend>Which devices would you use Bloom on? <span>Select at least one.</span></legend>
      <div className="waitlist-device-grid">
        {deviceOptions.map(device => (
          <label className="waitlist-device" key={device.id}>
            <input type="checkbox" name="device_codes" value={device.id} checked={devices.includes(device.id)} onChange={event => toggleDevice(device.id, event.target.checked)} />
            <PlatformMark device={device.id} />
            <span>{device.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );

  return (
    <>
      {deviceDisclosure ? (
        <details className="waitlist-choice waitlist-device-disclosure">
          <summary>Choose devices <span>Required</span><ChevronDown aria-hidden="true" /></summary>
          {devicesFieldset}
        </details>
      ) : devicesFieldset}
      {!compact && (
        <fieldset className="waitlist-choice">
          <legend>Are you a parent or guardian? <span>Optional</span></legend>
          <div className="waitlist-parent-options">
            <label><input type="radio" name="is_parent" value="yes" defaultChecked={initial?.is_parent === true} />Yes</label>
            <label><input type="radio" name="is_parent" value="no" defaultChecked={initial?.is_parent === false} />No</label>
            <label><input type="radio" name="is_parent" value="undisclosed" defaultChecked={initial?.is_parent == null} />Prefer not to say</label>
          </div>
        </fieldset>
      )}
      {showNewsletter && (
        <label className="consent-option waitlist-newsletter">
          <input type="checkbox" name="marketing_consent" defaultChecked={initial?.marketing_consent} />
          <span>Email me the Bloom newsletter. <small>Optional. Device launch emails are separate.</small></span>
        </label>
      )}
      {showOptionalDetails && moreFields}
    </>
  );
}
