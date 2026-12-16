import type { Metadata } from "next";
import { SalesPage } from "@/components/admin/pages/SalesPages";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Sales · VK Watches Admin" };

export default function Page() {
  return <SalesPage />;
}
