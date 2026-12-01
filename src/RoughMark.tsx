import { useEffect, useRef, type ReactNode } from "react";

/**
 * One hand-drawn circle, like a pencil note on a printout.
 * Draws after mount, so the prerendered page stays plain text.
 */
export function RoughMark({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    let cancelled = false;
    let timer: number | undefined;
    let note: { show: () => void; remove: () => void } | undefined;

    void import("rough-notation").then(({ annotate }) => {
      if (cancelled || !ref.current) return;

      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      note = annotate(ref.current, {
        type: "circle",
        color: "#8f8f8f",
        strokeWidth: 1.25,
        padding: 6,
        iterations: 2,
        animate: !reduce,
        animationDuration: 800,
      });

      const svg = ref.current.nextElementSibling;
      if (svg instanceof SVGElement) svg.setAttribute("aria-hidden", "true");

      timer = window.setTimeout(() => note?.show(), reduce ? 0 : 600);
    });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      note?.remove();
    };
  }, []);

  return <span ref={ref}>{children}</span>;
}
