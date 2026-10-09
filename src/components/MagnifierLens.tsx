// Sketchbook-inspired magnifying glass lens overlay for the reader.
// Shows a zoomed (2.8×) section of the current page canvas.
// Follows cursor on desktop, touch point on mobile.
// The page canvas is the raw HTML canvas from pageTextures / pdf-renderer.

import { useCallback, useEffect, useRef } from "react";

const LENS_PX = 224; // lens diameter in pixels
const ZOOM = 2.8;

interface MagnifierLensProps {
  /** The current page's raw HTMLCanvasElement (768×1086). */
  page: HTMLCanvasElement | null;
}

export function MagnifierLens({ page }: MagnifierLensProps) {
  const wrapRef   = useRef<HTMLDivElement>(null);
  const cvsRef    = useRef<HTMLCanvasElement>(null);
  const posRef    = useRef({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
  const frameRef  = useRef(0);

  /** Draw a zoomed section of `page` centred on cursor position. */
  const draw = useCallback(() => {
    if (!cvsRef.current || !page) return;
    const ctx = cvsRef.current.getContext("2d")!;

    const { x: cx, y: cy } = posRef.current;
    const W = window.innerWidth;
    const H = window.innerHeight;

    // ── Estimate page area on screen ──
    // The 3D book fills ~65% of the viewport width (one page = half that) and
    // ~80% of the height starting at 10% from top. This is an approximation.
    const halfScrPageW = (W * 0.65) / 2; // one page's screen half-width
    const pageScreenH  = H * 0.80;
    const pageScreenTop = H * 0.10;

    // Pick left or right page based on cursor X
    const onRightPage  = cx >= W / 2;
    const pageScreenX  = onRightPage ? W / 2 : W / 2 - halfScrPageW;

    const relX = Math.max(0, Math.min(1, (cx - pageScreenX)  / halfScrPageW));
    const relY = Math.max(0, Math.min(1, (cy - pageScreenTop) / pageScreenH));

    // Src section of the page canvas
    const srcW  = page.width  / ZOOM;
    const srcH  = page.height / ZOOM;
    const srcX  = Math.max(0, Math.min(page.width  - srcW, relX * page.width  - srcW / 2));
    const srcY  = Math.max(0, Math.min(page.height - srcH, relY * page.height - srcH / 2));

    ctx.clearRect(0, 0, LENS_PX, LENS_PX);
    ctx.fillStyle = "#f8f4ec";
    ctx.fillRect(0, 0, LENS_PX, LENS_PX);
    ctx.drawImage(page, srcX, srcY, srcW, srcH, 0, 0, LENS_PX, LENS_PX);
  }, [page]);

  /** Reposition the lens DOM element and schedule a canvas redraw. */
  const move = useCallback(
    (x: number, y: number) => {
      posRef.current = { x, y };
      if (wrapRef.current) {
        wrapRef.current.style.transform = `translate(${x - LENS_PX / 2}px, ${y - LENS_PX / 2}px)`;
      }
      cancelAnimationFrame(frameRef.current);
      frameRef.current = requestAnimationFrame(draw);
    },
    [draw],
  );

  useEffect(() => {
    const onPointer = (e: PointerEvent) => move(e.clientX, e.clientY);
    const onTouch   = (e: TouchEvent)   => {
      const t = e.touches[0];
      if (t) move(t.clientX, t.clientY);
    };

    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("touchmove",   onTouch,   { passive: true });

    // Draw immediately at current position
    frameRef.current = requestAnimationFrame(draw);

    return () => {
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("touchmove",   onTouch);
      cancelAnimationFrame(frameRef.current);
    };
  }, [move, draw]);

  return (
    <div
      ref={wrapRef}
      className="pointer-events-none"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        width: LENS_PX,
        height: LENS_PX,
        transform: `translate(${posRef.current.x - LENS_PX / 2}px, ${posRef.current.y - LENS_PX / 2}px)`,
        borderRadius: "50%",
        overflow: "hidden",
        border: "2px solid rgba(255,255,255,0.35)",
        boxShadow:
          "0 8px 40px rgba(0,0,0,0.85), 0 0 0 1px rgba(255,255,255,0.12), inset 0 1px 0 rgba(255,255,255,0.20)",
        zIndex: 100,
        cursor: "none",
        willChange: "transform",
      }}
    >
      {/* Page content — zoomed */}
      <canvas ref={cvsRef} width={LENS_PX} height={LENS_PX} style={{ display: "block" }} />

      {/* Lens glass refraction gradient */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: "50%",
          background:
            "radial-gradient(circle at 35% 30%, rgba(255,255,255,0.12) 0%, transparent 60%), " +
            "radial-gradient(circle, transparent 50%, rgba(0,0,0,0.10) 100%)",
          pointerEvents: "none",
        }}
      />

      {/* Crosshair */}
      <div
        style={{
          position: "absolute",
          top: "50%", left: "50%",
          transform: "translate(-50%, -50%)",
          width: 20, height: 20,
          borderRadius: "50%",
          border: "1px solid rgba(255,255,255,0.25)",
          pointerEvents: "none",
        }}
      />
    </div>
  );
}
