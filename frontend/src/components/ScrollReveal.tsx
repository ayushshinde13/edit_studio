"use client";

import * as React from "react";

export type RevealDirection = "up" | "left" | "right" | "scale";

interface ScrollRevealProps {
  children: React.ReactNode;
  delayMs?: number;
  direction?: RevealDirection;
  className?: string;
}

const HIDDEN_CLASSES: Record<RevealDirection, string> = {
  up: "opacity-0 translate-y-6",
  left: "opacity-0 -translate-x-6",
  right: "opacity-0 translate-x-6",
  scale: "opacity-0 scale-95",
};

const VISIBLE_CLASSES: Record<RevealDirection, string> = {
  up: "opacity-100 translate-y-0",
  left: "opacity-100 translate-x-0",
  right: "opacity-100 translate-x-0",
  scale: "opacity-100 scale-100",
};

export function ScrollReveal({
  children,
  delayMs = 0,
  direction = "up",
  className = "",
}: ScrollRevealProps) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  // Start visible during SSR and initial paint so crawlers (Googlebot) never see opacity-0 hidden content
  const [visible, setVisible] = React.useState(true);

  React.useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const rect = el.getBoundingClientRect();
    // Only apply reveal animation to elements strictly below the initial fold
    if (rect.top > window.innerHeight + 40) {
      setVisible(false);
      const fallbackTimer = setTimeout(() => setVisible(true), 900);
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              setVisible(true);
              clearTimeout(fallbackTimer);
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.05, rootMargin: "0px 0px -16px 0px" }
      );
      observer.observe(el);
      return () => {
        clearTimeout(fallbackTimer);
        observer.disconnect();
      };
    }
  }, []);

  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delayMs}ms` }}
      className={`transition-all duration-700 ease-out will-change-transform ${
        visible ? VISIBLE_CLASSES[direction] : HIDDEN_CLASSES[direction]
      } ${className}`}
    >
      {children}
    </div>
  );
}
