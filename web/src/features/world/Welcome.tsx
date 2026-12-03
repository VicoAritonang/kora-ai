"use client";
// The welcome, as the opening of an illuminated folio.
// 1. The gate: the Kaaba at night (real footage), girih corners drawing in,
//    the greeting rising out of its masks with a slow gold light passing.
// 2. The prelude: each panorama opens like blinds, an outlined numeral
//    overflows the left edge, one line rises.
// 3. The doors: two mihrab arches on a marble floor (their reflections
//    beneath), the city names overlapping the arches and running off the
//    page; the arch you choose opens into the city (the iris).
// A returning traveller starts at the doors.
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { useLocale, useT } from "@/i18n";
import { FOOTAGE, panoSrc, stillSrc, type PanoId } from "@/features/story/media";
import { Arch, ArchLine, Corner, Marquee, Rise, Star } from "./ornament";
import { useWorld, type WorldCity } from "./store";

const SEEN = "niyvaru.world.welcomed";

const LINES: { pano: PanoId; en: string; id: string }[] = [
  { pano: "pano-makkah-above", en: "The valley of Makkah.", id: "Lembah Makkah." },
  { pano: "pano-haram-maghrib", en: "Maghrib at the Haram.", id: "Magrib di Masjidil Haram." },
  { pano: "pano-nabawi-evening", en: "Dusk in Madinah.", id: "Senja di Madinah." },
];

const NAMES = ["Masjidil Haram", "المسجد الحرام", "Ka'bah", "Safa · Marwah", "Jabal Nur", "غار حراء", "Arafah", "Masjid Nabawi", "المسجد النبوي", "Kubah Hijau", "Raudhah", "Quba", "مسجد قباء", "Uhud", "Jannatul Baqi"];

export function Welcome({ onGuided }: { onGuided: () => void }) {
  const [step, setStep] = useState<"gate" | 0 | 1 | 2 | "doors">("gate");
  useEffect(() => {
    try {
      if (localStorage.getItem(SEEN)) setStep("doors");
    } catch {
      /* first visit as far as we know */
    }
  }, []);
  useEffect(() => {
    if (typeof step !== "number") return;
    const id = window.setTimeout(() => setStep(step < 2 ? ((step + 1) as 1 | 2) : "doors"), 4200);
    return () => window.clearTimeout(id);
  }, [step]);
  const enter = (sound: boolean) => {
    useWorld.getState().set({ sound });
    setStep(0);
    try {
      localStorage.setItem(SEEN, "1");
    } catch {
      /* fine */
    }
  };
  return (
    <div className="fixed inset-0 z-40 overflow-hidden bg-night text-white">
      <AnimatePresence mode="sync">
        {step === "gate" && <Gate key="gate" onEnter={enter} />}
        {typeof step === "number" && <Prelude key={`p${step}`} i={step} onSkip={() => setStep("doors")} />}
        {step === "doors" && <Doors key="doors" onGuided={onGuided} />}
      </AnimatePresence>
    </div>
  );
}

// ------------------------------------------------------------- the gate --

