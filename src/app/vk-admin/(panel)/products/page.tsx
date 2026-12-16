import type { Metadata } from "next";
import { ProductsPage } from "@/components/admin/pages/ProductsPage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Products · VK Watches Admin" };

export default function Page() {
  return <ProductsPage />;
}
