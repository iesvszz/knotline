import { createFileRoute } from "@tanstack/react-router";
import { Experience } from "@/components/Experience";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "KNOTLINE — 21knots Presents" },
      { name: "description", content: "Explore the latest updates, achievements, innovations, and voices from across our organization in a beautifully crafted digital experience." },
      { property: "og:title", content: "KNOTLINE — 21knots Presents" },
      { property: "og:description", content: "Explore the latest updates, achievements, innovations, and voices from across our organization in a beautifully crafted digital experience." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <Experience />,
});
