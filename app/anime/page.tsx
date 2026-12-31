import { Suspense } from "react";
import { CatalogClient } from "@/components/CatalogClient";

export default function AnimeCatalogPage() {
  return (
    <Suspense fallback={<main className="page-wrap page-main"><div className="skeleton" style={{ height: 80 }} /></main>}>
      <CatalogClient kind="anime" />
    </Suspense>
  );
}
