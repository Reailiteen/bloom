import { ArrowUpRight } from "lucide-react";
import { PlatformMark } from "@/components/platform-mark";
import { TrackedLink } from "@/components/tracked-link";
import { platforms } from "@/lib/site";

export function PlatformList() {
  return (
    <ul className="platform-list" aria-label="Bloom release status by platform">
      {platforms.map((platform) => {
        const hasReleaseDetails = platform.releaseVersion || platform.minimumOperatingSystem ||
          platform.supportedArchitectures.length > 0 || platform.fileSizeBytes || platform.lastUpdated ||
          platform.integrityChecksumSha256 || platform.releaseNotesUrl;

        return (
          <li className="platform-item" key={platform.id}>
            <div className="platform-item-heading">
              <PlatformMark device={platform.id} />
              <h3>{platform.name}</h3>
            </div>
            <div className="platform-item-detail">
              <span className={`platform-status status-${platform.state}`}>{platform.label}</span>
              <p>{platform.detail}</p>
              {hasReleaseDetails && (
                <ul className="release-metadata">
                  {platform.releaseVersion && <li>Version {platform.releaseVersion}</li>}
                  {platform.minimumOperatingSystem && <li>Requires {platform.minimumOperatingSystem}</li>}
                  {platform.supportedArchitectures.length > 0 && <li>{platform.supportedArchitectures.join(", ")}</li>}
                  {platform.fileSizeBytes && <li>{(platform.fileSizeBytes / 1024 / 1024).toFixed(1)} MB</li>}
                  {platform.lastUpdated && <li>Updated {platform.lastUpdated}</li>}
                  {platform.integrityChecksumSha256 && <li className="checksum">SHA-256 {platform.integrityChecksumSha256}</li>}
                  {platform.releaseNotesUrl && <li><a href={platform.releaseNotesUrl}>Release notes</a></li>}
                </ul>
              )}
            </div>
            {platform.downloadUrl ? (
              <a className="text-link platform-action" href={platform.downloadUrl} target="_blank" rel="noreferrer">
                Download Bloom <ArrowUpRight aria-hidden="true" />
              </a>
            ) : (
              <TrackedLink className="text-link platform-action" href={`/waitlist?device=${platform.id}#join`} event="platform_selected" properties={{ platform: platform.id }} aria-label={`Notify me about ${platform.name}`}>
                Notify me <ArrowUpRight aria-hidden="true" />
              </TrackedLink>
            )}
          </li>
        );
      })}
    </ul>
  );
}
