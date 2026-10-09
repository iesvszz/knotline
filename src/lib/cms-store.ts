// CMS publication store built on IndexedDB.
// Two IDB stores: IDB_META holds CMSPublication metadata; IDB_BLOBS holds raw File blobs.
// Object URLs are created lazily from blobs and cached per session.

import { idbGetAll, idbGet, idbPut, idbDelete, IDB_META, IDB_BLOBS } from "./idb";
import type { Publication } from "./publications";

// ─────────────────────────── Types ─────────────────────────────────────────

export interface CMSPublication {
  id: string;
  title: string;
  description: string;
  edition: string;
  issueDate: string; // ISO date string  "2026-10-01"
  category: string;
  slug: string;
  createdAt: string;
  archived: boolean;
  pageCount: number;
}

// ─────────────────────────── Session URL cache ──────────────────────────────

const coverCache: Record<string, string> = {};
const pdfCache: Record<string, string> = {};

export async function getCoverURL(id: string): Promise<string | null> {
  if (coverCache[id]) return coverCache[id]!;
  const blob = await idbGet<Blob>(IDB_BLOBS, `cover-${id}`);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  coverCache[id] = url;
  return url;
}

export async function getPdfURL(id: string): Promise<string | null> {
  if (pdfCache[id]) return pdfCache[id]!;
  const blob = await idbGet<Blob>(IDB_BLOBS, `pdf-${id}`);
  if (!blob) return null;
  const url = URL.createObjectURL(blob);
  pdfCache[id] = url;
  return url;
}

// ─────────────────────────── CRUD ──────────────────────────────────────────

export async function getAllCMSPublications(): Promise<CMSPublication[]> {
  if (typeof window === "undefined") return [];
  try {
    const all = await idbGetAll<CMSPublication>(IDB_META);
    return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function getActiveCMSPublications(): Promise<CMSPublication[]> {
  const all = await getAllCMSPublications();
  return all.filter((p) => !p.archived);
}

function toSlug(title: string, id: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) +
    "-" +
    id.slice(-6)
  );
}

export async function createCMSPublication(data: {
  title: string;
  description: string;
  edition: string;
  issueDate: string;
  category: string;
  coverFile: File;
  pdfFile: File;
}): Promise<CMSPublication> {
  const id = `cms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const pub: CMSPublication = {
    id,
    title: data.title,
    description: data.description,
    edition: data.edition,
    issueDate: data.issueDate,
    category: data.category,
    slug: toSlug(data.title, id),
    createdAt: new Date().toISOString(),
    archived: false,
    pageCount: 0, // filled when reader renders the PDF
  };
  await idbPut(IDB_BLOBS, `cover-${id}`, data.coverFile);
  await idbPut(IDB_BLOBS, `pdf-${id}`, data.pdfFile);
  await idbPut(IDB_META, null, pub);
  return pub;
}

export async function updateCMSPublication(
  id: string,
  updates: Partial<Omit<CMSPublication, "id" | "createdAt" | "slug">>,
): Promise<void> {
  const pub = await idbGet<CMSPublication>(IDB_META, id);
  if (!pub) return;
  await idbPut(IDB_META, null, { ...pub, ...updates });
}

export const archiveCMSPublication = (id: string) =>
  updateCMSPublication(id, { archived: true });

export const unarchiveCMSPublication = (id: string) =>
  updateCMSPublication(id, { archived: false });

export async function deleteCMSPublication(id: string): Promise<void> {
  await idbDelete(IDB_META, id);
  await idbDelete(IDB_BLOBS, `cover-${id}`);
  await idbDelete(IDB_BLOBS, `pdf-${id}`);
  if (coverCache[id]) { URL.revokeObjectURL(coverCache[id]!); delete coverCache[id]; }
  if (pdfCache[id])   { URL.revokeObjectURL(pdfCache[id]!);   delete pdfCache[id]; }
}

// ─────────────────────────── Conversion helper ──────────────────────────────

export async function cmsToPublication(cms: CMSPublication): Promise<Publication> {
  const coverURL = await getCoverURL(cms.id);
  const pdfURL   = await getPdfURL(cms.id);
  const month    = new Date(cms.issueDate).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
  });
  return {
    slug: cms.slug,
    title: cms.title,
    description: cms.description,
    date: month,
    edition: cms.edition || "CMS",
    cover: coverURL ?? "/placeholder-cover.jpg",
    pageCount: cms.pageCount || 20,
    sections: [],
    pdfUrl: pdfURL ?? undefined,
    isCMS: true,
  };
}

export async function getCMSBySlug(slug: string): Promise<Publication | undefined> {
  const all = await getActiveCMSPublications();
  const found = all.find((p) => p.slug === slug);
  if (!found) return undefined;
  return cmsToPublication(found);
}
