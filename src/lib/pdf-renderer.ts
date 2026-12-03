// Renders a PDF file's pages to an array of HTMLCanvasElement using pdfjs-dist.
// The worker is loaded from CDN to avoid Vite bundling complexity.
// Each canvas is sized to PAGE_W × PAGE_H (matching pageTextures.ts dimensions).

import type * as PdfjsLib from "pdfjs-dist";

export const PAGE_W = 768;
export const PAGE_H = 1086;

let lib: typeof PdfjsLib | null = null;

async function getPdfjs(): Promise<typeof PdfjsLib> {
  if (lib) return lib;
  const m = await import("pdfjs-dist");
  m.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${m.version}/pdf.worker.min.mjs`;
  lib = m;
  return m;
}

// Bytes fetched ahead of time (e.g. while the envelope is being opened), keyed by URL.
const prefetched = new Map<string, Promise<ArrayBuffer>>();

/** Start downloading a PDF without rendering it. Safe to call repeatedly. */
export function prefetchPdf(pdfUrl: string): Promise<ArrayBuffer> {
  let pending = prefetched.get(pdfUrl);
  if (!pending) {
    pending = fetch(pdfUrl).then((r) => {
      if (!r.ok) throw new Error(`PDF request failed (${r.status})`);
      return r.arrayBuffer();
    });
    pending.catch(() => prefetched.delete(pdfUrl));
    prefetched.set(pdfUrl, pending);
  }
  return pending;
}

export async function renderPdfToCanvases(pdfUrl: string): Promise<HTMLCanvasElement[]> {
  const pdfjsLib = await getPdfjs();
  const cached = prefetched.get(pdfUrl);
  const bytes = cached ? await cached.catch(() => null) : null;
  // pdf.js transfers the buffer to its worker, so hand it a copy and keep ours reusable.
  const loadingTask = pdfjsLib.getDocument(bytes ? { data: new Uint8Array(bytes.slice(0)) } : { url: pdfUrl });
  const pdf = await loadingTask.promise;
  const canvases: HTMLCanvasElement[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 1 });

    // Scale to fit PAGE_W × PAGE_H while preserving aspect ratio
    const scale = Math.min(PAGE_W / viewport.width, PAGE_H / viewport.height);
    const vp = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = PAGE_W;
    canvas.height = PAGE_H;
    const ctx = canvas.getContext("2d")!;

    // Warm paper background
    ctx.fillStyle = "#f8f4ee";
    ctx.fillRect(0, 0, PAGE_W, PAGE_H);

    // Center the page
    ctx.save();
    ctx.translate((PAGE_W - vp.width) / 2, (PAGE_H - vp.height) / 2);

    const renderTask = page.render({
      canvasContext: ctx as unknown as CanvasRenderingContext2D,
      canvas,
      viewport: vp,
    });
    renderTask.onContinue = (continueRender: () => void) => {
      setTimeout(continueRender, 0);
    };
    await renderTask.promise;

    ctx.restore();
    canvases.push(canvas);
  }

  return canvases;
}
