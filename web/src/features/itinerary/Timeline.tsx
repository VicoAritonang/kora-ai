"use client";
import { motion } from "motion/react";
import type { PackageItem, Schemas } from "@/lib/api/client";
import { dayDate, money } from "@/lib/format";
import { useT } from "@/i18n";
import { Badge } from "@/components/ui";

type Day = Schemas["PackageDay"];

export function Timeline({ days, items }: { days: Day[]; items: PackageItem[] }) {
  const t = useT();
  return (
    <ol className="border-t border-line">
      {days.map((d, i) => {
        const dayItems = items.filter((x) => x.day_index === d.day_index);
        return (
          <motion.li key={d.day_index} className="grid grid-cols-[56px_minmax(0,1fr)] gap-4 border-b border-line py-6" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
            <p className="font-display text-[32px] leading-none tnum">{String(d.day_index + 1).padStart(2, "0")}</p>
            <div className="min-w-0">
              <p className="font-mono text-[10.5px] uppercase tracking-[.14em] text-brass">
                {t.day(d.day_index + 1)}
                {d.date ? ` · ${dayDate(d.date)}` : ""}
                {d.area ? ` · ${d.area}` : ""}
              </p>
              <h3 className="mt-1.5 font-display text-[20px] leading-tight tracking-[-0.015em]">{d.title}</h3>
              {d.summary && <p className="mt-1.5 text-[14px] leading-relaxed text-muted">{d.summary}</p>}
              {dayItems.length > 0 && (
                <ul className="mt-3 space-y-1.5 border-t border-dashed border-ink/15 pt-3 text-[13.5px]">
                  {dayItems.map((x) => (
                    <li key={x.id} className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate">{x.title}</span>
                      <span className="flex shrink-0 items-center gap-2 tnum text-muted">
                        {money(x.amount_idr)}
                        <Badge tone={x.price_kind === "live" ? "live" : "est"}>{x.price_kind === "live" ? "Live" : "Est"}</Badge>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </motion.li>
        );
      })}
    </ol>
  );
}
