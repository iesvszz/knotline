import { createFileRoute, notFound } from "@tanstack/react-router";
import { Experience } from "@/components/Experience";
import { getPublication } from "@/lib/publications";

const publicationSlug = "hull-performance-2-0";

export const Route = createFileRoute("/Knotline/KnotlineBook")({
  loader: () => {
    const publication = getPublication(publicationSlug);
    if (!publication) throw notFound();
    return publication;
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: "KNOTLINE" },
          { name: "description", content: loaderData.description },
          { property: "og:title", content: "KNOTLINE" },
          { property: "og:description", content: loaderData.description },
          { property: "og:type", content: "article" },
          { name: "twitter:card", content: "summary_large_image" },
        ]
      : [],
    scripts: loaderData
      ? [
          {
            type: "application/ld+json",
            children: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "PublicationIssue",
              name: "KNOTLINE",
              description: loaderData.description,
              url: "/Knotline/KnotlineBook",
              publisher: { "@type": "Organization", name: "KNOTLINE" },
            }),
          },
        ]
      : [],
  }),
  component: PublicationBookPage,
});

function PublicationBookPage() {
  const publication = Route.useLoaderData();
  return <Experience initialSlug={publication.slug} />;
}
