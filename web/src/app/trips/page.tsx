"use client";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, type ConversationSummary } from "@/lib/api/client";
import { date, money } from "@/lib/format";
import { sceneFor } from "@/lib/journeys";
import { scenes } from "@/lib/market";
import { useT } from "@/i18n";
import { Arrow, Spinner } from "@/components/ui";
import { Backdrop } from "@/components/scene/Backdrop";
import { PageHero } from "@/components/scene/PageHero";
import { Orb } from "@/features/orb/Orb";
import { useOrb } from "@/features/orb/store";
import { useTimedNudge } from "@/features/orb/useNudge";

export default function TripsPage() {
  const t = useT();
  const router = useRouter();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["conversations"], queryFn: api.conversations });
  const items = (list.data?.items ?? []).slice(0, 24);
  const details = useQueries({ queries: items.map((c) => ({ queryKey: ["conversation", c.id], queryFn: () => api.conversation(c.id), staleTime: 30_000 })) });
  const create = useMutation({
    mutationFn: api.createConversation,
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: ["conversations"] });
      useOrb.getState().setOpen(true);
      router.push(`/c/${c.id}`);
    },
  });
  const del = useMutation({ mutationFn: (id: string) => api.deleteConversation(id), onSuccess: () => qc.invalidateQueries({ queryKey: ["conversations"] }) });
  useTimedNudge({ id: "trips:page", text: t.orb.nudges.trips }, 6000);

  return (
    <>
      <PageHero variant={scenes.trips} time="day" kicker={t.trips.kicker} title={t.trips.title} height="short">
        {!list.isPending && (
          <p className="mt-6 font-mono text-[11px] uppercase tracking-[.16em] text-white/50">{t.lux.tripCount(items.length)}</p>
        )}
      </PageHero>
      <section className="grain min-h-[50vh] bg-paper pb-36 pt-16">
        <div className="mx-auto max-w-[88rem] px-5 md:px-10">
          {list.isPending ? (
            <div className="py-16 text-center">
              <Spinner />
            </div>
          ) : (
            <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              <motion.button
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={() => create.mutate()}
                disabled={create.isPending}
                className="group flex min-h-[320px] flex-col items-start justify-between rounded-[18px] border border-dashed border-ink/20 p-7 text-left transition hover:border-ink/60 hover:bg-card"
              >
                <Orb size={52} mode={create.isPending ? "thinking" : "idle"} />
                <span>
                  <span className="block font-display text-[32px] leading-none tracking-[-0.025em]">{t.trips.new}</span>
                  <span className="mt-3 block max-w-xs text-[14px] leading-relaxed text-muted">{items.length === 0 ? t.trips.empty : t.lux.newTripBody}</span>
                  <span className="mt-5 inline-flex items-center gap-2 text-[13.5px] font-medium">
                    <span className="link-line">{t.lux.begin}</span> <Arrow />
                  </span>
                </span>
              </motion.button>
              <AnimatePresence>
                {items.map((c, i) => (
                  <TripCard key={c.id} c={c} i={i} detail={details[i]?.data} onDelete={() => window.confirm(t.trips.deleteConfirm) && del.mutate(c.id)} />
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

function TripCard({ c, i, detail, onDelete }: { c: ConversationSummary; i: number; detail?: Awaited<ReturnType<typeof api.conversation>>; onDelete: () => void }) {
  const t = useT();
  const s = detail?.trip_state;
  const meta = [s?.origin?.label, s?.nights ? `${s.nights} ${t.canvas.nights}` : null, s?.budget ? money(s.budget) : null].filter(Boolean) as string[];
  return (
    <motion.article layout initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ delay: Math.min(i, 8) * 0.05, duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="group relative">
      <Link href={`/c/${c.id}`} className="block">
        <div className="relative aspect-[16/10] overflow-hidden rounded-[18px] bg-night">
          <div className="absolute inset-0 transition duration-[1.4s] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-[1.05]">
            <Backdrop variant={sceneFor(s?.destination?.code)} time="dusk" grade="soft" compact />
          </div>
          <div className="absolute inset-0 bg-gradient-to-t from-night/75 via-transparent to-transparent" />
          <p className="absolute bottom-4 left-5 right-5 font-display text-[30px] leading-none tracking-[-0.025em] text-white">{s?.destination?.label ?? t.stage.newTrip}</p>
        </div>
        <div className="pt-5">
          <p className="font-mono text-[10.5px] uppercase tracking-[.14em] text-brass">
            {t.trips.updated} {date(c.last_message_at ?? c.created_at)}
          </p>
          <h3 className="mt-2 line-clamp-1 text-[16px] font-medium">{c.title ?? t.untitled}</h3>
          {meta.length > 0 && <p className="mt-1.5 text-[13.5px] text-muted">{meta.join(" · ")}</p>}
          <span className="mt-4 inline-flex items-center gap-2 text-[13.5px] font-medium">
            <span className="link-line">{t.trips.open}</span> <Arrow />
          </span>
        </div>
      </Link>
      <button onClick={onDelete} className="glass-dark absolute right-3 top-3 rounded-full border border-white/15 px-3 py-1 text-[11.5px] font-medium text-white opacity-0 transition hover:border-bad hover:bg-bad group-hover:opacity-100 focus:opacity-100">
        {t.trips.delete}
      </button>
    </motion.article>
  );
}
