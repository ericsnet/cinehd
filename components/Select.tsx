"use client";

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";

export type SelectOption = { value: string; label: string };

interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  ariaLabel?: string;
  className?: string;
  variant?: "field" | "inline";
  disabled?: boolean;
  placeholder?: string;
}

type MenuPosition = {
  left: number;
  width: number;
  top: number | null;
  bottom: number | null;
  maxHeight: number;
};

export function Select({
  value,
  onChange,
  options,
  ariaLabel,
  className = "",
  variant = "field",
  disabled = false,
  placeholder = "Selecciona…",
}: SelectProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState<MenuPosition>({ left: 0, width: 0, top: 0, bottom: null, maxHeight: 280 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const current = options[selectedIndex];

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const minWidth = variant === "inline" ? 180 : rect.width;
    const width = Math.min(Math.max(rect.width, minWidth), viewportW - 16);
    const left = Math.max(8, Math.min(rect.left, viewportW - width - 8));
    const spaceBelow = viewportH - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const openUp = spaceBelow < 230 && spaceAbove > spaceBelow;
    if (openUp) {
      setPosition({
        left,
        width,
        top: null,
        bottom: viewportH - rect.top + 6,
        maxHeight: Math.max(140, Math.min(300, spaceAbove - 6)),
      });
    } else {
      setPosition({
        left,
        width,
        top: rect.bottom + 6,
        bottom: null,
        maxHeight: Math.max(140, Math.min(300, spaceBelow - 6)),
      });
    }
  }, [variant]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, updatePosition]);

  const choose = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const moveActive = (direction: 1 | -1) => {
    if (!options.length) return;
    setActiveIndex((index) => (index + direction + options.length) % options.length);
  };

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setActiveIndex(selectedIndex);
        setOpen(true);
        return;
      }
      moveActive(event.key === "ArrowDown" ? 1 : -1);
      return;
    }
    if (event.key === "Home" && open) {
      event.preventDefault();
      setActiveIndex(0);
      return;
    }
    if (event.key === "End" && open) {
      event.preventDefault();
      setActiveIndex(Math.max(0, options.length - 1));
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      if (open) {
        event.preventDefault();
        const option = options[activeIndex];
        if (option) choose(option.value);
      }
      return;
    }
  };

  const menuStyle: CSSProperties = {
    left: position.left,
    width: position.width,
    maxHeight: position.maxHeight,
    ...(position.top !== null ? { top: position.top } : { bottom: position.bottom ?? 0 }),
  };

  return (
    <span className={`pd-select pd-select-${variant}${open ? " is-open" : ""}${className ? ` ${className}` : ""}`}>
      <button
        ref={triggerRef}
        type="button"
        className="pd-select-trigger"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-option-${activeIndex}` : undefined}
        onClick={() => {
          if (disabled) return;
          setActiveIndex(selectedIndex);
          setOpen((currentOpen) => !currentOpen);
        }}
        onKeyDown={onTriggerKeyDown}
        onBlur={(event) => {
          const next = event.relatedTarget as Node | null;
          if (next && menuRef.current?.contains(next)) return;
          setOpen(false);
        }}
      >
        <span className="pd-select-label">{current?.label ?? placeholder}</span>
        <Icon name="chevronDown" size={variant === "inline" ? 15 : 16} className={`pd-select-caret${open ? " is-open" : ""}`} />
      </button>
      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={menuRef}
              id={listId}
              role="listbox"
              aria-label={ariaLabel}
              className="pd-select-menu"
              style={menuStyle}
            >
              {options.map((option, index) => {
                const selected = option.value === value;
                return (
                  <button
                    key={option.value}
                    id={`${listId}-option-${index}`}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    tabIndex={-1}
                    className={`pd-select-option${index === activeIndex ? " is-active" : ""}${selected ? " is-selected" : ""}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => choose(option.value)}
                  >
                    <span>{option.label}</span>
                    {selected ? <Icon name="check" size={14} /> : null}
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </span>
  );
}
