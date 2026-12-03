"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { api, ApiError, bootstrap, type Me } from "@/lib/api/client";
import { useLocale, useT, type Locale } from "@/i18n";
import { Arrow, Badge, Button, Kicker, Switch } from "@/components/ui";
import { Orb } from "@/features/orb/Orb";

const field = "h-11 w-full border-0 border-b border-ink/20 bg-transparent px-0 text-[15px] outline-none transition placeholder:text-muted/60 focus:border-ink focus-visible:outline-none";

export function AccountView() {
  const t = useT();
  const qc = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: bootstrap });
  const meta = useQuery({ queryKey: ["meta"], queryFn: api.meta, staleTime: 3_600_000 });
  if (!me.data) return null;
  const u = me.data;
  return (
    <div className="grain min-h-screen bg-paper">
      <div className="mx-auto w-full max-w-[72rem] px-5 pb-32 pt-36 md:px-10">
        <Kicker>{t.account}</Kicker>
        <h1 className="font-display text-[clamp(2.8rem,6vw,5rem)] leading-[1] tracking-[-0.035em]">{u.is_guest ? t.lux.accountGuestTitle : t.lux.accountTitle(u.display_name ?? u.email ?? "")}</h1>
        <p className="mt-5 max-w-xl text-[16px] leading-relaxed text-muted">{u.is_guest ? t.loginBody : t.lux.accountBody}</p>

        <div className="mt-16 grid gap-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:gap-24">
          <div className="space-y-12">
            {u.is_guest ? <Login /> : <Signed me={u} onLogout={() => qc.invalidateQueries()} />}
            <Section title={t.accountExtra.data}>
              <p className="mb-5 text-[14px] leading-relaxed text-muted">{t.lux.dataBody}</p>
              <div className="flex flex-wrap gap-2">
                <a className="inline-flex h-11 items-center rounded-full border border-ink/15 px-5 text-[14px] font-medium transition hover:border-ink" href={api.exportUrl()} target="_blank" rel="noopener">
                  {t.exportData}
                </a>
                <DeleteAccount />
              </div>
            </Section>
          </div>
          <Profile me={u} origins={meta.data?.origins.map((o) => ({ code: o.code, label: o.label })) ?? []} />
        </div>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="border-b border-line pb-4 font-display text-[26px] tracking-[-0.02em]">{title}</h2>
      <div className="pt-6">{children}</div>
    </section>
  );
}

function Login() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const m = useMutation({
    mutationFn: () => api.magicLink(email),
    onSuccess: () => setSent(true),
    onError: (e) => setErr(e instanceof ApiError ? e.message : t.errors.generic!),
  });
  return (
    <Section title={t.loginTitle}>
      {sent ? (
        <p className="flex items-start gap-3 border-l border-live pl-4 text-[14.5px] leading-relaxed text-live">{t.emailSent}</p>
      ) : (
        <form
          className="space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            m.mutate();
          }}
        >
          <label className="block">
            <span className="eyebrow text-muted">Email</span>
            <input id="email" type="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t.accountExtra.emailPlaceholder} className={field} autoComplete="email" />
          </label>
          <Button type="submit" disabled={m.isPending} size="lg">
            {t.login} <Arrow />
          </Button>
        </form>
      )}
      {err && <p className="mt-4 text-[14px] text-bad">{err}</p>}
    </Section>
  );
}

function Signed({ me, onLogout }: { me: Me; onLogout: () => void }) {
  const t = useT();
  const m = useMutation({ mutationFn: api.logout, onSuccess: onLogout });
  return (
    <Section title={t.lux.signedIn}>
      <div className="flex items-center gap-4">
        <Orb size={44} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium">{me.email}</p>
          <Badge tone="ok" className="mt-2">
            {t.quota(me.quota.runs_remaining)}
          </Badge>
        </div>
        <Button variant="outline" onClick={() => m.mutate()}>
          {t.logout}
        </Button>
      </div>
    </Section>
  );
}

function Profile({ me, origins }: { me: Me; origins: { code: string; label: string }[] }) {
  const t = useT();
  const qc = useQueryClient();
  const [name, setName] = useState(me.display_name ?? "");
  const [city, setCity] = useState(me.home_city_code ?? "");
  const ui = useLocale();
  const [locale, setLocale] = useState<Locale>(ui.locale);
  const [memory, setMemory] = useState(me.memory_enabled);
  const [ok, setOk] = useState(false);
  const m = useMutation({
    mutationFn: () => api.patchMe({ display_name: name || undefined, home_city_code: city || undefined, locale, memory_enabled: memory }),
    onSuccess: (u) => {
      qc.setQueryData(["me"], u);
      if (locale !== ui.locale) ui.setLocale(locale);
      setOk(true);
    },
  });
  const memoryLocked = !me.memory_available || me.is_guest;
  return (
    <Section title={t.profile}>
      <div className="space-y-7">
        <label className="block">
          <span className="eyebrow text-muted">{t.accountExtra.name}</span>
          <input className={field} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} autoComplete="name" />
        </label>
        <div className="grid gap-7 sm:grid-cols-2">
          <label className="block">
            <span className="eyebrow text-muted">{t.homeCity}</span>
            <select className={`${field} cursor-pointer`} value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">—</option>
              {origins.map((o) => (
                <option key={o.code} value={o.code}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="eyebrow text-muted">{t.language}</span>
            <select className={`${field} cursor-pointer`} value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
              <option value="en">English</option>
              <option value="id">Bahasa Indonesia</option>
            </select>
          </label>
        </div>
        <div className="flex items-start justify-between gap-6 border-y border-line py-5">
          <div>
            <p className="text-[14.5px]">{t.memory}</p>
            {!me.memory_available && <p className="mt-1 text-[12.5px] text-muted">{t.memoryUnavailable}</p>}
          </div>
          <span className={memoryLocked ? "pointer-events-none opacity-40" : ""}>
            <Switch checked={memory} onChange={setMemory} label={<span className="sr-only">{t.memory}</span>} light />
          </span>
        </div>
        <div className="flex items-center gap-4">
          <Button onClick={() => m.mutate()} disabled={m.isPending} size="lg">
            {t.save}
          </Button>
          {ok && <span className="font-mono text-[11px] uppercase tracking-[.14em] text-live">{t.saved}</span>}
        </div>
      </div>
    </Section>
  );
}

function DeleteAccount() {
  const t = useT();
  const qc = useQueryClient();
  const m = useMutation({ mutationFn: api.deleteMe, onSuccess: () => qc.invalidateQueries() });
  return (
    <Button
      variant="danger"
      onClick={() => {
        if (window.confirm(t.deleteConfirm)) m.mutate();
      }}
    >
      {t.deleteAccount}
    </Button>
  );
}
