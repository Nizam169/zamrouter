"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/shared/utils/cn";

// Squash & Bounce toggle (v0.8.5): the knob squashes flat mid-travel,
// overshoots with a spring, then settles; a check mark pops in when ON.
// Knob is absolutely centered (top-1/2 + translateY(-50%) inside every
// transform) so squash scaling can never shift it up/down.
// Tunnel/Tailscale keep their Enable/Disable buttons — this is only the
// shared switch used everywhere else.
export default function Toggle({
  checked = false,
  onChange,
  label,
  description,
  title,
  disabled = false,
  size = "md",
  className,
}) {
  const sizes = {
    sm: { track: "w-8 h-4", thumb: "size-3", off: 2, on: 16, check: 9 },
    md: { track: "w-11 h-6", thumb: "size-5", off: 2, on: 20, check: 13 },
    lg: { track: "w-14 h-7", thumb: "size-6", off: 2, on: 28, check: 15 },
  };
  const s = sizes[size] || sizes.md;

  // Only animate after the first real change, not on mount.
  const prev = useRef(checked);
  const [anim, setAnim] = useState(null);
  useEffect(() => {
    if (prev.current !== checked) {
      prev.current = checked;
      setAnim(checked ? "zam-squash-on" : "zam-squash-off");
      const t = setTimeout(() => setAnim(null), 520);
      return () => clearTimeout(t);
    }
  }, [checked]);

  const handleClick = () => {
    if (!disabled && onChange) onChange(!checked);
  };

  return (
    <div
      className={cn(
        "flex items-center gap-3",
        disabled && "opacity-50 cursor-not-allowed",
        className
      )}
    >
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label || title || description || "Toggle"}
        title={title}
        disabled={disabled}
        onClick={handleClick}
        className={cn(
          "relative block shrink-0 cursor-pointer rounded-full",
          "before:absolute before:-inset-2.5 before:content-['']",
          "transition-colors duration-300",
          "focus:outline-none focus:ring-2 focus:ring-brand-500/30",
          checked ? "bg-brand-600" : "lg-inset",
          s.track,
          disabled && "cursor-not-allowed"
        )}
      >
        <span
          style={{
            "--zam-toggle-from": `${checked ? s.off : s.on}px`,
            "--zam-toggle-to": `${checked ? s.on : s.off}px`,
            transform: `translate3d(${checked ? s.on : s.off}px, -50%, 0)`,
            transformOrigin: "center",
          }}
          className={cn(
            "pointer-events-none absolute left-0 top-1/2 inline-flex items-center justify-center rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.20)]",
            s.thumb,
            anim
          )}
        >
          <svg
            width={s.check}
            height={s.check}
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className={cn(
              "block origin-center text-neutral-900 dark:text-white transition-[transform,opacity] duration-300 [transition-timing-function:cubic-bezier(0.34,1.56,0.64,1)]",
              checked ? "scale-100 opacity-100 delay-100" : "scale-50 opacity-0"
            )}
          >
            <path
              d="M5 12.5l4.5 4.5L19 7.5"
              stroke="currentColor"
              strokeWidth="3.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </button>
      {(label || description) && (
        <div className="flex flex-col">
          {label && (
            <span className="text-sm font-medium text-text-main">{label}</span>
          )}
          {description && (
            <span className="text-xs text-text-muted">{description}</span>
          )}
        </div>
      )}
    </div>
  );
}
