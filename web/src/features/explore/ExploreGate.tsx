"use client";
// /explore only chooses: /explore/full (the 3D map) or /explore/lite (the 2D
// journey). The first visit picks from the graphics chip, a saved choice
// wins, and links from a trip page always open the lite journey. The query
// string travels along. See mode.ts.
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Orb } from "@/features/orb/Orb";
import { exploreHref, modeFor } from "./mode";

export function Veil() {
  return (
    <div className="grid min-h-screen place-items-center bg-night">
      <Orb mode="thinking" size={64} />
    </div>
  );
}

export function ExploreGate() {
  const params = useSearchParams();
  const router = useRouter();
  useEffect(() => {
    const q = new URLSearchParams(params.toString());
    router.replace(exploreHref(modeFor(q), q));
  }, [params, router]);
  return <Veil />;
}
