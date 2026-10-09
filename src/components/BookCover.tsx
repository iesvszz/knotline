import type { Publication } from "@/lib/publications";

export function BookCover({ pub, large = false }: { pub: Publication; large?: boolean }) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-surface">
      <img src={pub.cover} alt={pub.title} loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      <div className="cover-sheen absolute inset-0" />
    </div>
  );
}
