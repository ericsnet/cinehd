import { Suspense } from "react";
import { DetailClient } from "@/components/DetailClient";

export default async function SeriesDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return (
    <Suspense fallback={<div className="page-wrap page-main"><div className="skeleton" style={{ height: 420 }} /></div>}>
      <DetailClient type="tv" slug={slug} />
    </Suspense>
  );
}