function Gate({ onEnter }: { onEnter: (sound: boolean) => void }) {
  const t = useT();
  const w = t.world;
  const f = FOOTAGE["kaaba-night"];
  const [a, b] = splitLast(w.welcome);
  return (
    <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.04, transition: { duration: 1.2 } }}>
      <motion.video className="absolute inset-0 h-full w-full object-cover" autoPlay muted loop playsInline poster={f.poster} preload="metadata" initial={{ scale: 1.15 }} animate={{ scale: 1 }} transition={{ duration: 9, ease: "easeOut" }}>
        {f.webm && <source src={f.webm} type="video/webm" />}
      </motion.video>
      <div className="absolute inset-0 bg-[radial-gradient(110%_80%_at_50%_46%,rgba(15,14,11,.25),rgba(15,14,11,.94)_78%)]" />
      <div className="absolute inset-0 opacity-[.07]">
        <svg className="h-full w-full" aria-hidden>
          <rect width="100%" height="100%" fill="url(#w-girih)" />
        </svg>
      </div>
      <Corner className="left-5 top-[88px]" delay={0.3} />
      <Corner className="right-5 top-[88px]" flip="scaleX(-1)" delay={0.45} />
      <Corner className="bottom-14 left-5" flip="scaleY(-1)" delay={0.6} />
      <Corner className="bottom-14 right-5" flip="scale(-1,-1)" delay={0.75} />
      <div className="relative grid h-full place-items-center px-6 text-center">
        <div className="max-w-3xl">
          <Star size={58} className="mx-auto text-gold" spin delay={0.2} />
          <motion.p className="font-arabic mt-7 text-[32px] text-gold" dir="rtl" initial={{ opacity: 0, letterSpacing: "0.4em" }} animate={{ opacity: 1, letterSpacing: "0em" }} transition={{ delay: 0.7, duration: 1.6, ease: [0.22, 1, 0.36, 1] }}>
            السلام عليكم
          </motion.p>
          <h1 className="mt-3 font-display text-[clamp(2.8rem,8vw,6.4rem)] leading-[0.95] tracking-[-0.04em]">
            <Rise text={a} delay={1} />
            <br />
            <span className="w-sheen italic">
              <Rise text={b} delay={1.35} />
            </span>
          </h1>
          <motion.div className="mx-auto mt-7 h-px w-40 origin-center bg-gradient-to-r from-transparent via-gold to-transparent" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 1.8, duration: 1.2 }} />
          <motion.p className="mx-auto mt-6 max-w-lg text-[16px] leading-relaxed text-white/70" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2, duration: 1 }}>
            {w.welcomeBody}
          </motion.p>
          <motion.div className="mt-10 flex flex-wrap justify-center gap-3" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 2.4, duration: 0.9 }}>
            <button autoFocus data-cursor={w.enter} onClick={() => onEnter(true)} className="group relative overflow-hidden rounded-full bg-paper px-8 py-4 text-[15px] font-medium text-ink shadow-[0_24px_60px_-20px_rgba(207,178,127,.9)]">
              <span className="absolute inset-0 -translate-x-full bg-gold transition-transform duration-500 ease-out group-hover:translate-x-0" />
              <span className="relative">♪ {w.enter}</span>
            </button>
            <button onClick={() => onEnter(false)} className="rounded-full border border-white/25 px-7 py-4 text-[15px] font-medium text-white/85 transition hover:border-gold hover:text-gold">
              {w.enterQuiet}
            </button>
          </motion.div>
        </div>
      </div>
      <Marquee items={NAMES} className="absolute inset-x-0 bottom-4 font-display text-[15px] italic text-white/35" speed={70} />
      <a href={f.page} target="_blank" rel="noopener noreferrer" className="absolute bottom-12 right-6 text-[10.5px] text-white/35 hover:text-white">
        {t.story.footage}: {f.author} · {f.license} ↗
      </a>
    </motion.div>
  );
}

/** "Welcome, guest of Allah." → ["Welcome,", "guest of Allah."] */
function splitLast(s: string): [string, string] {
  const i = s.indexOf(",");
  return i > 0 ? [s.slice(0, i + 1), s.slice(i + 1).trim()] : [s, ""];
}

// ---------------------------------------------------------- the prelude --

