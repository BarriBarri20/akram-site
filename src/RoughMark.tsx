import { useEffect, useRef, type ReactNode } from "react";
import type { RoughAnnotation, RoughAnnotationType, RoughPadding } from "rough-notation/lib/model";

type RoughMarkProps = {
  children: ReactNode;
  type?: Exclude<RoughAnnotationType, "highlight" | "strike-through" | "crossed-off">;
  color?: string;
  strokeWidth?: number;
  padding?: RoughPadding;
  iterations?: number;
  delay?: number;
  duration?: number;
  active?: boolean;
  onView?: boolean;
  repositionKey?: string;
};

let roughLib: Promise<typeof import("rough-notation")> | null = null;
const loadRough = () => (roughLib ??= import("rough-notation"));

const prefersReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Hand-drawn pencil/chalk notation via rough-notation.
 * Mounts only in useEffect so prerendered HTML stays plain text.
 */
export function RoughMark({
  children,
  type = "circle",
  color = "#8f8f8f",
  strokeWidth = 1.25,
  padding = 6,
  iterations = 2,
  delay = 550,
  duration = 720,
  active,
  onView = false,
  repositionKey,
}: RoughMarkProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const prevKey = useRef(repositionKey);
  const isReposition = prevKey.current !== repositionKey;
  const paddingKey = Array.isArray(padding) ? padding.join(",") : String(padding);

  useEffect(() => {
    prevKey.current = repositionKey;
  }, [repositionKey]);

  // Controlled mode (e.g. hover/focus)
  useEffect(() => {
    if (active === undefined || !active) return;
    const el = ref.current;
    if (!el) return;

    let cancelled = false;
    let timer: number | undefined;
    let note: RoughAnnotation | undefined;

    void loadRough().then(({ annotate }) => {
      if (cancelled || !ref.current) return;
      const reduce = prefersReducedMotion();
      note = annotate(ref.current, {
        type,
        color,
        strokeWidth,
        padding,
        iterations,
        multiline: type === "underline",
        animate: !reduce,
        animationDuration: duration,
      });
      const svg = ref.current.nextElementSibling;
      if (svg instanceof SVGElement) svg.setAttribute("aria-hidden", "true");

      const wait = reduce || delay <= 0 ? 0 : delay;
      if (wait === 0) note.show();
      else timer = window.setTimeout(() => note?.show(), wait);
    });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      note?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, type, color, strokeWidth, paddingKey, iterations, delay, duration]);

  // Uncontrolled mode (mount or scroll-into-view)
  useEffect(() => {
    if (active !== undefined) return;
    const el = ref.current;
    if (!el) return;

    let cancelled = false;
    let timer: number | undefined;
    let note: RoughAnnotation | undefined;
    let observer: IntersectionObserver | undefined;

    const show = () => {
      void loadRough().then(({ annotate }) => {
        if (cancelled || !ref.current) return;
        const reduce = prefersReducedMotion();
        const animate = !reduce && !isReposition;
        note = annotate(ref.current, {
          type,
          color,
          strokeWidth,
          padding,
          iterations,
          multiline: type === "underline",
          animate,
          animationDuration: duration,
        });
        const svg = ref.current.nextElementSibling;
        if (svg instanceof SVGElement) svg.setAttribute("aria-hidden", "true");

        const wait = reduce ? 0 : isReposition ? 360 : delay;
        if (wait <= 0) note.show();
        else timer = window.setTimeout(() => note?.show(), wait);
      });
    };

    if (onView && typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          observer?.disconnect();
          show();
        },
        { threshold: 0.4, rootMargin: "0px 0px -8% 0px" },
      );
      observer.observe(el);
    } else {
      show();
    }

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      observer?.disconnect();
      note?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, type, color, strokeWidth, paddingKey, iterations, delay, duration, onView, repositionKey]);

  return (
    <span ref={ref} className="rough-mark">
      {children}
    </span>
  );
}
