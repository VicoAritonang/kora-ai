"use client";
// A journey with Rihla as a guided film (stage/Cinema.tsx): the plan, the
// flight, the hotels and the days on the city map, the packages played on
// the map, with Rihla's bar at the bottom instead of a chat.
import Link from "next/link";
import { useState } from "react";
import { useLocale } from "@/i18n";
import { ConversationProvider } from "@/features/workspace/ConversationContext";
import { Cinema } from "./stage/Cinema";

export function TripPage({ id }: { id: string }) {
  return (
    <ConversationProvider id={id}>
      <Page />
    </ConversationProvider>
  );
}

function Page() {
  const [missing, setMissing] = useState(false);
  if (missing) return <Missing />;
  return <Cinema onMissing={() => setMissing(true)} />;
}

function Missing() {
  const { locale } = useLocale();
  const id = locale === "id";
  return (
    <main className="grid min-h-[100svh] place-items-center bg-night px-6 text-center text-white">
      <div>
        <p className="font-display text-[clamp(1.8rem,3.4vw,2.8rem)] leading-tight">{id ? "Perjalanan ini tidak dapat dibuka." : "This journey cannot be opened."}</p>
        <p className="mx-auto mt-3 max-w-md text-[15px] text-white/60">{id ? "Mungkin milik akun lain, atau sesi Anda telah berakhir." : "It may belong to another account, or your session has ended."}</p>
        <Link href="/trips" className="mt-8 inline-block rounded-full bg-gold px-6 py-3 text-[15px] font-semibold text-night">
          {id ? "Lihat rencana saya" : "See my plans"}
        </Link>
      </div>
    </main>
  );
}
