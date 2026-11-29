"use client";

import Link from "next/link";
import { track } from "@/lib/analytics";
import type { ComponentProps } from "react";

type Props = ComponentProps<typeof Link> & { event: string; properties?: Record<string, string | boolean> };
export function TrackedLink({ event, properties, onClick, ...props }: Props) {
  return <Link {...props} onClick={(clickEvent) => { onClick?.(clickEvent); track(event, properties); }} />;
}
