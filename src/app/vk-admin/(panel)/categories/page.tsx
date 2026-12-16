import type { Metadata } from "next";
import { CategoriesPage } from "@/components/admin/pages/ListsPages";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Categories & brands · VK Watches Admin" };

export default function Page() {
  return <CategoriesPage />;
}
