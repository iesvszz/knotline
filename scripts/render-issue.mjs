// Pre-renders an issue PDF into lightweight page images for the 3D reader.
//
//   npm run issue:render -- [pdf] [outDir] [manifest]
//   defaults: public/current-issue.pdf → public/issue/, src/lib/current-issue.json
//
// Writes page-01.jpg … page-NN.jpg and cover.jpg (page 1), plus a manifest
// ({ cover, pages }) that src/lib/publications.ts imports. The reader loads
// these instead of parsing the PDF in the browser, which is far lighter on
// network and on the main thread. Re-run after replacing the PDF.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pdfjs = await import(pathToFileURL(require.resolve("pdfjs-dist/legacy/build/pdf.mjs")).href);
const { createCanvas } = require("@napi-rs/canvas");

const [
  src = "public/current-issue.pdf",
  outDir = "public/issue",
  manifest = "src/lib/current-issue.json",
] = process.argv.slice(2);
// Matches the reader's page aspect; ~1.2x the on-screen size of a page on a 1080p display.
const PAGE_W = 900;
const PAGE_H = Math.round(PAGE_W * 1.414);
const QUALITY = 82;

const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(src)) }).promise;
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const publicRoot = path.resolve("public");
const toUrl = (file) =>
  "/" + path.relative(publicRoot, path.resolve(file)).split(path.sep).join("/");
const pages = [];
let bytes = 0;

for (let n = 1; n <= doc.numPages; n++) {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(PAGE_W / base.width, PAGE_H / base.height);
  const vp = page.getViewport({ scale });
  const canvas = createCanvas(PAGE_W, PAGE_H);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f8f4ee";
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  ctx.translate((PAGE_W - vp.width) / 2, (PAGE_H - vp.height) / 2);
  await page.render({ canvasContext: ctx, canvas, viewport: vp }).promise;
  const jpg = await canvas.encode("jpeg", QUALITY);
  const file = path.join(outDir, `page-${String(n).padStart(2, "0")}.jpg`);
  fs.writeFileSync(file, jpg);
  if (n === 1) fs.writeFileSync(path.join(outDir, "cover.jpg"), jpg);
  pages.push(toUrl(file));
  bytes += jpg.length;
  page.cleanup();
}

const cover = toUrl(path.join(outDir, "cover.jpg"));
fs.writeFileSync(manifest, JSON.stringify({ cover, pages }, null, 2) + "\n");
console.log(`${doc.numPages} pages → ${outDir} (${(bytes / 1024 / 1024).toFixed(1)} MB)`);
