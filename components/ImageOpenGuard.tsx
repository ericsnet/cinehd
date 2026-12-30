"use client";

import { useEffect } from "react";

const ALLOW_SELECTOR = 'a[target="_blank"], [data-allow-context-menu="true"]';

function isAllowed(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest(ALLOW_SELECTOR));
}

export function ImageOpenGuard() {
  useEffect(() => {
    const onContextMenu = (event: MouseEvent) => {
      if (isAllowed(event.target)) return;
      event.preventDefault();
    };

    const onDragStart = (event: DragEvent) => {
      if (isAllowed(event.target)) return;
      if (event.target instanceof Element && event.target.closest("img")) {
        event.preventDefault();
      }
    };

    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("dragstart", onDragStart);
    return () => {
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("dragstart", onDragStart);
    };
  }, []);

  return null;
}