function Prelude({ i, onSkip }: { i: number; onSkip: () => void }) {
  const t = useT();
  const { locale } = useLocale();
  const line = LINES[i]!;
  const N = 7;
  return (
    <motion.div className="absolute inset-0" initial={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 1 }}>
      {/* The panorama opens like blinds, then drifts. */}
      <div className="absolute inset-y-0 -left-[2vw] -right-[8vw] overflow-hidden" style={{ animation: "w-float 9s ease-out both" }}>
        {Array.from({ length: N }, (_, k) => (
          <div
            key={k}
            className="absolute top-0 h-full overflow-hidden"
            style={{ left: `${(k * 100) / N}%`, width: `${100 / N + 0.2}%`, transformOrigin: k % 2 ? "top" : "bottom", animation: `w-blind 1.1s cubic-bezier(.76,0,.24,1) ${0.08 * k}s both` }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={panoSrc(line.pano)} alt="" className="absolute top-0 h-full w-auto max-w-none" style={{ left: `${-k * 100}%` }} />
          </div>
        ))}
      </div>
      <div className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.9),rgba(15,14,11,.05)_55%,rgba(15,14,11,.55))]" />
      {/* The chapter numeral, outlined, running off the left edge. */}
      <motion.p className="w-outline pointer-events-none absolute -left-[3vw] bottom-[4vh] font-display text-[46vh] leading-none [--w-stroke:rgba(255,255,255,.35)]" initial={{ x: -60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ duration: 1.6, ease: [0.22, 1, 0.36, 1] }}>
        0{i + 1}
      </motion.p>
      <div className="absolute inset-x-0 bottom-[15vh] px-6 md:pl-[30vw] md:pr-[8vw]">
        <p className="font-display text-[clamp(2.6rem,6vw,5.6rem)] leading-[1] tracking-[-0.035em]">
          <Rise text={locale === "id" ? line.id : line.en} delay={0.7} stagger={0.06} />
        </p>
      </div>
      <div className="absolute bottom-6 left-1/2 flex -translate-x-1/2 items-center gap-2">
        {LINES.map((_, k) => (
          <span key={k} className="relative h-[3px] w-10 overflow-hidden rounded-full bg-white/20">
            {k <= i && <span className="absolute inset-0 origin-left bg-gold" style={{ animation: k === i ? "world-train 4.2s linear both" : undefined }} />}
          </span>
        ))}
      </div>
      <button onClick={onSkip} className="absolute bottom-4 right-5 rounded-full border border-white/20 px-4 py-2 text-xs text-white/70 hover:text-white">
        {t.world.skip} →
      </button>
    </motion.div>
  );
}

// ------------------------------------------------------------ the doors --

