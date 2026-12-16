import type { Metadata } from "next";
import { CatalogueApp } from "@/components/catalogue/CatalogueApp";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Collection · VK Watches",
};

export default function CataloguePage() {
  return <CatalogueApp />;
}
