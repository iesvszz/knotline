// KNOTLINE CMS Admin Panel
// Monthly workflow: Login → Upload PDF + Cover → Publish
// Data stored in IndexedDB via cms-store. Password stored in localStorage.

import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  createCMSPublication,
  getAllCMSPublications,
  archiveCMSPublication,
  unarchiveCMSPublication,
  deleteCMSPublication,
  getCoverURL,
  type CMSPublication,
} from "@/lib/cms-store";

// ─── Auth ────────────────────────────────────────────────────────────────

const PW_KEY      = "knotline-admin-pw";
const SESSION_KEY = "knotline-admin-session";
const DEFAULT_PW  = "knotline";

function isLoggedIn() {
  return typeof window !== "undefined" && sessionStorage.getItem(SESSION_KEY) === "1";
}
function doLogin(pw: string): boolean {
  const stored = (typeof window !== "undefined" && localStorage.getItem(PW_KEY)) || DEFAULT_PW;
  if (pw === stored) {
    sessionStorage.setItem(SESSION_KEY, "1");
    return true;
  }
  return false;
}
function doLogout() {
  sessionStorage.removeItem(SESSION_KEY);
}

// ─── Sub-components ───────────────────────────────────────────────────────

function FieldLabel({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="eyebrow text-[0.62rem]">{label}</p>
      {children}
    </div>
  );
}

function DropZone({
  label,
  accept,
  file,
  onFile,
}: {
  label: string;
  accept: string;
  file: File | null;
  onFile: (f: File) => void;
}) {
  const ref  = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const handle = (files: FileList | null) => {
    const f = files?.[0];
    if (f) onFile(f);
  };

  return (
    <div
      onClick={() => ref.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); handle(e.dataTransfer.files); }}
      className={`cms-dropzone cursor-pointer ${over ? "cms-dropzone--active" : ""}`}
    >
      <input ref={ref} type="file" accept={accept} className="hidden" onChange={(e) => handle(e.target.files)} />
      {file ? (
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-green-400/70" />
          <span className="text-sm text-foreground/80 truncate max-w-xs">{file.name}</span>
        </div>
      ) : (
        <>
          <p className="eyebrow text-[0.62rem] mb-1">{label}</p>
          <p className="text-xs text-muted-foreground">Drop here or click to browse</p>
        </>
      )}
    </div>
  );
}

type PubWithCover = CMSPublication & { coverURL?: string };

function PubRow({
  pub,
  onArchive,
  onUnarchive,
  onDelete,
}: {
  pub: PubWithCover;
  onArchive: () => void;
  onUnarchive: () => void;
  onDelete: () => void;
}) {
  const [confirm, setConfirm] = useState(false);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: pub.archived ? 0.45 : 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="cms-pub-row"
    >
      {pub.coverURL && (
        <img
          src={pub.coverURL}
          alt={pub.title}
          className="w-9 h-[3.15rem] object-cover shrink-0 rounded-[2px]"
        />
      )}
      <div className="flex-1 min-w-0 space-y-0.5">
        <p className="font-serif italic text-sm leading-tight truncate">{pub.title}</p>
        <p className="eyebrow text-[0.58rem]">
          {pub.edition}
          {pub.issueDate && (
            <>
              {" · "}
              {new Date(pub.issueDate).toLocaleDateString("en-GB", {
                month: "short",
                year: "numeric",
              })}
            </>
          )}
          {pub.archived && " · ARCHIVED"}
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {pub.archived ? (
          <button onClick={onUnarchive} className="cms-btn-sm">Restore</button>
        ) : (
          <button onClick={onArchive} className="cms-btn-sm">Archive</button>
        )}
        {confirm ? (
          <button
            onClick={() => { setConfirm(false); onDelete(); }}
            className="cms-btn-sm cms-btn-danger"
          >
            Confirm?
          </button>
        ) : (
          <button
            onClick={() => setConfirm(true)}
            onBlur={() => setConfirm(false)}
            className="cms-btn-sm cms-btn-ghost"
          >
            Delete
          </button>
        )}
      </div>
    </motion.div>
  );
}

// ─── Main AdminPanel ──────────────────────────────────────────────────────

