"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";

type Props = ComponentProps<typeof Link> & {
  posterSlug?: string;
};

type AppRouter = ReturnType<typeof useRouter>;

export function transitionNavigate(router: AppRouter, href: string): null {
  router.push(href);
  return null;
}

export function TransitionLink({ href, onClick, posterSlug: _posterSlug, children, ...rest }: Props) {
  return (
    <Link href={href} onClick={onClick} {...rest}>
      {children}
    </Link>
  );
}
