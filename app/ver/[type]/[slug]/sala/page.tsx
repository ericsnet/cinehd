import { Suspense } from "react";
import { headers } from "next/headers";
import { WatchPartyClient } from "@/components/WatchPartyClient";
import { allowProviderPopups, userFromValues } from "@/lib/rights";

export default async function WatchPartyPage({
  params,
}: {
  params: Promise<{ type: string; slug: string }>;
}) {
  const { type, slug } = await params;
  const headerList = await headers();
  const user = userFromValues(headerList.get("x-proxyhd-user"), headerList.get("x-proxyhd-role"));
  const allowPopups = allowProviderPopups(user, slug);
  return (
    <Suspense
      fallback={
        <div className="player-shell">
          <div className="player-stage">
            <p className="mono">Cargando…</p>
          </div>
        </div>
      }
    >
      <WatchPartyClient type={type === "tv" ? "tv" : "movie"} slug={slug} allowPopups={allowPopups} />
    </Suspense>
  );
}
