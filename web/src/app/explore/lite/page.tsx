"use client";
import dynamic from "next/dynamic";
import { Suspense } from "react";
import { Veil } from "@/features/explore/ExploreGate";

// The 2D journey (reel, guided story, 2D map world). Never loads three.js.
const LiteExplore = dynamic(() => import("@/features/lite/LiteExplore").then((m) => m.LiteExplore), { ssr: false, loading: () => <Veil /> });

export default function ExploreLitePage() {
  return (
    <Suspense>
      <LiteExplore />
    </Suspense>
  );
}
