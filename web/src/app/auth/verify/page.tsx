"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { useT } from "@/i18n";
import { Button } from "@/components/ui";
import { Orb } from "@/features/orb/Orb";

function Verify() {
  const t = useT();
  const token = useSearchParams().get("token") ?? "";
  const router = useRouter();
  const qc = useQueryClient();
  const [failed, setFailed] = useState(false);
  const ran = useRef(false);
  useEffect(() => {
    if (ran.current) return; // the token is single use; StrictMode runs effects twice
    ran.current = true;
    api
      .verify(token)
      .then((me) => {
        qc.setQueryData(["me"], me);
        qc.invalidateQueries();
        router.replace("/");
      })
      .catch(() => setFailed(true));
  }, [token, qc, router]);
  return (
    <div className="grain grid min-h-screen place-items-center bg-paper p-6 text-center">
      <div className="flex max-w-sm flex-col items-center">
        <Orb size={56} mode={failed ? "idle" : "thinking"} />
        <p className="mt-8 font-display text-[30px] leading-tight tracking-[-0.025em]" role="status">
          {failed ? t.verifyFailed : t.verifying}
        </p>
        {failed && (
          <Button className="mt-8" onClick={() => router.replace("/account")}>
            {t.login}
          </Button>
        )}
      </div>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense>
      <Verify />
    </Suspense>
  );
}