export function AdminPanel() {
  const [authed, setAuthed]     = useState(isLoggedIn);
  const [pw,     setPw]         = useState("");
  const [pwErr,  setPwErr]      = useState(false);
  const [pubs,   setPubs]       = useState<PubWithCover[]>([]);
  const [tab,    setTab]        = useState<"list" | "upload">("list");
  const [busy,   setBusy]       = useState(false);
  const [ok,     setOk]         = useState(false);

  // Upload form
  const [title,    setTitle]    = useState("");
  const [desc,     setDesc]     = useState("");
  const [edition,  setEdition]  = useState("");
  const [isoDate,  setIsoDate]  = useState(() => new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState("Publication");
  const [cover,    setCover]    = useState<File | null>(null);
  const [pdf,      setPdf]      = useState<File | null>(null);

  const loadPubs = useCallback(async () => {
    const all = await getAllCMSPublications();
    const enriched = await Promise.all(
      all.map(async (p) => ({ ...p, coverURL: (await getCoverURL(p.id)) ?? undefined })),
    );
    setPubs(enriched);
  }, []);

  useEffect(() => {
    if (authed) loadPubs();
  }, [authed, loadPubs]);

  // ── Login ──
  if (!authed) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-6">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-sm space-y-10"
        >
          <div className="text-center space-y-4">
            <p className="font-display font-semibold tracking-[0.45em] text-sm">KNOTLINE</p>
            <p className="eyebrow">Editorial Administration</p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (doLogin(pw)) { setAuthed(true); setPwErr(false); }
              else setPwErr(true);
            }}
            className="space-y-4"
          >
            <input
              type="password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              placeholder="Password"
              autoFocus
              className="cms-input w-full"
            />
            <AnimatePresence>
              {pwErr && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-xs text-red-400 tracking-widest"
                >
                  Incorrect password
                </motion.p>
              )}
            </AnimatePresence>
            <button type="submit" className="btn-lux w-full justify-center">
              Enter
            </button>
          </form>

          <p className="text-center text-xs text-muted-foreground">
            Default password: <code className="text-foreground/50">knotline</code>
          </p>
        </motion.div>
      </div>
    );
  }

  // ── Admin UI ──
  return (
    <div className="min-h-screen bg-background px-6 pb-24 pt-10 md:px-16">
      {/* Header */}
      <header className="mb-12 flex items-center justify-between">
        <div className="space-y-2">
          <p className="font-display font-semibold tracking-[0.45em] text-sm">KNOTLINE</p>
          <p className="eyebrow">Editorial CMS</p>
        </div>
        <div className="flex items-center gap-5">
          <a href="/" className="btn-ghost-lux text-xs">← Back to site</a>
          <button
            onClick={() => { doLogout(); setAuthed(false); }}
            className="btn-ghost-lux text-xs"
          >
            Sign out
          </button>
        </div>
      </header>

      {/* Tab bar */}
      <div className="mb-8 flex gap-8 border-b border-border/50 pb-4">
        {(["list", "upload"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`eyebrow text-xs transition-colors duration-200 ${
              tab === t ? "text-foreground" : "text-muted-foreground hover:text-foreground/60"
            }`}
          >
            {t === "list" ? `All Publications (${pubs.length})` : "Upload New Edition"}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {/* ── Publication list ── */}
        {tab === "list" && (
          <motion.div
            key="list"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="max-w-2xl"
          >
            {pubs.length === 0 && (
              <p className="text-center text-muted-foreground text-sm py-24">
                No publications yet. Upload your first edition →
              </p>
            )}
            <AnimatePresence>
              {pubs.map((p) => (
                <PubRow
                  key={p.id}
                  pub={p}
                  onArchive={async () => { await archiveCMSPublication(p.id); await loadPubs(); }}
                  onUnarchive={async () => { await unarchiveCMSPublication(p.id); await loadPubs(); }}
                  onDelete={async () => { await deleteCMSPublication(p.id); await loadPubs(); }}
                />
              ))}
            </AnimatePresence>
          </motion.div>
        )}

        {/* ── Upload form ── */}
        {tab === "upload" && (
          <motion.form
            key="upload"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!cover || !pdf || !title) return;
              setBusy(true);
              try {
                await createCMSPublication({ title, description: desc, edition, issueDate: isoDate, category, coverFile: cover, pdfFile: pdf });
                setOk(true);
                setTitle(""); setDesc(""); setEdition(""); setCover(null); setPdf(null);
                await loadPubs();
                setTimeout(() => { setOk(false); setTab("list"); }, 2000);
              } finally {
                setBusy(false);
              }
            }}
            className="max-w-lg space-y-6"
          >
            <FieldLabel label="Publication Title *">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Knotline — Current Issue"
                required
                className="cms-input w-full"
              />
            </FieldLabel>

            <FieldLabel label="Description">
              <textarea
                value={desc}
                onChange={(e) => setDesc(e.target.value)}
                placeholder="A short description of this edition"
                rows={2}
                className="cms-input w-full resize-none"
              />
            </FieldLabel>

            <div className="grid grid-cols-2 gap-4">
              <FieldLabel label="Edition">
                <input
                  value={edition}
                  onChange={(e) => setEdition(e.target.value)}
                  placeholder="No. 26"
                  className="cms-input w-full"
                />
              </FieldLabel>
              <FieldLabel label="Issue Date">
                <input
                  type="date"
                  value={isoDate}
                  onChange={(e) => setIsoDate(e.target.value)}
                  className="cms-input w-full"
                />
              </FieldLabel>
            </div>

            <FieldLabel label="Category">
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Publication"
                className="cms-input w-full"
              />
            </FieldLabel>

            <FieldLabel label="Cover Image *">
              <DropZone label="Cover Image (JPG / PNG)" accept="image/*" file={cover} onFile={setCover} />
            </FieldLabel>

            <FieldLabel label="PDF File * (A4)">
              <DropZone label="A4 PDF Document" accept="application/pdf" file={pdf} onFile={setPdf} />
            </FieldLabel>

            <AnimatePresence>
              {ok && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="text-xs text-green-400 tracking-widest"
                >
                  ✓ Published — book is now on the shelf.
                </motion.p>
              )}
            </AnimatePresence>

            <button
              type="submit"
              disabled={busy || !title || !cover || !pdf}
              className="btn-lux disabled:opacity-40 disabled:pointer-events-none"
            >
              {busy ? "Publishing…" : "Publish to Shelf"}
            </button>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  );
}