function Doors({ onGuided }: { onGuided: () => void }) {
  const t = useT();
  const w = t.world;
  const [hover, setHover] = useState<WorldCity | null>(null);
  const [going, setGoing] = useState<WorldCity | null>(null);
  const go = (c: WorldCity, e: React.MouseEvent) => {
    setGoing(c);
    const x = `${((e.clientX / window.innerWidth) * 100).toFixed(1)}%`;
    const y = `${((e.clientY / window.innerHeight) * 100).toFixed(1)}%`;
    window.setTimeout(() => useWorld.getState().set({ city: c, phase: "atlas", time: c === "MAK" ? "dusk" : "dawn", iris: [x, y] }), 650);
  };
  const doors: { c: WorldCity; img: string; ar: string; name: string; line: string; cta: string }[] = [
    { c: "MAK", img: stillSrc("kaaba-night"), ar: "مكة المكرمة", name: "Makkah", line: w.makkahLine, cta: w.enterMakkah },
    { c: "MED", img: stillSrc("med-dusk"), ar: "المدينة المنورة", name: "Madinah", line: w.madinahLine, cta: w.enterMadinah },
  ];
  return (
    <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }}>
      {/* Marble floor and night: a pattern, a horizon, light behind the arch you look at. */}
      <div className="absolute inset-0 bg-[radial-gradient(70%_55%_at_50%_42%,#2a241b,#0f0e0b_70%)]" />
      <div className="absolute inset-0 opacity-[.09]">
        <svg className="h-full w-full" aria-hidden>
          <rect width="100%" height="100%" fill="url(#w-girih)" />
        </svg>
      </div>
      <div className="absolute inset-x-0 top-[71%] h-px bg-gradient-to-r from-transparent via-gold/40 to-transparent" />
      <div className="absolute inset-x-0 top-[71%] bottom-0 bg-[linear-gradient(180deg,rgba(207,178,127,.06),transparent_60%)]" />

      <motion.p className="absolute inset-x-0 top-[92px] text-center font-mono text-[10.5px] uppercase tracking-[.26em] text-gold md:top-[100px]" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
        {w.chooseDoor}
      </motion.p>

      <div className="absolute inset-x-0 top-[71%] flex -translate-y-full items-end justify-center gap-[9vw]">
        {doors.map((d, i) => {
          const lit = hover === d.c || going === d.c;
          const dim = (hover && hover !== d.c) || (going && going !== d.c);
          return (
            <motion.button
              key={d.c}
              data-cursor={d.cta}
              onClick={(e) => go(d.c, e)}
              onPointerEnter={() => setHover(d.c)}
              onPointerLeave={() => setHover(null)}
              className="group relative aspect-[100/140] w-[38vw] md:w-[min(30vw,40vh,320px)]"
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: dim ? 0.4 : 1, y: lit ? -12 : 0, scale: going === d.c ? 1.06 : 1 }}
              transition={{ duration: 0.8, delay: going ? 0 : 0.2 + i * 0.15, ease: [0.22, 1, 0.36, 1] }}
            >
              {/* Light behind the arch. */}
              <span className={`absolute -inset-[35%] rounded-full bg-[radial-gradient(closest-side,rgba(207,178,127,.38),transparent)] transition-opacity duration-700 ${lit ? "opacity-100" : "opacity-30"}`} />
              {/* Its reflection on the marble, upside down and fading. */}
              <span className="pointer-events-none absolute left-0 top-full mt-1 block aspect-[100/140] w-full opacity-30 [mask-image:linear-gradient(180deg,#000,transparent_42%)]">
                <span className="absolute inset-0 -scale-y-100">
                  <Arch className="absolute inset-0">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={d.img} alt="" className="h-full w-full object-cover" />
                  </Arch>
                </span>
              </span>
              <Arch className="absolute inset-0 shadow-[0_40px_80px_-30px_rgba(0,0,0,.9)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={d.img} alt="" className="h-full w-full object-cover transition-transform duration-[2.5s] ease-out group-hover:scale-110" />
                <span className="absolute inset-0 bg-[linear-gradient(0deg,rgba(15,14,11,.6),transparent_50%)]" />
              </Arch>
              <span className="absolute inset-0 text-gold">
                <ArchLine width={0.55} draw delay={0.4 + i * 0.2} />
              </span>
              <span className="absolute -inset-[12px] text-gold/45">
                <ArchLine width={0.35} draw delay={0.8 + i * 0.2} />
              </span>
              {/* The Arabic name along the arch's side. */}
              <span className={`font-arabic absolute top-[34%] hidden whitespace-nowrap md:block text-[clamp(18px,2.2vw,28px)] text-gold [writing-mode:vertical-rl] ${i === 0 ? "-left-10 md:-left-14" : "-right-10 md:-right-14"}`} dir="rtl">
                {d.ar}
              </span>
              {/* The name overlaps the arch and runs out of it. */}
              <span
                className={`pointer-events-none absolute bottom-[7%] left-1/2 z-10 -translate-x-1/2 whitespace-nowrap font-display text-[12vw] leading-none tracking-[-0.045em] text-white [text-shadow:0_10px_50px_rgba(0,0,0,.8)] md:translate-x-0 md:text-[clamp(2.8rem,7.4vw,8rem)] ${i === 0 ? "md:left-auto md:right-[52%]" : "md:left-[52%]"}`}
              >
                <Rise text={d.name} delay={0.6 + i * 0.2} />
              </span>
            </motion.button>
          );
        })}
      </div>

      {/* What each door holds. */}
      <div className="absolute inset-x-0 top-[75%] flex justify-center gap-[7vw] px-4">
        {doors.map((d, i) => (
          <motion.div key={d.c} className={`w-[40vw] max-w-[340px] md:w-[26vw] ${i === 0 ? "text-right" : "text-left"}`} initial={{ opacity: 0 }} animate={{ opacity: going && going !== d.c ? 0 : 1 }} transition={{ delay: 1 + i * 0.15 }}>
            <p className="hidden text-[13.5px] leading-relaxed text-white/60 md:block">{d.line}</p>
            <button onClick={(e) => go(d.c, e)} className="mt-3 inline-flex items-center gap-2 border-b border-gold/60 pb-1 text-[13px] font-medium text-white transition hover:text-gold">
              {d.cta} →
            </button>
          </motion.div>
        ))}
      </div>

      <Marquee items={NAMES} className="absolute inset-x-0 bottom-14 font-display text-[clamp(1.4rem,2.6vw,2.2rem)] italic text-white/[.13]" speed={90} />
      <button onClick={onGuided} className="absolute bottom-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-4 py-2 text-[12.5px] text-white/60 underline-offset-4 hover:text-white hover:underline">
        {w.guided}
      </button>
    </motion.div>
  );
}
