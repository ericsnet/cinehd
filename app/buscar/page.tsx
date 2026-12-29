import { Suspense } from "react";
import { SearchPageClient } from "@/components/ListPages";

export default function SearchPage() {
  return (
    <Suspense fallback={<main className="page-wrap page-main"><div className="skeleton" style={{ height: 80 }} /></main>}>
      <SearchPageClient />
    </Suspense>
  );
}
