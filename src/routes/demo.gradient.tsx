import { createFileRoute } from "@tanstack/react-router";
import { DemoOne } from "@/components/ui/demo";

export const Route = createFileRoute("/demo/gradient")({
  head: () => ({
    meta: [
      { title: "Demo — Gradient Menu" },
      { name: "description", content: "Demo page for the Gradient Menu component." },
    ],
  }),
  component: () => <DemoOne />,
});
