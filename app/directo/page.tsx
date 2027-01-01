import { Suspense } from "react";
import { headers } from "next/headers";
import { LiveClient } from "@/components/LiveClient";
import { canWatchLiveTv, userFromValues } from "@/lib/rights";

export const dynamic = "force-dynamic";

export default async function LivePage() {
  const headerList = await headers();
  const user = userFromValues(headerList.get("x-proxyhd-user"), headerList.get("x-proxyhd-role"));
  const allowed = canWatchLiveTv(user);
  return (
    <Suspense
      fallback={
        <main className="page-wrap page-main live-page">
          <div className="live-loading">Sintonizando…</div>
        </main>
      }
    >
      <LiveClient allowed={allowed} />
    </Suspense>
  );
}
