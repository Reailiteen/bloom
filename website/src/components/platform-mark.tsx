import Image from "next/image";
import { AppWindow } from "lucide-react";
import type { DeviceCode } from "@/lib/waitlist-preferences";

export function PlatformMark({ device }: { device: DeviceCode }) {
  if (device === "android") {
    return <Image src="/images/platforms/android.svg" alt="" width={34} height={24} className="platform-mark platform-mark-android" />;
  }
  return <span className="platform-mark" aria-hidden="true">{device === "windows" ? <AppWindow size={23} /> : device === "ios" ? "iOS" : "macOS"}</span>;
}
