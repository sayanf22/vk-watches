import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { CatalogueApp, CatalogueLoading } from "@/components/catalogue/CatalogueApp";

export const dynamic = "force-static";
export const viewport: Viewport = { themeColor: "#000000" };

export const metadata: Metadata = {
  title: "Collection · VK Watches",
};

export default function CataloguePage() {
  // CatalogueApp reads ?p= (shared watch links), so it renders in the browser.
  return (
    <Suspense fallback={<CatalogueLoading />}>
      <CatalogueApp />
    </Suspense>
  );
}
