export function HomeDeviceMotion() {
  return (
    <svg className="home-device-motion" viewBox="0 0 1000 530" aria-hidden="true" focusable="false">
      <defs>
        <mask id="bloom-device-entrance" maskContentUnits="objectBoundingBox">
          {/* Partition the existing illustration around the two foreground devices. */}
          <g transform="scale(.001 .00188679245)" fill="white">
            <path className="home-device-mask-laptop" fillRule="evenodd" d="M0 0H1000V530H0Z M103 220H397A20 20 0 0 1 417 240V449A20 20 0 0 1 397 469H103A20 20 0 0 1 83 449V240A20 20 0 0 1 103 220Z M775 219H859A23 23 0 0 1 882 242V463A23 23 0 0 1 859 486H775A23 23 0 0 1 752 463V242A23 23 0 0 1 775 219Z" />
            <rect className="home-device-mask-tablet" x="83" y="220" width="334" height="249" rx="20" />
            <rect className="home-device-mask-phone" x="752" y="219" width="130" height="267" rx="23" />
          </g>
        </mask>
      </defs>
      <g fill="#d5e9ff">
        <path className="home-device-sync-laptop" d="M247 46H753Q769 46 769 63V219H752V389H417V220H231V63Q231 46 247 46Z" />
        <rect className="home-device-sync-tablet" x="95" y="232" width="310" height="225" rx="11.25" />
        <path className="home-device-sync-phone" fillRule="evenodd" d="M767.5 229H866.5Q872 229 872 234.5V470.5Q872 476 866.5 476H767.5Q762 476 762 470.5V234.5Q762 229 767.5 229Z M798 233H836Q842 233 842 238.5T836 244H798Q792 244 792 238.5T798 233Z" />
      </g>
    </svg>
  );
}
