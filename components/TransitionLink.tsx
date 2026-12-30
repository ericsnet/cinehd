"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps, MouseEvent } from "react";
import { prefersReducedMotion, waitForPathChange } from "@/lib/motion";

type Props = ComponentProps<typeof Link> & {
  posterSlug?: string;
};

interface ViewTransitionLike {
  finished: Promise<void>;
  ready: Promise<void>;
  updateCallbackDone: Promise<void>;
  skipTransition(): void;
}

type DocumentWithVT = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => ViewTransitionLike;
};

type AppRouter = ReturnType<typeof useRouter>;

export function transitionNavigate(router: AppRouter, href: string): ViewTransitionLike | null {
  if (typeof document === "undefined") {
    router.push(href);
    return null;
  }
  const doc = document as DocumentWithVT;
  if (!doc.startViewTransition || prefersReducedMotion()) {
    router.push(href);
    return null;
  }
  const before = `${window.location.pathname}${window.location.search}`;
  return doc.startViewTransition(async () => {
    router.push(href);
    await waitForPathChange(before);
  });
}

export function TransitionLink({ href, onClick, posterSlug, children, ...rest }: Props) {
  const router = useRouter();

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    if (typeof href !== "string") return;
    event.preventDefault();
    const el = event.currentTarget;
    const name = posterSlug ? `pd-poster-${posterSlug}` : "";
    if (name) el.style.viewTransitionName = name;
    const transition = transitionNavigate(router, href);
    const cleanup = () => {
      if (name) el.style.viewTransitionName = "";
    };
    if (transition) {
      void transition.finished.then(cleanup, cleanup);
    } else {
      cleanup();
    }
  };

  return (
    <Link href={href} {...rest} onClick={handleClick}>
      {children}
    </Link>
  );
}
