"use client";
import dynamic from "next/dynamic";
import { Suspense } from "react";
import { Veil } from "@/features/explore/ExploreGate";

// The 3D map of Makkah and Madinah (three.js, WebGPU/WebGL2). Its drawing
// quality (full / lite) is chosen inside it.
const Explorer = dynamic(() => import("@/features/explore/Explorer").then((m) => m.Explorer), { ssr: false, loading: () => <Veil /> });

export default function ExploreFullPage() {
  return (
    <Suspense>
      <Explorer />
    </Suspense>
  );
}
