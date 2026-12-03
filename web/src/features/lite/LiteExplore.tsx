"use client";
// /explore/lite: the 2D journey. It never loads three.js.
//   (default)          the journey reel: films and photographs, one moment at
//                      a time, from the bundled Niyvaru pack (lite/journey)
//   ?plan= / ?tour=    a day plan or a tour played as the guided story (story/)
//   ?v=world, ?place=, ?hotel=
//                      the earlier 2D map world, kept for comparison (world/)
//   ?sim= / ?walk= / ?near=
//                      opened from a trip page (read by the journey itself)
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { Veil } from "@/features/explore/ExploreGate";
import { exploreHref } from "@/features/explore/mode";

const StoryMode = dynamic(() => import("@/features/story/Story").then((m) => m.StoryMode), { ssr: false, loading: () => <Veil /> });
const World2D = dynamic(() => import("@/features/world/World2D").then((m) => m.World2D), { ssr: false, loading: () => <Veil /> });
const Journey = dynamic(() => import("./journey/Journey").then((m) => m.Journey), { ssr: false, loading: () => <Veil /> });

export function LiteExplore() {
  const params = useSearchParams();
  const router = useRouter();
  if (params.get("plan") || params.get("tour")) return <StoryMode onExit={() => router.replace(exploreHref("lite"))} />;
  if (params.get("v") === "world" || params.get("place") || params.get("hotel")) return <World2D />;
  return <Journey />;
}
