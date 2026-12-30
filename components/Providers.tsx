"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { hydrateServerState } from "@/lib/client";
import { ClientGuard } from "./ClientGuard";
import { ImageOpenGuard } from "./ImageOpenGuard";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );
  useEffect(() => {
    void hydrateServerState();
  }, []);
  return (
    <QueryClientProvider client={client}>
      <ClientGuard />
      <ImageOpenGuard />
      {children}
    </QueryClientProvider>
  );
}
