"use client";
import dynamic from "next/dynamic";
import { Suspense } from "react";

// Chooses /explore/full (3D) or /explore/lite (2D journey) in the browser
// and redirects there, keeping the query string.
const ExploreGate = dynamic(() => import("@/features/explore/ExploreGate").then((m) => m.ExploreGate), { ssr: false });

export default function ExplorePage() {
  return (
    <Suspense>
      <ExploreGate />
    </Suspense>
  );
}
