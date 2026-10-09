import type { Publication } from "@/lib/publications";
import { BookCover } from "./BookCover";

export function Bookshelf({ pubs, onPick, hiddenSlug }: { pubs: Publication[]; onPick: (p: Publication, rect: DOMRect) => void; hiddenSlug?: string | undefined }) {
  return (
    <div className="flex min-h-[22rem] items-center justify-center px-6 py-10 md:min-h-[26rem]">
      {pubs.map((p) => (
        <button
          key={p.slug}
          className="book book-float text-left outline-none"
          style={{ opacity: hiddenSlug === p.slug ? 0 : 1 }}
          onClick={(e) => onPick(p, (e.currentTarget.querySelector(".book-inner") as HTMLElement).getBoundingClientRect())}
          aria-label={`Open ${p.title}`}
        >
          <div className="book-inner h-[19rem] w-[13.4rem] md:h-[25rem] md:w-[17.7rem]">
            <BookCover pub={p} large />
          </div>
        </button>
      ))}
    </div>
  );
}
