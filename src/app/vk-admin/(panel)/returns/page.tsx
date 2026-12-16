import type { Metadata } from "next";
import { ReturnsPage } from "@/components/admin/pages/SalesPages";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Goods returns · VK Watches Admin" };

export default function Page() {
  return <ReturnsPage />;
}
