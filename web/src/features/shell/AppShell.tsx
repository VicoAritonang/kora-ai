"use client";
// App frame: a top bar that floats over each page's Kiswa hero and turns to
// marble glass on scroll, a full-screen menu on phones, the footer, and —
// outside a conversation — Rihla's launcher. Inside /c/[id] the workspace
// mounts its own connected dock.
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api, bootstrap } from "@/lib/api/client";
import { useT } from "@/i18n";
import { Orb } from "@/features/orb/Orb";
import { OrbDock } from "@/features/orb/OrbDock";
import { LauncherChat } from "@/features/orb/LauncherChat";
import { useOrb } from "@/features/orb/store";
import { Arrow } from "@/components/ui";
import { LanguageSwitch } from "./LanguageSwitch";
import { BRAND, isSaudi } from "@/lib/market";

export function AppShell({ children }: { children: ReactNode }) {
  const t = useT();
  const path = usePathname();
  const inConversation = path.startsWith("/c/");
  // The 3D explorer is full screen and brings its own companion.
  const immersive = path.startsWith("/explore") || path.startsWith("/c/");
  const solid = path.startsWith("/account") || path.startsWith("/auth");
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-paper">
        {t.lux.skip}
      </a>
      <TopBar solid={solid} immersive={immersive} />
      <main id="main" className="min-h-screen">
        {children}
      </main>
      {!inConversation && !immersive && <Footer cta={path !== "/"} />}
      {!inConversation && !immersive && <OrbDock mode="idle" panel={<LauncherChat />} />}
    </>
  );
}

