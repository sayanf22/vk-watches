import { Suspense } from "react";
import type { Metadata } from "next";
import { CatalogueApp } from "@/components/catalogue/CatalogueApp";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Collection · VK Watches",
};

export default function CataloguePage() {
  // CatalogueApp reads ?p= (shared watch links), so it renders in the browser.
  return (
    <Suspense fallback={<div className="min-h-dvh bg-ink" />}>
      <CatalogueApp />
    </Suspense>
  );
}
