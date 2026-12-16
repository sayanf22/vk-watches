import type { Metadata } from "next";
import { StockPage } from "@/components/admin/pages/StockPage";

export const dynamic = "force-static";
export const metadata: Metadata = { title: "Stock · VK Watches Admin" };

export default function Page() {
  return <StockPage />;
}