/** The Niyvaru wordmark: spaced Bodoni capitals. */
export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-display text-[19px] font-medium uppercase tracking-[.34em] [font-variation-settings:'opsz'_28] ${className}`}>{BRAND}</span>;
}

function useLinks() {
  const t = useT();
  return [
    ...(isSaudi ? [{ href: "/explore", label: t.nav.explore }, { href: "/guide", label: t.nav.guide }] : []),
    { href: "/journeys", label: t.nav.journeys },
    { href: "/tickets", label: t.nav.tickets },
    { href: "/trips", label: t.nav.trips },
  ];
}

function TopBar({ solid, immersive }: { solid: boolean; immersive: boolean }) {
  const t = useT();
  const path = usePathname();
  const me = useQuery({ queryKey: ["me"], queryFn: bootstrap, staleTime: 60_000 }).data;
  const meta = useQuery({ queryKey: ["meta"], queryFn: api.meta, staleTime: 3_600_000 });
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 48));
  useEffect(() => setMenu(false), [path]);
  useEffect(() => {
    if (!menu) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);
  const light = (solid || scrolled) && !immersive && !menu;
  const links = useLinks();
  const active = (href: string) => path === href || path.startsWith(`${href}/`) || (href === "/trips" && path.startsWith("/c/"));
  const accountLabel = me?.is_guest === false ? (me.display_name ?? me.email ?? t.nav.account) : t.nav.account;

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-[background-color,border-color,color] duration-500 ${light ? "glass border-b border-line text-ink" : immersive ? "border-b border-white/10 bg-night/70 text-white backdrop-blur-xl" : "border-b border-transparent text-white"}`}
      >
        <div className="mx-auto flex h-[68px] max-w-[88rem] items-center gap-6 px-5 md:px-10">
          <Link href="/" className="flex items-center gap-3" aria-label={BRAND}>
            <Wordmark />
          </Link>
          <nav className="ml-6 hidden items-center gap-7 lg:flex" aria-label="Primary">
            {links.map((l) => (
              <Link key={l.href} href={l.href} aria-current={active(l.href) ? "page" : undefined} className={`group relative py-2 text-[13.5px] font-medium transition ${active(l.href) ? "" : light ? "text-ink/70 hover:text-ink" : "text-white/75 hover:text-white"}`}>
                <span className="link-line pb-0.5">{l.label}</span>
                {active(l.href) && <motion.span layoutId="nav-mark" className={`absolute -bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rotate-45 ${light ? "bg-brass" : "bg-gold"}`} />}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-3 md:gap-5">
            {meta.data?.sandbox && (
              <span title={t.sandboxBanner} className={`eyebrow hidden !text-[10px] xl:inline ${light ? "text-brass" : "text-gold/90"}`}>
                {t.nav.sandbox}
              </span>
            )}
            <span className="hidden md:block">
              <LanguageSwitch light={light} />
            </span>
            <Link href="/account" className={`hidden max-w-[160px] truncate text-[13.5px] font-medium md:inline ${light ? "text-ink/70 hover:text-ink" : "text-white/75 hover:text-white"}`}>
              {accountLabel}
            </Link>
            <button
              onClick={() => (path.startsWith("/explore") ? document.getElementById("xplore-ask")?.focus() : useOrb.getState().setOpen(true))}
              className={`hidden h-10 items-center gap-2.5 rounded-full pl-1.5 pr-4 text-[13.5px] font-medium transition sm:inline-flex ${light ? "bg-ink text-paper hover:bg-brand-deep" : "border border-white/25 bg-white/[.06] text-white backdrop-blur hover:border-white/60"}`}
            >
              <Orb size={28} />
              {t.nav.ask}
            </button>
            <button onClick={() => setMenu((m) => !m)} className="relative z-[46] grid h-10 w-10 place-items-center rounded-full lg:hidden" aria-label={t.nav.menu} aria-expanded={menu} aria-controls="mobile-menu">
              <svg width="22" height="12" viewBox="0 0 22 12" aria-hidden>
                <motion.path d="M1 2h20" stroke="currentColor" strokeWidth="1.3" animate={menu ? { d: "M3 1l16 10" } : { d: "M1 2h20" }} />
                <motion.path d="M1 10h20" stroke="currentColor" strokeWidth="1.3" animate={menu ? { d: "M3 11L19 1" } : { d: "M1 10h20" }} />
              </svg>
            </button>
          </div>
        </div>
      </header>
      <AnimatePresence>
        {menu && (
          <motion.div
            id="mobile-menu"
            className="fixed inset-0 z-[39] flex flex-col bg-night px-6 pb-8 pt-24 text-white lg:hidden"
            initial={{ clipPath: "inset(0 0 100% 0)" }}
            animate={{ clipPath: "inset(0 0 0% 0)" }}
            exit={{ clipPath: "inset(0 0 100% 0)" }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          >
            <nav className="flex flex-col" aria-label="Mobile">
              {[...links, { href: "/account", label: accountLabel }].map((l, i) => (
                <motion.div key={l.href} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.05, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
                  <Link href={l.href} className="flex items-baseline justify-between border-b border-white/10 py-4 font-display text-[34px] leading-none">
                    {l.label}
                    <span className="font-mono text-[11px] text-white/35">{String(i + 1).padStart(2, "0")}</span>
                  </Link>
                </motion.div>
              ))}
            </nav>
            <div className="mt-auto space-y-5">
              <button onClick={() => { setMenu(false); useOrb.getState().setOpen(true); }} className="flex h-14 w-full items-center justify-center gap-3 rounded-full bg-paper text-[15px] font-medium text-ink">
                <Orb size={32} />
                {t.nav.ask}
              </button>
              <div className="flex items-center justify-between">
                <LanguageSwitch light={false} id="lang-mobile" />
                {me && <p className="font-mono text-[11px] text-white/45">{t.quota(me.quota.runs_remaining)}</p>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/** `cta`: the closing ask, left out where the page already ends with one (home). */
function Footer({ cta }: { cta: boolean }) {
  const t = useT();
  const links = useLinks();
  return (
    <footer className="relative overflow-hidden bg-night text-white/70">
      <div className={`mx-auto max-w-[88rem] px-5 md:px-10 ${cta ? "pt-24" : "pt-10"}`}>
        {cta && (
        <div className="flex flex-col justify-between gap-10 border-b border-white/10 pb-16 md:flex-row md:items-end">
          <div className="max-w-xl">
            <p className="eyebrow text-gold">{t.lux.footerCtaKicker}</p>
            <p className="mt-5 font-display text-[clamp(2.2rem,4.5vw,3.75rem)] leading-[1.02] tracking-[-0.03em] text-white">{t.lux.footerCta}</p>
          </div>
          <button onClick={() => useOrb.getState().setOpen(true)} className="group inline-flex h-14 items-center gap-3 self-start rounded-full bg-paper pl-2 pr-6 text-[15px] font-medium text-ink transition hover:bg-white md:self-auto">
            <Orb size={40} />
            {t.nav.ask}
            <Arrow />
          </button>
        </div>
        )}
        <div className="grid gap-10 py-14 sm:grid-cols-2 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <p className="max-w-sm text-sm leading-relaxed">{t.lux.footerTag}</p>
            <div className="mt-6">
              <LanguageSwitch light={false} id="lang-footer" />
            </div>
          </div>
          <FooterCol title={t.lux.footerDiscover} items={links.filter((l) => l.href !== "/trips")} />
          <FooterCol title={t.lux.footerYou} items={[{ href: "/trips", label: t.nav.trips }, { href: "/account", label: t.nav.account }]} />
        </div>
      </div>
      <div className="pointer-events-none select-none px-3 md:px-6" aria-hidden>
        <p className="text-center font-display text-[18.5vw] font-medium uppercase leading-[.78] tracking-[.06em] text-white/[.045] [font-variation-settings:'opsz'_96]">{BRAND}</p>
      </div>
      <div className="relative border-t border-white/10">
        <div className="mx-auto flex max-w-[88rem] flex-col gap-2 px-5 py-6 text-[11px] leading-relaxed text-white/40 md:flex-row md:justify-between md:px-10">
          <p className="max-w-3xl">{t.disclaimer}</p>
          <p className="shrink-0">
            © {new Date().getFullYear()} {BRAND} · {t.lux.osm}
          </p>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({ title, items }: { title: string; items: { href: string; label: string }[] }) {
  return (
    <div>
      <p className="eyebrow text-white/40">{title}</p>
      <ul className="mt-5 space-y-3">
        {items.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="link-line text-[15px] text-white/80 transition hover:text-white">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
