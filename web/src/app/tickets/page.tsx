"use client";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api/client";
import { cityLabel, sampleFlights, sampleStays, stayCities } from "@/lib/tickets";
import { scenes } from "@/lib/market";
import { money, rupiah } from "@/lib/format";
import { useReplayWorkspace } from "@/lib/workspace/replay";
import { useT } from "@/i18n";
import { Arrow, Badge, Kicker, Reveal, Tabs, buttonClass } from "@/components/ui";
import { PageHero } from "@/components/scene/PageHero";
import { useLaunchKora } from "@/features/orb/useLaunch";
import { useTimedNudge } from "@/features/orb/useNudge";
import { FlightTicket, StayTicket } from "@/features/tickets/Tickets";
import { FlightCardTicket, StayCardTicket } from "@/features/workspace/Stage";

type Tab = "flights" | "stays";

export default function TicketsPage() {
  const t = useT();
  const launch = useLaunchKora();
  const [tab, setTab] = useState<Tab>("flights");
  const [city, setCity] = useState<string>("all");
  useTimedNudge(
    {
      id: "tickets:page",
      text: t.orb.nudges.tickets,
      chips: [
        { label: t.orb.chips.checkTickets, onPick: () => launch(t.prompts.march) },
        { label: t.orb.chips.family, onPick: () => launch(t.prompts.family) },
      ],
    },
    5000,
  );
  const stays = sampleStays.filter((s) => city === "all" || s.city === city);

  return (
    <>
      <PageHero variant={scenes.tickets} time="dusk" kicker={t.tickets.kicker} title={t.tickets.title} body={t.tickets.body} height="short" />

      <section className="grain bg-paper pb-36 pt-16 md:pt-20">
        <div className="mx-auto max-w-[88rem] px-5 md:px-10">
          <FromLatestTrip />
          <Tabs<Tab> value={tab} onChange={setTab} tabs={[{ id: "flights", label: t.tickets.flights }, { id: "stays", label: t.tickets.stays }]} className="mb-10" />
          <AnimatePresence mode="wait">
            {tab === "flights" ? (
              <motion.div key="f" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
                <p className="mb-8 max-w-2xl text-[14px] leading-relaxed text-muted">{t.tickets.note}</p>
                <div className="grid gap-5 lg:grid-cols-2">
                  {sampleFlights.map((f, i) => (
                    <FlightTicket
                      key={f.code}
                      index={i}
                      code={f.code}
                      carrier={f.carrier}
                      from={f.from}
                      to={f.to}
                      depart={f.depart}
                      arrive={f.arrive}
                      nextDay={f.nextDay}
                      stops={f.via ? t.tickets.via(f.via) : t.tickets.direct}
                      duration={t.board.duration(f.minutes)}
                      baggage={t.canvas.baggage(f.baggageKg)}
                      price={rupiah(f.baseIdr)}
                      priceNote={t.tickets.baseFare}
                      badges={<Badge tone="est">{t.tickets.simulated}</Badge>}
                      action={{ label: t.tickets.ask, onClick: () => launch(t.tickets.askFlight(f.carrier)) }}
                    />
                  ))}
                </div>
              </motion.div>
            ) : (
              <motion.div key="s" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}>
                <div className="mb-8 flex flex-wrap gap-2">
                  {["all", ...stayCities].map((c) => (
                    <button
                      key={c}
                      onClick={() => setCity(c)}
                      aria-pressed={city === c}
                      className={`rounded-full border px-4 py-1.5 text-[13px] font-medium transition ${city === c ? "border-ink bg-ink text-paper" : "border-ink/15 text-ink hover:border-ink/50"}`}
                    >
                      {c === "all" ? t.tickets.all : cityLabel[c]}
                    </button>
                  ))}
                </div>
                <motion.div layout className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {stays.map((s, i) => (
                    <motion.div key={s.name} layout>
                      <StayTicket
                        index={i}
                        name={s.name}
                        area={`${cityLabel[s.city]} · ${s.area}`}
                        stars={s.stars}
                        rating={s.rating}
                        station={s.stationM > 0 ? t.tickets.station(s.stationM) : undefined}
                        price={money({ amount: s.currency === "SAR" ? s.nightly * 100 : s.nightly, currency: s.currency })}
                        priceNote={t.tickets.perNight}
                        badges={<Badge tone="est">{t.tickets.simulated}</Badge>}
                        action={{ label: t.tickets.ask, onClick: () => launch(t.tickets.askStay(s.name, cityLabel[s.city]!, s.area)) }}
                      />
                    </motion.div>
                  ))}
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>
    </>
  );
}

/** Real cards (sandbox or live) from the traveller's most recent run. */
function FromLatestTrip() {
  const t = useT();
  const list = useQuery({ queryKey: ["conversations"], queryFn: api.conversations });
  const first = list.data?.items[0];
  const conv = useQuery({ queryKey: ["conversation", first?.id], queryFn: () => api.conversation(first!.id), enabled: !!first });
  const ws = useReplayWorkspace(conv.data?.last_run_id);
  const flights = ws?.flights.items ?? [];
  const stays = ws?.stays.items ?? [];
  if (!first || (flights.length === 0 && stays.length === 0)) return null;
  return (
    <Reveal className="mb-20">
      <div className="relative rounded-[22px] border border-line bg-paper-deep/60 p-6 md:p-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-6">
          <div>
            <Kicker>{t.tickets.fromYourTrip}</Kicker>
            <h2 className="font-display text-[34px] leading-tight tracking-[-0.025em]">{conv.data?.title ?? first.title ?? t.untitled}</h2>
            <p className="mt-2 text-[14px] text-muted">{t.tickets.fromYourTripBody}</p>
          </div>
          <Link href={`/c/${first.id}`} className={buttonClass("primary")}>
            {t.tickets.openTrip} <Arrow />
          </Link>
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          {flights.slice(0, 4).map((c, i) => (
            <FlightCardTicket key={c.id} c={c} index={i} />
          ))}
          {stays.slice(0, 2).map((c, i) => (
            <StayCardTicket key={c.id} c={c} index={i} />
          ))}
        </div>
      </div>
    </Reveal>
  );
}
