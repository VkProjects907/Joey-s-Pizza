"use client";

import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";

export default function RefreshPendingPayment() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let attempts = 0;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      startTransition(() => router.refresh());
      if (++attempts >= 4) clearInterval(timer);
    }, 4500);
    return () => clearInterval(timer);
  }, [router]);

  return (
    <button type="button" className="block text-sm font-medium underline disabled:opacity-60" disabled={isPending} onClick={() => startTransition(() => router.refresh())}>
      {isPending ? "Checking payment…" : "Check payment status"}
    </button>
  );
}
