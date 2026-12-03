import { useEffect, useRef, useState } from "react";
import Lenis from "lenis";
import type { Publication } from "@/lib/publications";
import { preloadPageImages } from "@/lib/page-images";
import { mountEnvelope } from "./engine";
import "./envelope.css";

type Controls = ReturnType<typeof mountEnvelope>;

/**
 * Scroll-driven envelope: scroll unties the silk ribbon, the flap opens and the
 * issue slides out and settles. "Reveal" plays the rest of it automatically.
 * Client-only (WebGL ribbon) — loaded lazily by Experience.
 */
export default function EnvelopeReveal({
  pub,
  hidden = false,
  startComplete = false,
  onOpen,
  onHome,
}: {
  pub: Publication;
  hidden?: boolean;
  startComplete?: boolean;
  onOpen: (rect: DOMRect) => void;
  onHome: () => void;
}) {
  const sectionRef = useRef<HTMLElement>(null);
  const cardRef = useRef<HTMLButtonElement>(null);
  const controls = useRef<Controls | null>(null);
  const [done, setDone] = useState(startComplete);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    window.scrollTo(0, 0);
    const lenis = new Lenis({ lerp: 0.085 });
    let raf = 0;
    const loop = (t: number) => {
      lenis.raf(t);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const scroller = {
      scrollTo: (
        top: number,
        opts: { duration?: number; immediate?: boolean; easing?: (t: number) => number },
      ) => lenis.scrollTo(top, { ...opts, force: true }),
    };
    controls.current = mountEnvelope(section, { scroller, onComplete: setDone, startComplete });
    const reveal = requestAnimationFrame(() => (section.dataset["liReady"] = "true"));

    // Download the issue's pages while the visitor unwraps, so the reader opens fast.
    const warm = window.setTimeout(() => {
      if (pub.pageImages?.length) preloadPageImages(pub.pageImages);
      else if (pub.pdfUrl)
        void import("@/lib/pdf-renderer").then((m) => m.prefetchPdf(pub.pdfUrl!));
    }, 800);

    return () => {
      window.clearTimeout(warm);
      cancelAnimationFrame(reveal);
      cancelAnimationFrame(raf);
      controls.current?.dispose();
      controls.current = null;
      lenis.destroy();
    };
  }, [pub.pageImages, pub.pdfUrl, startComplete]);

  const open = () => {
    const el = cardRef.current?.querySelector(".li-card-inner");
    if (el) onOpen(el.getBoundingClientRect());
  };

  return (
    <section
      ref={sectionRef}
      className="li-opening"
      aria-label={`Open the ${pub.title} envelope`}
      data-li-ready="false"
      data-complete={String(startComplete)}
      data-hidden={String(hidden)}
    >
      <div className="li-stage">
        <header className="li-stage-heading">
          <button type="button" onClick={onHome} className="li-wordmark font-display">
            KNOTLINE
          </button>
          <h2 className="li-stage-title">This month, Knotline is here!</h2>
        </header>

        <div className="li-table-shadow" aria-hidden="true" />

        <div className="li-envelope li-back" aria-hidden="true">
          <div className="li-envelope-paper li-paper" />
          <div className="li-liner" />
          <div className="li-mouth" />
        </div>

        <div className="li-envelope li-flap-layer" aria-hidden="true">
          <div className="li-flap">
            <div className="li-flap-face li-flap-front li-paper">
              <span className="li-emboss">Knotline</span>
            </div>
            <div className="li-flap-face li-flap-inside" />
          </div>
        </div>

        <button
          ref={cardRef}
          type="button"
          className="li-card"
          onClick={open}
          tabIndex={done ? 0 : -1}
          aria-hidden={!done}
          aria-label={`Read ${pub.title}, ${pub.date}`}
        >
          <span className="li-card-inner">
            <img src={pub.cover} alt="" draggable={false} decoding="async" />
            <span className="li-card-sheen" />
          </span>
        </button>

        <div className="li-envelope li-front" aria-hidden="true">
          <div className="li-side li-left li-paper" />
          <div className="li-side li-right li-paper" />
          <div className="li-pocket-shadow" />
          <div className="li-pocket li-paper" />
          <svg className="li-seams" viewBox="0 0 680 440" fill="none">
            <path d="M1 438 309 218Q340 199 371 218L679 438" stroke="#fffdf7" strokeOpacity=".8" />
            <path d="M1 435 309 215Q340 196 371 215L679 435" stroke="#87745b" strokeOpacity=".16" />
          </svg>
          <div className="li-envelope-imprint">21knots · {pub.date}</div>
        </div>

        <div className="li-stage-footer">
          <span className="li-scroll-cue" aria-hidden="true">
            <span className="li-cue-text">Scroll slowly to untie the ribbon</span>
            <span className="li-cue-line">
              <i />
            </span>
          </span>
          <button
            type="button"
            className="li-reveal reader-control"
            onClick={() => controls.current?.reveal()}
          >
            Reveal
          </button>
          <span className="li-actions">
            <button type="button" className="li-done-only reader-control" onClick={open}>
              Open the issue
            </button>
            <button
              type="button"
              className="li-done-only reader-control"
              onClick={() => controls.current?.replay()}
            >
              Experience it again
            </button>
          </span>
        </div>
      </div>
    </section>
  );
}
