"use client";
import { useLocale, useT, type Locale } from "@/i18n";

const options: Locale[] = ["en", "id"];

/** EN · ID as quiet text; `light` is the marble navbar, otherwise it sits on Kiswa. */
export function LanguageSwitch({ light, id = "lang" }: { light: boolean; id?: string }) {
  const t = useT();
  const { locale, setLocale } = useLocale();
  return (
    <div role="radiogroup" id={id} aria-label={t.lang.label} className="flex items-center gap-1 font-mono text-[11px] font-medium tracking-[.14em]">
      {options.map((l, i) => {
        const on = locale === l;
        return (
          <span key={l} className="flex items-center gap-1">
            {i > 0 && <span className={light ? "text-ink/25" : "text-white/25"} aria-hidden>/</span>}
            <button
              role="radio"
              aria-checked={on}
              title={on ? undefined : t.lang.switchTo}
              onClick={() => !on && setLocale(l)}
              className={`rounded px-1 py-1 transition-colors ${on ? (light ? "text-ink" : "text-white") : light ? "text-ink/40 hover:text-ink" : "text-white/40 hover:text-white"}`}
            >
              {l === "en" ? t.lang.en : t.lang.id}
            </button>
          </span>
        );
      })}
    </div>
  );
}
