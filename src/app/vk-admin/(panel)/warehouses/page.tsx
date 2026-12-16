import type { Metadata } from "next";
import { WarehousesPage } from "@/components/admin/pages/ListsPages";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Warehouses · VK Watches Admin" };

export default function Page() {
  return <WarehousesPage />;
}
