"use client";
import dynamic from "next/dynamic";
import { Suspense } from "react";

// WebGL only runs in the browser.
const Explorer = dynamic(() => import("@/features/explore/Explorer").then((m) => m.Explorer), { ssr: false });

export default function ExplorePage() {
  return (
    <Suspense>
      <Explorer />
    </Suspense>
  );
}
