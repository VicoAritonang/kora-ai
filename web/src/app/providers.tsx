"use client";
import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from "@tanstack/react-query";
import { MotionConfig, motion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, API_URL, bootstrap } from "@/lib/api/client";
import { I18nProvider, useLocale, useT, type Locale } from "@/i18n";
import { Orb } from "@/features/orb/Orb";
import { BRAND } from "@/lib/market";
import { setDisplay } from "@/lib/format";

function Session({ children }: { children: ReactNode }) {
  const t = useT();
  const me = useQuery({ queryKey: ["me"], queryFn: bootstrap, staleTime: 60_000, retry: 2 });
  // The display currency and its fixed rate come from the API, so the cards
  // show the same dollars the narrator writes.
  const meta = useQuery({ queryKey: ["meta"], queryFn: api.meta, staleTime: 3_600_000 });
  setDisplay(meta.data?.display);
  if (me.isPending) {
    return (
      <div className="grid min-h-screen place-items-center bg-night">
        <motion.div className="flex flex-col items-center gap-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8 }}>
          <Orb mode="thinking" size={56} />
          <span className="font-display text-[19px] font-medium uppercase tracking-[.34em] text-white">{BRAND}</span>
        </motion.div>
      </div>
    );
  }
  if (me.isError) {
    return (
      <div className="grid min-h-screen place-items-center bg-night p-6 text-center text-white">
        <div className="flex max-w-md flex-col items-center">
          <Orb size={56} />
          <p className="mt-8 font-display text-3xl tracking-[-0.02em]">{t.server.unreachable}</p>
          <p className="mt-3 text-sm leading-relaxed text-white/55">{t.server.check(API_URL)}</p>
          <button onClick={() => me.refetch()} className="mt-8 h-11 rounded-full bg-paper px-6 text-sm font-medium text-ink transition hover:bg-white">
            {t.retry}
          </button>
        </div>
      </div>
    );
  }
  return (
    <>
      <SyncProfileLocale profileLocale={me.data.locale} />
      {children}
    </>
  );
}

/** Once per session, aligns the profile with the UI language (English by
 * default), so server-written text such as action messages matches it. */
function SyncProfileLocale({ profileLocale }: { profileLocale: string }) {
  const qc = useQueryClient();
  const { locale } = useLocale();
  const done = useRef(false);
  useEffect(() => {
    if (done.current || profileLocale === locale) return;
    done.current = true;
    api
      .patchMe({ locale })
      .then((u) => qc.setQueryData(["me"], u))
      .catch(() => {
        /* best effort */
      });
  }, [profileLocale, locale, qc]);
  return null;
}

/** Keeps the profile's locale in step with the UI language (best effort). */
function Language({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const onChange = useCallback(
    (locale: Locale) => {
      api
        .patchMe({ locale })
        .then((u) => qc.setQueryData(["me"], u))
        .catch(() => {
          /* the UI language does not depend on the profile */
        });
    },
    [qc],
  );
  return <I18nProvider onChange={onChange}>{children}</I18nProvider>;
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false } } }));
  return (
    <QueryClientProvider client={client}>
      <MotionConfig reducedMotion="user">
        <Language>
          <Session>{children}</Session>
        </Language>
      </MotionConfig>
    </QueryClientProvider>
  );
}
