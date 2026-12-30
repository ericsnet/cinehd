"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";

type Props = ComponentProps<typeof Link>;

export function TransitionLink({ href, onClick, children, ...rest }: Props) {
  const router = useRouter();
  return (
    <Link
      href={href}
      {...rest}
      onClick={(event) => {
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
        const navigate = () => router.push(href);
        if (typeof document !== "undefined" && "startViewTransition" in document) {
          (document as Document & { startViewTransition: (cb: () => void) => void }).startViewTransition(navigate);
        } else {
          navigate();
        }
      }}
    >
      {children}
    </Link>
  );
}
